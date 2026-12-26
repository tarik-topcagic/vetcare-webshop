import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { AdminNotificationsService } from './admin-notifications.service';
import {
  AdminOrderDetail,
  AdminOrderNewCount,
  AdminOrderResendResult,
  AdminOrdersQuery,
  AdminOrdersResult,
  AdminOrderStatusResult,
} from './admin-orders.models';
import { OrderStatus } from './order-labels';

const BASE_URL = '/api/admin/orders';

@Injectable({ providedIn: 'root' })
export class AdminOrdersService {
  private readonly http = inject(HttpClient);
  private readonly notifications = inject(AdminNotificationsService);

  getOrders(query: AdminOrdersQuery): Observable<AdminOrdersResult> {
    let params = new HttpParams();
    if (query.q) params = params.set('q', query.q);
    if (query.status) params = params.set('status', query.status);
    if (query.page != null) params = params.set('page', query.page);
    if (query.pageSize != null) params = params.set('pageSize', query.pageSize);

    return this.http
      .get<AdminOrdersResult>(BASE_URL, { params })
      .pipe(tap((res) => this.notifications.setCount('newOrders', res.newOrders)));
  }

  getOrder(id: number): Observable<AdminOrderDetail> {
    return this.http.get<AdminOrderDetail>(`${BASE_URL}/${id}`);
  }

  setStatus(id: number, status: OrderStatus): Observable<AdminOrderStatusResult> {
    return this.http
      .post<AdminOrderStatusResult>(`${BASE_URL}/${id}/status`, { status })
      .pipe(tap((res) => this.notifications.setCount('newOrders', res.newOrders)));
  }

  resendEmails(id: number): Observable<AdminOrderResendResult> {
    return this.http.post<AdminOrderResendResult>(`${BASE_URL}/${id}/resend-emails`, {});
  }

  deleteOrder(id: number): Observable<AdminOrderNewCount> {
    return this.http
      .delete<AdminOrderNewCount>(`${BASE_URL}/${id}`)
      .pipe(tap((res) => this.notifications.setCount('newOrders', res.newOrders)));
  }
}
