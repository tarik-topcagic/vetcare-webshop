import { Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-delivery-note',
  imports: [RouterLink],
  templateUrl: './delivery-note.html',
  styleUrl: './delivery-note.scss',
  host: { '[class.compact]': 'compact()' },
})
export class DeliveryNoteComponent {
  readonly compact = input(false);
}
