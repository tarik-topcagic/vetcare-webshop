import { Component } from '@angular/core';
import { CONTACT_PHONE_DISPLAY, CONTACT_PHONE_HREF } from '../../data/contact';

@Component({
  selector: 'p[app-rx-cart-notice]',
  template: `Korpa sadrži proizvode koji se izdaju na recept. Recept možete poslati kao sliku ili sken odgovorom na potvrdu narudžbe, ili ga dostaviti u originalu. Možete nas i nazvati na <a [href]="phoneHref">{{ phone }}</a>. Narudžbu šaljemo nakon provjere recepta.`,
  styles: `a { color: inherit; font-weight: 700; text-decoration: underline; text-underline-offset: 2px; white-space: nowrap; }`,
})
export class RxCartNoticeComponent {
  protected readonly phone = CONTACT_PHONE_DISPLAY;
  protected readonly phoneHref = CONTACT_PHONE_HREF;
}
