import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { ScaleService } from '../../../core/services/scale.service';

@Component({
  selector: 'app-scale-selector',
  templateUrl: './scale-selector.component.html',
  styleUrl: './scale-selector.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ScaleSelectorComponent {
  protected readonly scale = inject(ScaleService);
}
