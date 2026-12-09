import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import {
  AdminCategory,
  AdminProductListItem,
  AdminProductsQuery,
  AdminProductsResult,
  AdminQuickUpdate,
} from './models';

@Injectable({ providedIn: 'root' })
export class AdminProductsService {
  private readonly http = inject(HttpClient);

  getProducts(query: AdminProductsQuery): Observable<AdminProductsResult> {
    let params = new HttpParams();
    if (query.q) params = params.set('q', query.q);
    if (query.category) params = params.set('category', query.category);
    if (query.status) params = params.set('status', query.status);
    if (query.sort) params = params.set('sort', query.sort);
    if (query.page != null) params = params.set('page', query.page);
    if (query.pageSize != null) params = params.set('pageSize', query.pageSize);

    return this.http.get<AdminProductsResult>('/api/admin/products', { params });
  }

  getCategories(): Observable<AdminCategory[]> {
    return this.http.get<AdminCategory[]>('/api/admin/categories');
  }

  quickUpdate(id: number, patch: AdminQuickUpdate): Observable<AdminProductListItem> {
    return this.http.patch<AdminProductListItem>(`/api/admin/products/${id}/quick`, patch);
  }
}
