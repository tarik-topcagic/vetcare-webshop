import { Component } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { NAV_CATEGORY_LINKS, createNavState } from './nav-links';

@Component({
  selector: 'app-category-nav',
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './category-nav.html',
  styleUrl: './category-nav.scss',
})
export class CategoryNavComponent {
  protected readonly links = NAV_CATEGORY_LINKS;
  protected readonly nav = createNavState();
}
