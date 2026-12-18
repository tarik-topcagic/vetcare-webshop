import { AfterViewInit, Component, ElementRef, OnDestroy, ViewChild, signal } from '@angular/core';
import { RevealOnScrollDirective } from '../../directives/reveal-on-scroll/reveal-on-scroll';
import {
  CONTACT_EMAIL,
  CONTACT_EMAIL_HREF,
  CONTACT_PHONE_DISPLAY,
  CONTACT_PHONE_HREF,
  OPENING_HOURS,
} from '../../data/contact';

@Component({
  selector: 'app-location-section',
  imports: [RevealOnScrollDirective],
  templateUrl: './location-section.html',
  styleUrl: './location-section.scss',
})
export class LocationSectionComponent implements AfterViewInit, OnDestroy {
  @ViewChild('mapFrame', { static: true }) private mapFrame!: ElementRef<HTMLElement>;

  protected readonly address = 'Žrtava domovinskog rata bb, 77220 Cazin';
  protected readonly mapsLink = 'https://maps.app.goo.gl/fiuuNvs1Q3Z1mdXG6';
  protected readonly phoneDisplay = CONTACT_PHONE_DISPLAY;
  protected readonly phoneHref = CONTACT_PHONE_HREF;
  protected readonly email = CONTACT_EMAIL;
  protected readonly emailHref = CONTACT_EMAIL_HREF;
  protected readonly openingHours = OPENING_HOURS;
  protected readonly mapActive = signal(false);

  private observer: IntersectionObserver | null = null;

  ngAfterViewInit(): void {
    if (typeof IntersectionObserver === 'undefined') {
      this.mapActive.set(true);
      return;
    }
    this.observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          this.mapActive.set(true);
          this.disconnect();
        }
      },
      { rootMargin: '300px 0px' }
    );
    this.observer.observe(this.mapFrame.nativeElement);
  }

  ngOnDestroy(): void {
    this.disconnect();
  }

  private disconnect(): void {
    this.observer?.disconnect();
    this.observer = null;
  }
}
