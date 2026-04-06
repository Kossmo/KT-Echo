import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () =>
      import('./features/canvas/canvas.component').then((m) => m.CanvasComponent),
    data: { mode: 'wave' },
  },
  {
    path: 'melody',
    loadComponent: () =>
      import('./features/canvas/canvas.component').then((m) => m.CanvasComponent),
    data: { mode: 'melody' },
  },
];
