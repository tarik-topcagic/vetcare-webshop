import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminPricingPreview,
  AdminPricingPreviewRequest,
  AdminProductDetail,
  AdminProductImageResult,
  AdminProductSaveRequest,
  AdminProductSaveResponse,
  AdminVariantGroup,
  AdminVariantGroupMember,
} from './models';

@Injectable({ providedIn: 'root' })
export class AdminProductFormService {
  private readonly http = inject(HttpClient);

  getProduct(id: number): Observable<AdminProductDetail> {
    return this.http.get<AdminProductDetail>(`/api/admin/products/${id}`);
  }

  createProduct(body: AdminProductSaveRequest): Observable<AdminProductSaveResponse> {
    return this.http.post<AdminProductSaveResponse>('/api/admin/products', body);
  }

  updateProduct(id: number, body: AdminProductSaveRequest): Observable<AdminProductSaveResponse> {
    return this.http.put<AdminProductSaveResponse>(`/api/admin/products/${id}`, body);
  }

  uploadImage(id: number, file: File): Observable<HttpEvent<AdminProductImageResult>> {
    const form = new FormData();
    form.append('file', file);
    return this.http.post<AdminProductImageResult>(`/api/admin/products/${id}/image`, form, {
      reportProgress: true,
      observe: 'events',
    });
  }

  deleteImage(id: number): Observable<AdminProductImageResult> {
    return this.http.delete<AdminProductImageResult>(`/api/admin/products/${id}/image`);
  }

  getVariantGroups(): Observable<AdminVariantGroup[]> {
    return this.http.get<AdminVariantGroup[]>('/api/admin/variant-groups');
  }

  getVariantGroupMembers(group: string, excludeId?: number): Observable<AdminVariantGroupMember[]> {
    let params = new HttpParams().set('group', group);
    if (excludeId != null) params = params.set('excludeId', excludeId);
    return this.http.get<AdminVariantGroupMember[]>('/api/admin/variant-groups/members', { params });
  }

  previewPricing(body: AdminPricingPreviewRequest): Observable<AdminPricingPreview> {
    return this.http.post<AdminPricingPreview>('/api/admin/products/pricing-preview', body);
  }
}
