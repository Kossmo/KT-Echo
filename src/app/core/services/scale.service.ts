import { Injectable, computed, signal } from '@angular/core';

const SCALE_PATTERNS: Record<string, number[] | null> = {
  none:       null,
  major:      [0, 2, 4, 5, 7, 9, 11],
  minor:      [0, 2, 3, 5, 7, 8, 10],
  pentatonic: [0, 2, 4, 7, 9],
  blues:      [0, 3, 5, 6, 7, 10],
  dorian:     [0, 2, 3, 5, 7, 9, 10],
};

const SCALE_KEYS = Object.keys(SCALE_PATTERNS);

const SCALE_LABELS: Record<string, string> = {
  none:       'Chromatique',
  major:      'Majeure',
  minor:      'Mineure',
  pentatonic: 'Pentatonique',
  blues:      'Blues',
  dorian:     'Dorien',
};

@Injectable({ providedIn: 'root' })
export class ScaleService {
  private readonly scaleIndex = signal(0); // index in SCALE_KEYS

  readonly scaleName = computed(() => SCALE_LABELS[SCALE_KEYS[this.scaleIndex()]]);

  readonly activeNotes = computed<Set<number> | null>(() => {
    const key = SCALE_KEYS[this.scaleIndex()];
    const pattern = SCALE_PATTERNS[key];
    if (!pattern) return null;
    return new Set(pattern);
  });

  next(): void {
    this.scaleIndex.update((i) => (i + 1) % SCALE_KEYS.length);
  }

  prev(): void {
    this.scaleIndex.update((i) => (i - 1 + SCALE_KEYS.length) % SCALE_KEYS.length);
  }
}
