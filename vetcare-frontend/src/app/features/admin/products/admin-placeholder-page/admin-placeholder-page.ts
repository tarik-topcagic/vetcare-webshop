import { Component, inject } from '@angular/core';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-admin-placeholder-page',
  templateUrl: './admin-placeholder-page.html',
  styleUrl: './admin-placeholder-page.scss',
})
export class AdminPlaceholderPageComponent {
  private readonly route = inject(ActivatedRoute);

  protected readonly heading = this.route.snapshot.data['heading'] as string;
}
