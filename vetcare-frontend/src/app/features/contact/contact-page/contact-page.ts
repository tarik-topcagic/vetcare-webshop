import { Component, DestroyRef, inject, signal } from '@angular/core';
import { Meta } from '@angular/platform-browser';
import { LocationSectionComponent } from '../../../shared/components/location-section/location-section';
import { ToastContainerComponent } from '../../../shared/components/toast/toast-container';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll/reveal-on-scroll';
import { ContactFormComponent } from '../contact-form/contact-form';

const META_DESCRIPTION =
  'Kontaktirajte VetCare veterinarsku apoteku – pošaljite nam poruku s pitanjem o proizvodu, narudžbi ili saradnji i javit ćemo vam se što prije.';

@Component({
  selector: 'app-contact-page',
  imports: [RevealOnScrollDirective, LocationSectionComponent, ToastContainerComponent, ContactFormComponent],
  templateUrl: './contact-page.html',
  styleUrl: './contact-page.scss',
})
export class ContactPageComponent {
  protected readonly photoReady = signal(false);

  constructor() {
    const meta = inject(Meta);
    const previous = meta.getTag("name='description'")?.content ?? null;
    meta.updateTag({ name: 'description', content: META_DESCRIPTION });
    inject(DestroyRef).onDestroy(() => {
      if (previous !== null) {
        meta.updateTag({ name: 'description', content: previous });
      } else {
        meta.removeTag("name='description'");
      }
    });
  }
}
