import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  inject,
  output,
} from '@angular/core';
import { VISUAL_CONFIG } from '../../../core/config/visual.config';
import { SessionHistoryService } from '../../../core/services/session-history.service';

const NOTE_NAMES = VISUAL_CONFIG.noteNames;
const NOTE_HUES = VISUAL_CONFIG.noteHues;
const NOTE_COUNT = 12;
const TAU = Math.PI * 2;

function midiToName(midi: number): string {
  const noteIndex = ((midi % 12) + 12) % 12;
  const octave = Math.floor(midi / 12) - 1;
  return `${NOTE_NAMES[noteIndex]}${octave}`;
}

@Component({
  selector: 'app-vocal-portrait',
  templateUrl: './vocal-portrait.component.html',
  styleUrl: './vocal-portrait.component.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class VocalPortraitComponent implements AfterViewInit {
  @ViewChild('rosetteCanvas') private readonly canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly history = inject(SessionHistoryService);

  readonly close = output<void>();

  protected stats = this.history.getStats();
  protected lowestNote = midiToName(this.stats.lowestMidi);
  protected highestNote = midiToName(this.stats.highestMidi);
  protected mostUsedNote = NOTE_NAMES[this.stats.mostUsedNoteIndex];

  protected get mostUsedPercent(): number {
    const durations = this.history.getNoteDurations();
    const total = durations.reduce((s, v) => s + v, 0);
    return total > 0
      ? Math.round((durations[this.stats.mostUsedNoteIndex] / total) * 100)
      : 0;
  }

  ngAfterViewInit(): void {
    this.drawRosette();
  }

  private drawRosette(): void {
    const canvas = this.canvasRef.nativeElement;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const size = canvas.offsetWidth;
    canvas.width = size * dpr;
    canvas.height = size * dpr;

    const ctx = canvas.getContext('2d')!;
    const cx = (size * dpr) / 2;
    const cy = (size * dpr) / 2;
    const maxR = (size * dpr) / 2 * 0.82;

    // Background
    ctx.fillStyle = '#0a0a0a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    const durations = this.history.getNoteDurations();
    const maxDuration = Math.max(...durations);

    if (maxDuration === 0) return;

    const segmentAngle = TAU / NOTE_COUNT;

    for (let i = 0; i < NOTE_COUNT; i++) {
      const fraction = durations[i] / maxDuration;
      if (fraction < 0.01) continue;

      const r = maxR * fraction;
      const hue = NOTE_HUES[i];
      const startAngle = -Math.PI / 2 + i * segmentAngle;
      const endAngle = startAngle + segmentAngle;

      // Petal
      ctx.save();
      ctx.shadowColor = `hsla(${hue}, 80%, 60%, 0.7)`;
      ctx.shadowBlur = 12 * dpr * fraction;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, startAngle, endAngle);
      ctx.closePath();
      ctx.fillStyle = `hsla(${hue}, 70%, 50%, ${0.5 + fraction * 0.4})`;
      ctx.fill();
      ctx.restore();

      // Outer stroke
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, startAngle, endAngle);
      ctx.closePath();
      ctx.strokeStyle = `hsla(${hue}, 80%, 70%, 0.4)`;
      ctx.lineWidth = dpr;
      ctx.stroke();
    }

    // Center dot
    ctx.beginPath();
    ctx.arc(cx, cy, 4 * dpr, 0, TAU);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();
  }
}
