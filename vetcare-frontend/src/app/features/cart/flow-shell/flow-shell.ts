import { Component, Input } from '@angular/core';
import { RouterLink } from '@angular/router';

export interface FlowCrumb {
  label: string;
  link?: string;
}

@Component({
  selector: 'app-flow-shell',
  imports: [RouterLink],
  templateUrl: './flow-shell.html',
  styleUrl: './flow-shell.scss',
})
export class FlowShellComponent {
  @Input({ required: true }) heading = '';
  @Input() subtitle: string | null = null;
  @Input() crumbs: readonly FlowCrumb[] = [];
}
