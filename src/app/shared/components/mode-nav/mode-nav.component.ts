import { ChangeDetectionStrategy, Component, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-mode-nav',
  templateUrl: './mode-nav.component.html',
  styleUrl: './mode-nav.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, RouterLinkActive],
})
export class ModeNavComponent {
  readonly openPortrait = output<void>();
}
