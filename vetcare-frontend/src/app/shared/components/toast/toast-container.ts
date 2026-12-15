import { Component, inject } from '@angular/core';
import { ToastComponent } from './toast';
import { ToastService } from './toast.service';

@Component({
  selector: 'app-toast-container',
  imports: [ToastComponent],
  templateUrl: './toast-container.html',
  styleUrl: './toast-container.scss',
})
export class ToastContainerComponent {
  protected readonly toastService = inject(ToastService);
}
