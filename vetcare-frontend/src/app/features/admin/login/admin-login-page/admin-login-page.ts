import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AdminAuthService } from '../../core/admin-auth.service';

@Component({
  selector: 'app-admin-login-page',
  templateUrl: './admin-login-page.html',
  styleUrl: './admin-login-page.scss',
})
export class AdminLoginPageComponent {
  private readonly auth = inject(AdminAuthService);
  private readonly router = inject(Router);

  protected readonly password = signal('');
  protected readonly showPassword = signal(false);
  protected readonly loading = signal(false);
  protected readonly errorMessage = signal('');

  protected onPasswordInput(value: string): void {
    this.password.set(value);
  }

  protected togglePasswordVisibility(): void {
    this.showPassword.update((v) => !v);
  }

  protected onSubmit(event: Event): void {
    event.preventDefault();
    if (this.loading() || !this.password()) {
      return;
    }

    this.loading.set(true);
    this.errorMessage.set('');

    this.auth.login(this.password()).subscribe({
      next: () => {
        this.router.navigateByUrl('/admin');
      },
      error: (err: HttpErrorResponse) => {
        this.loading.set(false);

        if (err.status === 429) {
          const retryAfterSeconds = Number(err.headers.get('Retry-After')) || 600;
          const minutes = Math.max(1, Math.ceil(retryAfterSeconds / 60));
          this.errorMessage.set(`Previše pokušaja, pokušaj ponovo za ${minutes} minuta.`);
        } else if (err.status === 503) {
          this.errorMessage.set('Administratorska lozinka nije podešena na serveru.');
        } else {
          this.errorMessage.set('Pogrešna lozinka.');
        }
      },
    });
  }
}
