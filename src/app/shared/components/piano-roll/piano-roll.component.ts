import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  NgZone,
  OnDestroy,
  ViewChild,
  inject,
} from '@angular/core';
import { VISUAL_CONFIG } from '../../../core/config/visual.config';
import { SessionHistoryService } from '../../../core/services/session-history.service';

const WINDOW_MS = 30_000;
const BG_COLOR = 'rgba(10,10,10,0.8)';
const STRIP_HEIGHT = 56; // logical px

@Component({
  selector: 'app-piano-roll',
  template: `<canvas #roll></canvas>`,
  styles: [`
    :host { position: fixed; bottom: 0; left: 0; right: 0; height: ${STRIP_HEIGHT}px; pointer-events: none; }
    canvas { display: block; width: 100%; height: 100%; }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PianoRollComponent implements AfterViewInit, OnDestroy {
  @ViewChild('roll') private readonly canvasRef!: ElementRef<HTMLCanvasElement>;

  private readonly zone = inject(NgZone);
  private readonly history = inject(SessionHistoryService);

  private ctx!: CanvasRenderingContext2D;
  private rafId: number | null = null;
  private dpr = 1;

  ngAfterViewInit(): void {
    const canvas = this.canvasRef.nativeElement;
    this.ctx = canvas.getContext('2d')!;
    this.syncSize(canvas);

    const ro = new ResizeObserver(() => this.syncSize(canvas));
    ro.observe(canvas);

    this.zone.runOutsideAngular(() => {
      const tick = () => {
        this.rafId = requestAnimationFrame(tick);
        this.draw();
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  ngOnDestroy(): void {
    if (this.rafId !== null) cancelAnimationFrame(this.rafId);
  }

  private draw(): void {
    const { ctx, dpr } = this;
    const pw = ctx.canvas.width;
    const ph = ctx.canvas.height;

    ctx.fillStyle = BG_COLOR;
    ctx.fillRect(0, 0, pw, ph);

    const events = this.history.getRecent(WINDOW_MS);
    if (events.length === 0) return;

    // Compute MIDI range
    let minMidi = Infinity;
    let maxMidi = -Infinity;
    for (const e of events) {
      if (e.midiNote < minMidi) minMidi = e.midiNote;
      if (e.midiNote > maxMidi) maxMidi = e.midiNote;
    }
    // Add padding
    minMidi -= 2;
    maxMidi += 2;
    const midiRange = maxMidi - minMidi || 1;

    const nowMs = Date.now();
    // Session start offset: events use session-relative times
    // We need to compute where "now" is on the x-axis
    const sessionNowMs = events.length > 0
      ? events[events.length - 1].startMs + events[events.length - 1].durationMs + 100
      : WINDOW_MS;

    const msPerPx = WINDOW_MS / (pw / dpr);

    for (const e of events) {
      const xStart = ((e.startMs - (sessionNowMs - WINDOW_MS)) / WINDOW_MS) * (pw / dpr);
      const xEnd = ((e.startMs + Math.max(e.durationMs, 80) - (sessionNowMs - WINDOW_MS)) / WINDOW_MS) * (pw / dpr);
      const w = Math.max((xEnd - xStart) * dpr, 3);
      const x = xStart * dpr;

      if (x + w < 0 || x > pw) continue;

      const yFraction = 1 - (e.midiNote - minMidi) / midiRange;
      const y = yFraction * ph;
      const noteH = Math.max((ph / midiRange) * 0.75, 3 * dpr);

      const hue = VISUAL_CONFIG.noteHues[e.noteIndex];
      ctx.fillStyle = `hsla(${hue}, 70%, 55%, 0.85)`;
      ctx.beginPath();
      ctx.roundRect(x, y - noteH / 2, w, noteH, 2 * dpr);
      ctx.fill();
    }

    // Right-edge "now" cursor
    ctx.strokeStyle = 'rgba(255,255,255,0.15)';
    ctx.lineWidth = dpr;
    ctx.beginPath();
    ctx.moveTo(pw - dpr, 0);
    ctx.lineTo(pw - dpr, ph);
    ctx.stroke();
  }

  private syncSize(canvas: HTMLCanvasElement): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, VISUAL_CONFIG.maxDpr);
    canvas.width = Math.round(canvas.offsetWidth * this.dpr);
    canvas.height = Math.round(STRIP_HEIGHT * this.dpr);
  }
}
