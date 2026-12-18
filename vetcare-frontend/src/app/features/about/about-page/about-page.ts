import { Component } from '@angular/core';
import { RevealOnScrollDirective } from '../../../shared/directives/reveal-on-scroll/reveal-on-scroll';
import { LocationSectionComponent } from '../../../shared/components/location-section/location-section';

interface Offering {
  label: string;
  icon: string;
  width: number;
  height: number;
}

const OFFERINGS: Offering[] = [
  { label: 'Pse', icon: 'pas', width: 192, height: 184 },
  { label: 'Mačke', icon: 'macka', width: 184, height: 192 },
  { label: 'Goveda', icon: 'krava', width: 185, height: 192 },
  { label: 'Ovce i koze', icon: 'ovce-koze', width: 177, height: 192 },
  { label: 'Konje', icon: 'konj', width: 170, height: 192 },
  { label: 'Perad', icon: 'perad', width: 167, height: 192 },
  { label: 'Pčelarstvo', icon: 'pcelarstvo', width: 161, height: 192 },
];

const WHY_CHOOSE = [
  'Stručni savjeti doktora veterinarske medicine',
  'Pažljivo odabrani kvalitetni proizvodi',
  'Širok asortiman za kućne ljubimce i farmske životinje',
  'Brza i pouzdana isporuka širom Bosne i Hercegovine',
  'Ljubazna i profesionalna podrška kupcima',
  'Posvećenost zdravlju i dobrobiti životinja',
];

@Component({
  selector: 'app-about-page',
  imports: [RevealOnScrollDirective, LocationSectionComponent],
  templateUrl: './about-page.html',
  styleUrl: './about-page.scss',
})
export class AboutPageComponent {
  protected readonly offerings = OFFERINGS;
  protected readonly whyChoose = WHY_CHOOSE;

  constructor() {
    window.scrollTo(0, 0);
  }
}
