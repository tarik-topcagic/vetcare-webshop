import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { AdminDashboard } from './models';

@Injectable({ providedIn: 'root' })
export class AdminAuthService {
  private readonly http = inject(HttpClient);

  login(password: string): Observable<void> {
    return this.http.post<void>('/api/admin/login', { password });
  }

  logout(): Observable<void> {
    return this.http.post<void>('/api/admin/logout', {});
  }

  checkSession(): Observable<void> {
    return this.http.get<void>('/api/admin/me');
  }

  getDashboard(): Observable<AdminDashboard> {
    return this.http.get<AdminDashboard>('/api/admin/dashboard');
  }
}
