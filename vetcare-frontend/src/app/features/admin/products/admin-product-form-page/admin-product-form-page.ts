import { Component, ElementRef, HostListener, ViewChild, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  ValidatorFn,
} from '@angular/forms';
import { ActivatedRoute, CanDeactivateFn, Router, RouterLink } from '@angular/router';
import { HttpErrorResponse, HttpEventType } from '@angular/common/http';
import { Subject, catchError, debounceTime, distinctUntilChanged, map, of, switchMap, tap } from 'rxjs';
import { StockStatus } from '../../../../core/models/product';
import { daysUntilLabel } from '../../../../shared/utils/days-until-label';
import { formatDateBs } from '../../../../shared/utils/format-date-bs';
import { formatPrice } from '../../../../shared/utils/format-price';
import { DescriptionComponent } from '../../../../shared/components/description/description';
import { KNOWN_HEADINGS } from '../../../../shared/components/description/description-parser';
import { AdminProductFormService } from '../../core/admin-product-form.service';
import { DecimalInputDirective } from '../../shared/decimal-input/decimal-input';
import {
  AdminCategory,
  AdminFieldErrorsResponse,
  AdminPricingPreview,
  AdminProductDetail,
  AdminProductSaveRequest,
  AdminVariantGroup,
  AdminVariantGroupMember,
} from '../../core/models';
import { AdminProductsService } from '../../core/admin-products.service';
import { AdminSelectComponent } from '../../shared/admin-select/admin-select';
import { AdminDatePickerComponent } from '../../shared/admin-date-picker/admin-date-picker';
import { STOCK_OPTIONS } from '../../shared/admin-select/stock-options';
import { ToastService } from '../../../../shared/components/toast/toast.service';

type PageState = 'loading' | 'ready' | 'notFound' | 'error';

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

function parseDecimal(raw: string | null | undefined): number | null {
  const trimmed = (raw ?? '').trim();
  if (!trimmed) return null;
  const normalized = trimmed.replace(',', '.');
  const value = Number(normalized);
  return Number.isFinite(value) ? value : null;
}

function decimalInputValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = (control.value ?? '').toString().trim();
    if (!raw) return null;
    const normalized = raw.replace(',', '.');
    return /^\d+(\.\d{1,2})?$/.test(normalized) ? null : { invalidDecimal: true };
  };
}

function salePriceValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    if (!control.parent) return null;
    const salePrice = parseDecimal(control.value);
    if (salePrice == null) return null;
    if (control.parent.get('priceOnRequest')?.value) return null;
    const price = parseDecimal(control.parent.get('priceInput')?.value);
    if (price != null && salePrice >= price) {
      return { salePriceNotLower: true };
    }
    return null;
  };
}

function saleEndValidator(): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    if (!control.parent || !control.value) return null;
    const start = control.parent.get('saleStartDate')?.value;
    if (start && control.value < start) {
      return { saleEndBeforeStart: true };
    }
    return null;
  };
}

interface FormSnapshot {
  name: string;
  brand: string;
  packageSize: string;
  description: string;
  categoryIds: string;
  variantGroup: string;
  priceOnRequest: boolean;
  price: number | null;
  salePrice: number | null;
  saleStartDate: string;
  saleEndDate: string;
  stockStatus: StockStatus;
  isActive: boolean;
  isFeatured: boolean;
  requiresPrescription: boolean;
  hasPendingImage: boolean;
}

function snapshotsEqual(a: FormSnapshot, b: FormSnapshot): boolean {
  return (
    a.name === b.name &&
    a.brand === b.brand &&
    a.packageSize === b.packageSize &&
    a.description === b.description &&
    a.categoryIds === b.categoryIds &&
    a.variantGroup === b.variantGroup &&
    a.priceOnRequest === b.priceOnRequest &&
    a.price === b.price &&
    a.salePrice === b.salePrice &&
    a.saleStartDate === b.saleStartDate &&
    a.saleEndDate === b.saleEndDate &&
    a.stockStatus === b.stockStatus &&
    a.isActive === b.isActive &&
    a.isFeatured === b.isFeatured &&
    a.requiresPrescription === b.requiresPrescription &&
    a.hasPendingImage === b.hasPendingImage
  );
}

