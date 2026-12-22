import { Component, ElementRef, ViewChild, input, output } from '@angular/core';

let nextId = 0;

@Component({
  selector: 'app-admin-confirm-dialog',
  templateUrl: './admin-confirm-dialog.html',
  styleUrl: './admin-confirm-dialog.scss',
})
export class AdminConfirmDialogComponent {
  @ViewChild('dialog', { static: true }) private readonly dialogRef!: ElementRef<HTMLDialogElement>;
  @ViewChild('cancelBtn', { static: true }) private readonly cancelBtnRef!: ElementRef<HTMLButtonElement>;

  readonly title = input.required<string>();
  readonly message = input('');
  readonly confirmLabel = input('Potvrdi');
  readonly cancelLabel = input('Odustani');
  readonly danger = input(false);
  readonly busy = input(false);

  readonly confirmed = output<void>();

  protected readonly titleId = `admin-confirm-title-${++nextId}`;
  protected readonly messageId = `admin-confirm-message-${nextId}`;

  open(): void {
    const dialog = this.dialogRef.nativeElement;
    if (dialog.open) return;
    dialog.showModal();
    this.cancelBtnRef.nativeElement.focus();
  }

  close(): void {
    const dialog = this.dialogRef.nativeElement;
    if (dialog.open) dialog.close();
  }

  protected onCancel(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected onDialogClick(event: MouseEvent): void {
    if (event.target === this.dialogRef.nativeElement && !this.busy()) {
      this.close();
    }
  }
}
