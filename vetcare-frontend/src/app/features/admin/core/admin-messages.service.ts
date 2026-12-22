import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { AdminNotificationsService } from './admin-notifications.service';
import {
  AdminMessageDetail,
  AdminMessageReadState,
  AdminMessagesQuery,
  AdminMessagesResult,
  AdminMessageUnreadCount,
} from './models';

const BASE_URL = '/api/admin/messages';

@Injectable({ providedIn: 'root' })
export class AdminMessagesService {
  private readonly http = inject(HttpClient);
  private readonly notifications = inject(AdminNotificationsService);

  getMessages(query: AdminMessagesQuery): Observable<AdminMessagesResult> {
    let params = new HttpParams();
    if (query.q) params = params.set('q', query.q);
    if (query.unread) params = params.set('unread', true);
    if (query.page != null) params = params.set('page', query.page);
    if (query.pageSize != null) params = params.set('pageSize', query.pageSize);

    return this.http
      .get<AdminMessagesResult>(BASE_URL, { params })
      .pipe(tap((res) => this.notifications.setCount('unreadMessages', res.unreadCount)));
  }

  getMessage(id: number): Observable<AdminMessageDetail> {
    return this.http.get<AdminMessageDetail>(`${BASE_URL}/${id}`);
  }

  markRead(id: number): Observable<AdminMessageReadState> {
    return this.http
      .post<AdminMessageReadState>(`${BASE_URL}/${id}/read`, {})
      .pipe(tap((res) => this.notifications.setCount('unreadMessages', res.unreadCount)));
  }

  markUnread(id: number): Observable<AdminMessageReadState> {
    return this.http
      .post<AdminMessageReadState>(`${BASE_URL}/${id}/unread`, {})
      .pipe(tap((res) => this.notifications.setCount('unreadMessages', res.unreadCount)));
  }

  markAllRead(): Observable<AdminMessageUnreadCount> {
    return this.http
      .post<AdminMessageUnreadCount>(`${BASE_URL}/read-all`, {})
      .pipe(tap((res) => this.notifications.setCount('unreadMessages', res.unreadCount)));
  }

  deleteMessage(id: number): Observable<AdminMessageUnreadCount> {
    return this.http
      .delete<AdminMessageUnreadCount>(`${BASE_URL}/${id}`)
      .pipe(tap((res) => this.notifications.setCount('unreadMessages', res.unreadCount)));
  }
}