function isEditableProductsRouteId(route: ActivatedRoute): boolean {
  return route.snapshot.paramMap.has('id');
}

export const productFormCanDeactivateGuard: CanDeactivateFn<AdminProductFormPageComponent> = (component) =>
  component.confirmLeave();

@Component({
  selector: 'app-admin-product-form-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    AdminSelectComponent,
    AdminDatePickerComponent,
    DescriptionComponent,
    DecimalInputDirective,
  ],
  templateUrl: './admin-product-form-page.html',
  styleUrl: './admin-product-form-page.scss',
})
export class AdminProductFormPageComponent {
  @ViewChild('nameInput') private readonly nameInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('fileInput') private readonly fileInputRef?: ElementRef<HTMLInputElement>;
  @ViewChild('salePriceInput') private readonly salePriceInputRef?: ElementRef<HTMLInputElement>;

  private readonly fb = inject(NonNullableFormBuilder);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly formService = inject(AdminProductFormService);
  private readonly productsService = inject(AdminProductsService);
  private readonly toastService = inject(ToastService);

  protected readonly formatPrice = formatPrice;
  protected readonly stockOptions = STOCK_OPTIONS;
  protected readonly headingWords = Array.from(KNOWN_HEADINGS)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(', ');

  protected readonly state = signal<PageState>('loading');
  protected readonly isEdit = signal(isEditableProductsRouteId(this.route));
  protected readonly productId = signal<number | null>(null);
  protected readonly saving = signal(false);
  protected readonly conflict = signal(false);
  protected readonly nameWarning = signal<string | null>(null);
  protected readonly categories = signal<AdminCategory[]>([]);

  protected readonly imageUrl = signal<string | null>(null);
  protected readonly imagePreviewUrl = signal<string | null>(null);
  protected readonly pendingImageFile = signal<File | null>(null);
  protected readonly imageUploading = signal(false);
  protected readonly imageUploadProgress = signal(0);
  protected readonly imageClientError = signal<string | null>(null);
  protected readonly dragOver = signal(false);
  protected readonly descriptionPreviewOpen = signal(false);

  protected readonly variantGroups = signal<AdminVariantGroup[]>([]);
  protected readonly variantGroupPanelOpen = signal(false);
  protected readonly variantGroupMembers = signal<AdminVariantGroupMember[]>([]);

  protected readonly pricingPreview = signal<AdminPricingPreview | null>(null);

  private updatedAt: string | null = null;
  protected returnTo = '/admin/proizvodi';
  private readonly variantGroup$ = new Subject<string>();

  protected readonly filteredVariantGroups = computed(() => {
    const text = this.form.controls.variantGroup.value.trim().toLowerCase();
    const groups = this.variantGroups();
    if (!text) return groups;
    return groups.filter((g) => g.name.toLowerCase().includes(text));
  });

  protected readonly previewLine = computed(() => {
    const preview = this.pricingPreview();
    if (!preview) return null;
    if (preview.priceOnRequest) return 'Kupac vidi: Pozovite za cijenu.';
    if (preview.currentPrice == null) return null;

    if (preview.state === 'active' && preview.regularPrice != null) {
      const discount = preview.discountPercent != null ? `, -${preview.discountPercent}%` : '';
      const savings = preview.savings != null ? `, ušteda ${formatPrice(preview.savings)}` : '';
      return `Kupac vidi: ${formatPrice(preview.currentPrice)} (ranije ${formatPrice(preview.regularPrice)}${discount}${savings})`;
    }

    if (preview.state === 'upcoming' && preview.salePrice != null && preview.saleStartDate) {
      const discount = preview.discountPercent != null ? ` (-${preview.discountPercent}%)` : '';
      const daysPart = preview.daysUntilStart != null ? ` (${daysUntilLabel(preview.daysUntilStart)})` : '';
      return `Trenutno kupac vidi: ${formatPrice(preview.currentPrice)}. Akcija počinje ${formatDateBs(preview.saleStartDate)}${daysPart}: ${formatPrice(preview.salePrice)}${discount}`;
    }

    return `Kupac vidi: ${formatPrice(preview.currentPrice)}`;
  });

