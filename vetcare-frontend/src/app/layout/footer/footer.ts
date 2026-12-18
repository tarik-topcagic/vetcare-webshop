import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { OPENING_HOURS } from '../../shared/data/contact';

@Component({
  selector: 'app-footer',
  imports: [RouterLink],
  templateUrl: './footer.html',
  styleUrl: './footer.scss',
})
export class FooterComponent {
  protected readonly year = new Date().getFullYear();
  protected readonly openingHours = OPENING_HOURS;
}
