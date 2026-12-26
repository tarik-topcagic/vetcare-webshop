import { Component, ElementRef, Input, afterNextRender, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../../shared/data/contact';
import { formatPrice } from '../../../shared/utils/format-price';
import { OrderCreated } from '../checkout.model';

@Component({
  selector: 'app-order-success',
  imports: [RouterLink],
  templateUrl: './order-success.html',
  styleUrl: './order-success.scss',
})
export class OrderSuccessComponent {
  @Input({ required: true }) order!: OrderCreated;
  @Input({ required: true }) email = '';

  protected readonly formatPrice = formatPrice;
  protected readonly phoneDisplay = CONTACT_PHONE_DISPLAY;
  protected readonly phoneHref = CONTACT_PHONE_HREF;

  constructor() {
    const host: HTMLElement = inject(ElementRef).nativeElement;
    afterNextRender(() => host.querySelector<HTMLElement>('.success')?.focus({ preventScroll: true }));
  }
}