  protected readonly form = this.fb.group({
    name: this.fb.control(''),
    brand: this.fb.control(''),
    packageSize: this.fb.control(''),
    description: this.fb.control(''),
    categoryIds: this.fb.control<number[]>([]),
    variantGroup: this.fb.control(''),
    priceOnRequest: this.fb.control(false),
    priceInput: this.fb.control('', decimalInputValidator()),
    salePriceInput: this.fb.control('', [decimalInputValidator(), salePriceValidator()]),
    saleStartDate: this.fb.control({ value: '', disabled: true }),
    saleEndDate: this.fb.control({ value: '', disabled: true }, saleEndValidator()),
    stockStatus: this.fb.control<StockStatus>('Dostupno'),
    isActive: this.fb.control(true),
    isFeatured: this.fb.control(false),
    requiresPrescription: this.fb.control(false),
  });

  private readonly formTick = toSignal(this.form.valueChanges, { initialValue: null });
  private readonly emptyBaseline: FormSnapshot = this.buildSnapshot(this.form.getRawValue(), false);
  private readonly baseline = signal<FormSnapshot>(this.emptyBaseline);

  protected readonly isDirty = computed(() => {
    this.formTick();
    const current = this.buildSnapshot(this.form.getRawValue(), this.pendingImageFile() !== null);
    return !snapshotsEqual(current, this.baseline());
  });

  protected readonly fieldLabels: Record<string, string> = {
    name: 'Naziv',
    price: 'Cijena',
    salePrice: 'Akcijska cijena',
    saleStartDate: 'Početak akcije',
    saleEndDate: 'Kraj akcije',
    stockStatus: 'Status zaliha',
    categoryIds: 'Kategorije',
  };

