import { Component } from '@angular/core';
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../../shared/data/contact';

const STEPS = [
  { title: 'Dodajte proizvode u korpu', text: 'Odaberite proizvode i kliknite na „Dodaj u korpu“.' },
  { title: 'Pošaljite narudžbu', text: 'Otvorite korpu, kliknite na „Nastavi na narudžbu“, unesite svoje podatke i kliknite na „Naruči“.' },
  { title: 'Potvrda e-mailom', text: 'Na vašu e-mail adresu stiže potvrda narudžbe.' },
  { title: 'Dostava na vašu adresu', text: 'Kurirska služba dostavlja paket za 1 do 2 radna dana.' },
];

@Component({
  selector: 'app-shopping-steps',
  templateUrl: './shopping-steps.html',
  styleUrl: './shopping-steps.scss',
})
export class ShoppingStepsComponent {
  protected readonly steps = STEPS;
  protected readonly phoneDisplay = CONTACT_PHONE_DISPLAY;
  protected readonly phoneHref = CONTACT_PHONE_HREF;
}
