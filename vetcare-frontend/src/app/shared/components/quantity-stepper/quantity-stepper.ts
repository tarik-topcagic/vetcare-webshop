import { Component, EventEmitter, Input, Output } from '@angular/core';
import { MAX_QUANTITY_PER_ITEM } from '../../../core/services/cart.service';

@Component({
  selector: 'app-quantity-stepper',
  templateUrl: './quantity-stepper.html',
  styleUrl: './quantity-stepper.scss',
  host: {
    class: 'qty',
    role: 'group',
    '[attr.aria-label]': "'Količina za ' + name",
  },
})
export class QuantityStepperComponent {
  @Input({ required: true }) value!: number;
  @Input({ required: true }) name!: string;
  @Output() valueChange = new EventEmitter<number>();

  protected readonly max = MAX_QUANTITY_PER_ITEM;

  protected step(delta: number): void {
    this.set(this.value + delta);
  }

  protected onInput(event: Event): void {
    const input = event.target as HTMLInputElement;
    const parsed = Number.parseInt(input.value, 10);
    this.set(Number.isFinite(parsed) ? parsed : this.value);
    input.value = String(this.value);
  }

  private set(value: number): void {
    this.value = Math.max(1, Math.min(this.max, value));
    this.valueChange.emit(this.value);
  }
}