  constructor() {
    const qp = this.route.snapshot.queryParamMap;
    this.returnTo = qp.get('returnTo') || '/admin/proizvodi';

    this.productsService.getCategories().subscribe({
      next: (cats) => this.categories.set(cats),
      error: () => {},
    });

    this.formService.getVariantGroups().subscribe({
      next: (groups) => this.variantGroups.set(groups),
      error: () => {},
    });

    this.form.controls.priceOnRequest.valueChanges.pipe(takeUntilDestroyed()).subscribe((onRequest) => {
      const controls = [
        this.form.controls.priceInput,
        this.form.controls.salePriceInput,
        this.form.controls.saleStartDate,
        this.form.controls.saleEndDate,
      ];
      if (onRequest) {
        controls.forEach((c) => {
          c.setValue('');
          c.disable();
        });
      } else {
        controls.forEach((c) => c.enable());
      }
    });

    this.form.controls.priceInput.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.salePriceInput.updateValueAndValidity({ onlySelf: true });
    });

    this.form.controls.salePriceInput.valueChanges.pipe(takeUntilDestroyed()).subscribe((value) => {
      const hasSalePrice = parseDecimal(value) != null;
      const dateControls = [this.form.controls.saleStartDate, this.form.controls.saleEndDate];
      if (!hasSalePrice) {
        dateControls.forEach((c) => {
          c.setValue('');
          c.disable();
        });
      } else if (!this.form.controls.priceOnRequest.value) {
        dateControls.forEach((c) => c.enable());
      }
    });
    this.form.controls.saleStartDate.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.form.controls.saleEndDate.updateValueAndValidity({ onlySelf: true });
    });

    this.form.valueChanges
      .pipe(
        map(() => ({
          price: parseDecimal(this.form.controls.priceInput.value),
          priceOnRequest: this.form.controls.priceOnRequest.value,
          salePrice: parseDecimal(this.form.controls.salePriceInput.value),
          saleStartDate: this.form.controls.saleStartDate.value || null,
          saleEndDate: this.form.controls.saleEndDate.value || null,
        })),
        debounceTime(250),
        distinctUntilChanged((a, b) => JSON.stringify(a) === JSON.stringify(b)),
        switchMap((req) => this.formService.previewPricing(req).pipe(catchError(() => of(null)))),
        takeUntilDestroyed(),
      )
      .subscribe((preview) => this.pricingPreview.set(preview));

    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.hasServerErrors()) {
        this.clearServerErrors();
      }
    });

    this.variantGroup$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed())
      .subscribe((name) => this.loadVariantGroupMembers(name));

    this.route.paramMap
      .pipe(
        tap((params) => {
          const idParam = params.get('id');
          this.isEdit.set(idParam != null);
          this.productId.set(idParam ? Number(idParam) : null);
        }),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.loadInitialData());
  }

  @HostListener('window:beforeunload', ['$event'])
  protected onBeforeUnload(event: BeforeUnloadEvent): void {
    if (this.hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = '';
    }
  }

  confirmLeave(): boolean {
    if (!this.hasUnsavedChanges()) return true;
    return window.confirm('Imate nesačuvane izmjene. Da li želite napustiti stranicu bez spremanja?');
  }

  private hasUnsavedChanges(): boolean {
    return this.isDirty();
  }

  private loadInitialData(): void {
    this.state.set('loading');
    this.conflict.set(false);
    this.form.markAsPristine();
    this.baseline.set(this.emptyBaseline);
    this.pendingImageFile.set(null);
    this.imagePreviewUrl.set(null);
    this.imageClientError.set(null);

    const id = this.productId();
    if (id != null) {
      this.formService.getProduct(id).subscribe({
        next: (product) => this.applyProduct(product),
        error: (err: HttpErrorResponse) => {
          this.state.set(err.status === 404 ? 'notFound' : 'error');
        },
      });
      return;
    }

    const duplicateFrom = this.route.snapshot.queryParamMap.get('duplicateFrom');
    if (duplicateFrom) {
      this.formService.getProduct(Number(duplicateFrom)).subscribe({
        next: (product) => {
          this.applyProduct({ ...product, imageUrl: null });
          this.updatedAt = null;
          this.imageUrl.set(null);
          this.form.markAsDirty();
          this.baseline.set(this.emptyBaseline);
          setTimeout(() => {
            this.nameInputRef?.nativeElement.focus();
            this.nameInputRef?.nativeElement.select();
          });
        },
        error: () => this.state.set('ready'),
      });
      return;
    }

    this.state.set('ready');
  }

  private applyProduct(product: AdminProductDetail): void {
    this.updatedAt = product.updatedAt;
    this.imageUrl.set(product.imageUrl);
    this.form.patchValue({
      name: product.name,
      brand: product.brand ?? '',
      packageSize: product.packageSize ?? '',
      description: product.description ?? '',
      categoryIds: product.categoryIds,
      variantGroup: product.variantGroup ?? '',
      priceOnRequest: product.priceOnRequest,
      priceInput: product.price != null ? product.price.toFixed(2).replace('.', ',') : '',
      salePriceInput: product.salePrice != null ? product.salePrice.toFixed(2).replace('.', ',') : '',
      saleStartDate: product.saleStartDate ? product.saleStartDate.slice(0, 10) : '',
      saleEndDate: product.saleEndDate ? product.saleEndDate.slice(0, 10) : '',
      stockStatus: product.stockStatus,
      isActive: product.isActive,
      isFeatured: product.isFeatured,
      requiresPrescription: product.requiresPrescription,
    });
    this.form.markAsPristine();
    this.baseline.set(this.buildSnapshot(this.form.getRawValue(), false));
    this.state.set('ready');
  }

  protected toggleCategory(id: number): void {
    const current = this.form.controls.categoryIds.value;
    const next = current.includes(id) ? current.filter((c) => c !== id) : [...current, id];
    this.form.controls.categoryIds.setValue(next);
    this.form.controls.categoryIds.markAsDirty();
  }

  protected isCategorySelected(id: number): boolean {
    return this.form.controls.categoryIds.value.includes(id);
  }

  protected onVariantGroupInput(value: string): void {
    this.variantGroupPanelOpen.set(true);
    this.variantGroup$.next(value.trim());
  }

  protected selectVariantGroup(name: string): void {
    this.form.controls.variantGroup.setValue(name);
    this.form.controls.variantGroup.markAsDirty();
    this.variantGroupPanelOpen.set(false);
    this.variantGroup$.next(name.trim());
  }

  protected closeVariantGroupPanel(): void {
    this.variantGroupPanelOpen.set(false);
  }

  private loadVariantGroupMembers(name: string): void {
    if (!name) {
      this.variantGroupMembers.set([]);
      return;
    }
    this.formService.getVariantGroupMembers(name, this.productId() ?? undefined).subscribe({
      next: (members) => this.variantGroupMembers.set(members),
      error: () => this.variantGroupMembers.set([]),
    });
  }

  protected hasSale(): boolean {
    return !!(
      this.form.controls.salePriceInput.value ||
      this.form.controls.saleStartDate.value ||
      this.form.controls.saleEndDate.value
    );
  }

  protected removeSale(): void {
    this.form.patchValue({ salePriceInput: '', saleStartDate: '', saleEndDate: '' });
    this.form.controls.salePriceInput.markAsDirty();
    this.form.controls.saleStartDate.markAsDirty();
    this.form.controls.saleEndDate.markAsDirty();
    this.toastService.info('Akcija uklonjena');
    this.salePriceInputRef?.nativeElement.focus();
  }

  protected toggleDescriptionPreview(): void {
    this.descriptionPreviewOpen.update((v) => !v);
  }

  protected onSaleDateChange(controlName: 'saleStartDate' | 'saleEndDate', value: string): void {
    const control = this.form.controls[controlName];
    control.setValue(value);
    control.markAsDirty();
    control.markAsTouched();
  }

  protected onDateInvalidChange(controlName: 'saleStartDate' | 'saleEndDate', invalid: boolean): void {
    const control = this.form.controls[controlName];
    if (invalid) {
      control.setErrors({ ...control.errors, invalidDate: true });
      control.markAsTouched();
      return;
    }
    if (control.errors?.['invalidDate']) {
      const { invalidDate, ...rest } = control.errors;
      control.setErrors(Object.keys(rest).length > 0 ? rest : null);
    }
  }


  protected onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) this.stageImageFile(file);
    input.value = '';
  }

  protected onDrop(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(false);
    const file = event.dataTransfer?.files?.[0];
    if (file) this.stageImageFile(file);
  }

  protected onDragOver(event: DragEvent): void {
    event.preventDefault();
    this.dragOver.set(true);
  }

  protected onDragLeave(): void {
    this.dragOver.set(false);
  }

  protected openFilePicker(): void {
    this.fileInputRef?.nativeElement.click();
  }

  private stageImageFile(file: File): void {
    this.imageClientError.set(null);

    if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
      this.imageClientError.set('Dozvoljene su samo JPEG, PNG i WebP slike.');
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      this.imageClientError.set('Slika je previše velika (maksimalno 8 MB).');
      return;
    }

    const previousPreview = this.imagePreviewUrl();
    if (previousPreview) URL.revokeObjectURL(previousPreview);
    this.imagePreviewUrl.set(URL.createObjectURL(file));

    const id = this.productId();
    if (id == null) {
      this.pendingImageFile.set(file);
      this.form.markAsDirty();
      return;
    }

    this.uploadNow(id, file);
  }

  private uploadNow(id: number, file: File): void {
    this.imageUploading.set(true);
    this.imageUploadProgress.set(0);

    this.formService.uploadImage(id, file).subscribe({
      next: (event) => {
        if (event.type === HttpEventType.UploadProgress && event.total) {
          this.imageUploadProgress.set(Math.round((event.loaded / event.total) * 100));
        } else if (event.type === HttpEventType.Response && event.body) {
          this.imageUrl.set(event.body.imageUrl);
          this.updatedAt = event.body.updatedAt;
          this.imageUploading.set(false);
          this.pendingImageFile.set(null);
          const preview = this.imagePreviewUrl();
          if (preview) URL.revokeObjectURL(preview);
          this.imagePreviewUrl.set(null);
        }
      },
      error: (err: HttpErrorResponse) => {
        this.imageUploading.set(false);
        this.imageClientError.set(err.error?.error ?? 'Greška pri otpremanju slike.');
        const preview = this.imagePreviewUrl();
        if (preview) URL.revokeObjectURL(preview);
        this.imagePreviewUrl.set(null);
      },
    });
  }

  protected removeImage(): void {
    const id = this.productId();

    if (this.pendingImageFile()) {
      const preview = this.imagePreviewUrl();
      if (preview) URL.revokeObjectURL(preview);
      this.imagePreviewUrl.set(null);
      this.pendingImageFile.set(null);
      return;
    }

    if (id == null || this.imageUrl() == null) return;

    this.formService.deleteImage(id).subscribe({
      next: (res) => {
        this.imageUrl.set(null);
        this.updatedAt = res.updatedAt;
      },
      error: () => this.toastService.error('Greška pri brisanju slike.'),
    });
  }

  protected duplicate(): void {
    const id = this.productId();
    if (id == null) return;
    this.router.navigate(['/admin/proizvodi/novi'], { queryParams: { duplicateFrom: id, returnTo: this.returnTo } });
  }

  protected cancel(): void {
    this.router.navigateByUrl(this.returnTo);
  }

  protected reloadAfterConflict(): void {
    this.loadInitialData();
  }

  private buildSnapshot(raw: ReturnType<typeof this.form.getRawValue>, hasPendingImage: boolean): FormSnapshot {
    return {
      name: raw.name.trim(),
      brand: raw.brand.trim(),
      packageSize: raw.packageSize.trim(),
      description: raw.description.replace(/\r\n/g, '\n'),
      categoryIds: [...raw.categoryIds].sort((a, b) => a - b).join(','),
      variantGroup: raw.variantGroup.trim(),
      priceOnRequest: raw.priceOnRequest,
      price: parseDecimal(raw.priceInput),
      salePrice: parseDecimal(raw.salePriceInput),
      saleStartDate: raw.saleStartDate || '',
      saleEndDate: raw.saleEndDate || '',
      stockStatus: raw.stockStatus,
      isActive: raw.isActive,
      isFeatured: raw.isFeatured,
      requiresPrescription: raw.requiresPrescription,
      hasPendingImage,
    };
  }

  private buildSaveRequest(): AdminProductSaveRequest {
    const v = this.form.getRawValue();
    return {
      name: v.name.trim(),
      brand: v.brand.trim() || null,
      packageSize: v.packageSize.trim() || null,
      description: v.description,
      categoryIds: v.categoryIds,
      variantGroup: v.variantGroup.trim() || null,
      priceOnRequest: v.priceOnRequest,
      price: v.priceOnRequest ? null : parseDecimal(v.priceInput),
      salePrice: v.priceOnRequest ? null : parseDecimal(v.salePriceInput),
      saleStartDate: v.priceOnRequest ? null : v.saleStartDate || null,
      saleEndDate: v.priceOnRequest ? null : v.saleEndDate || null,
      stockStatus: v.stockStatus,
      isActive: v.isActive,
      isFeatured: v.isFeatured,
      requiresPrescription: v.requiresPrescription,
      updatedAt: this.updatedAt,
    };
  }

  protected save(): void {
    if (this.saving()) return;

    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.scrollToFirstError();
      return;
    }

    this.saving.set(true);
    this.conflict.set(false);
    const body = this.buildSaveRequest();
    const id = this.productId();

    const request$ = id != null ? this.formService.updateProduct(id, body) : this.formService.createProduct(body);

    const successMessage = id == null ? 'Proizvod je uspješno dodan.' : 'Proizvod je uspješno ažuriran.';

    request$.subscribe({
      next: (res) => {
        this.saving.set(false);
        this.nameWarning.set(res.nameWarning);
        this.updatedAt = res.product.updatedAt;
        this.form.markAsPristine();
        this.baseline.set(this.buildSnapshot(this.form.getRawValue(), false));

        const pending = this.pendingImageFile();
        if (pending) {
          this.formService.uploadImage(res.product.id, pending).subscribe({
            next: (event) => {
              if (event.type === HttpEventType.Response) {
                this.toastService.success(successMessage);
                this.router.navigateByUrl(this.returnTo);
              }
            },
            error: () => {
              this.toastService.warning('Proizvod je sačuvan, ali slika nije učitana. Pokušajte ponovo.', {
                duration: 8000,
              });
              this.router.navigate(['/admin/proizvodi', res.product.id, 'uredi'], {
                queryParams: { returnTo: this.returnTo },
              });
            },
          });
          return;
        }

        this.toastService.success(successMessage);
        this.router.navigateByUrl(this.returnTo);
      },
      error: (err: HttpErrorResponse) => {
        this.saving.set(false);
        if (err.status === 409) {
          this.conflict.set(true);
          this.toastService.error('Proizvod je u međuvremenu izmijenjen od strane nekog drugog.');
          return;
        }
        if (err.status === 400) {
          this.applyServerErrors(err.error as AdminFieldErrorsResponse);
          this.scrollToFirstError();
          this.toastService.error('Provjerite označena polja.');
          return;
        }
        this.toastService.error('Došlo je do greške. Pokušajte ponovo.');
      },
    });
  }

  private applyServerErrors(response: AdminFieldErrorsResponse): void {
    const fieldMap: Record<string, keyof typeof this.form.controls> = {
      name: 'name',
      stockStatus: 'stockStatus',
      categoryIds: 'categoryIds',
      price: 'priceInput',
      salePrice: 'salePriceInput',
      saleStartDate: 'saleStartDate',
      saleEndDate: 'saleEndDate',
    };

    for (const [field, messages] of Object.entries(response?.errors ?? {})) {
      const controlName = fieldMap[field];
      const control = controlName ? this.form.controls[controlName] : undefined;
      if (control) {
        control.setErrors({ ...control.errors, server: messages[0] });
        control.markAsTouched();
      }
    }
  }

  private hasServerErrors(): boolean {
    return Object.values(this.form.controls).some((c) => c.errors?.['server']);
  }

  private clearServerErrors(): void {
    for (const control of Object.values(this.form.controls)) {
      if (control.errors?.['server']) {
        const { server, ...rest } = control.errors;
        control.setErrors(Object.keys(rest).length > 0 ? rest : null);
      }
    }
  }

  private scrollToFirstError(): void {
    setTimeout(() => {
      const el = document.querySelector('.has-error');
      el?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      (el?.querySelector('input, textarea, select, button') as HTMLElement | null)?.focus();
    });
  }

  private fieldInteracted(controlName: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[controlName];
    return controlName === 'salePriceInput' ? control.touched || control.dirty : control.touched;
  }

  protected fieldHasError(controlName: keyof typeof this.form.controls): boolean {
    const control = this.form.controls[controlName];
    return control.invalid && this.fieldInteracted(controlName);
  }

  protected fieldErrorMessage(controlName: keyof typeof this.form.controls): string | null {
    const control = this.form.controls[controlName];
    if (!this.fieldInteracted(controlName) || !control.errors) return null;
    if (control.errors['server']) return control.errors['server'];
    if (control.errors['required']) return `${this.fieldLabels[controlName] ?? 'Polje'} je obavezno.`;
    if (control.errors['invalidDecimal']) return 'Unesite važeći iznos (najviše dvije decimale).';
    if (control.errors['salePriceNotLower']) return 'Akcijska cijena mora biti niža od cijene.';
    if (control.errors['saleEndBeforeStart']) return 'Datum završetka ne može biti prije datuma početka.';
    if (control.errors['invalidDate']) return 'Unesite ispravan datum.';
    return null;
  }
}
