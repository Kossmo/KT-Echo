import { Injectable, NgZone, inject } from '@angular/core';
import { VISUAL_CONFIG } from '../config/visual.config';
import { PitchInfo } from '../models/pitch-info.model';

const TAU = Math.PI * 2;
const NOTE_COUNT = 12;
const SEGMENT_SPAN = TAU / NOTE_COUNT; // still used by drawMelodyArcs for arc endpoints

export type RenderMode = 'wave' | 'melody';

interface MelodyEntry {
  noteIndex: number;
  hue: number;
  lineWidth: number;
  // Fixed control point offset (random at creation, so arcs don't move as history shifts)
  cpOffsetX: number;
  cpOffsetY: number;
}

@Injectable({ providedIn: 'root' })
export class CompassRendererService {
  private readonly zone = inject(NgZone);

  private canvas!: HTMLCanvasElement;
  private ctx!: CanvasRenderingContext2D;

  private dpr = 1;
  private logicalW = 0;
  private logicalH = 0;

  private readonly noteIntensity = new Float32Array(NOTE_COUNT);

  private rafId: number | null = null;

  private currentPitch: PitchInfo | null = null;
  private currentVolume = 0;
  private currentWaveform: Float32Array | null = null;

  private mode: RenderMode = 'wave';

  // Melody mode state
  private readonly melodyHistory: MelodyEntry[] = [];
  private lastNoteIndex = -1;

  // Repeat flash
  private repeatFlash = 0;

  // Active scale notes (null = no scale filter)
  private activeNotes: Set<number> | null = null;

  // ─── Public API ─────────────────────────────────────────────────────────────

  init(canvas: HTMLCanvasElement): void {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.syncSize();
    this.startLoop();
  }

  setMode(mode: RenderMode): void {
    if (this.mode !== mode) {
      this.mode = mode;
      // Keep melodyHistory — notes sung on the wave page are already tracked,
      // so arcs appear immediately when arriving on melody instead of starting blank.
      this.lastNoteIndex = -1;
    }
  }

  update(
    pitch: PitchInfo | null,
    volume: number,
    waveform: Float32Array | null,
    activeNotes: Set<number> | null = null,
  ): void {
    this.currentPitch = pitch;
    this.currentVolume = volume;
    this.currentWaveform = waveform;
    this.activeNotes = activeNotes;

    // Track note changes for melody mode + repeat detection
    if (pitch && pitch.noteIndex !== this.lastNoteIndex) {
      this.lastNoteIndex = pitch.noteIndex;
      const lw =
        VISUAL_CONFIG.melodyStrokeMin +
        (VISUAL_CONFIG.melodyStrokeMax - VISUAL_CONFIG.melodyStrokeMin) * Math.min(volume * 3, 1);
      const angle = Math.random() * TAU;
      const dist = Math.random() * 0.4 + 0.1;
      this.melodyHistory.push({
        noteIndex: pitch.noteIndex,
        hue: VISUAL_CONFIG.noteHues[pitch.noteIndex],
        lineWidth: lw,
        cpOffsetX: Math.cos(angle) * dist,
        cpOffsetY: Math.sin(angle) * dist,
      });
      if (this.melodyHistory.length > VISUAL_CONFIG.melodyHistoryMax) {
        this.melodyHistory.shift();
      }
      this.checkRepeat();
    }

    if (!pitch) this.lastNoteIndex = -1;
  }

  private checkRepeat(): void {
    const h = this.melodyHistory;
    if (h.length < 6) return;

    // Extract last 3 notes
    const a = h[h.length - 3].noteIndex;
    const b = h[h.length - 2].noteIndex;
    const c = h[h.length - 1].noteIndex;

    // Search in all positions except the last 3
    for (let i = 0; i <= h.length - 6; i++) {
      if (h[i].noteIndex === a && h[i + 1].noteIndex === b && h[i + 2].noteIndex === c) {
        this.repeatFlash = 1.0;
        break;
      }
    }
  }

  resize(): void {
    if (!this.canvas) return;
    this.syncSize();
  }

  clear(): void {
    this.noteIntensity.fill(0);
    this.melodyHistory.length = 0;
    this.lastNoteIndex = -1;
  }


  destroy(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  // ─── Render loop ────────────────────────────────────────────────────────────

  private startLoop(): void {
    this.zone.runOutsideAngular(() => {
      const tick = () => {
        this.rafId = requestAnimationFrame(tick);
        this.render();
      };
      this.rafId = requestAnimationFrame(tick);
    });
  }

  private render(): void {
    const { ctx, dpr, logicalW, logicalH } = this;
    const pw = logicalW * dpr;
    const ph = logicalH * dpr;

    ctx.fillStyle = VISUAL_CONFIG.bgColor;
    ctx.fillRect(0, 0, pw, ph);

    // Decay note intensities
    for (let i = 0; i < NOTE_COUNT; i++) {
      this.noteIntensity[i] *= VISUAL_CONFIG.noteDecay;
    }

    // Boost active note
    const pitch = this.currentPitch;
    if (pitch) {
      this.noteIntensity[pitch.noteIndex] = Math.min(
        1,
        this.noteIntensity[pitch.noteIndex] + this.currentVolume * VISUAL_CONFIG.intensityBoost,
      );
    }

    const cx = pw / 2;
    const cy = ph / 2;
    const minDim = Math.min(logicalW, logicalH) * dpr;
    const wheelR = minDim * VISUAL_CONFIG.wheelRadiusFraction;
    const innerR = wheelR * VISUAL_CONFIG.segmentInnerRatio;
    const activeHue = pitch ? VISUAL_CONFIG.noteHues[pitch.noteIndex] : -1;

    // ── Atmosphere ──
    this.drawAtmosphere(cx, cy, wheelR, activeHue);

    // ── Repeat flash (behind everything) ──
    if (this.repeatFlash > 0.02) {
      this.drawRepeatFlash(cx, cy, innerR);
      this.repeatFlash *= VISUAL_CONFIG.repeatFlashDecay;
    }

    // ── Mode-specific visual ──
    if (this.mode === 'wave') {
      this.drawWaveRing(cx, cy, wheelR, activeHue);
      this.drawCenterNote(cx, cy, innerR, minDim, pitch);
    } else {
      this.drawNoteLabels(cx, cy, innerR, minDim);
      this.drawMelodyArcs(cx, cy, innerR);
    }

    // ── Tuner bar ──
    if (pitch) {
      this.drawTunerBar(cx, cy, wheelR, pitch);
    }
  }

  // ─── Drawing helpers ────────────────────────────────────────────────────────

  private drawNoteLabels(cx: number, cy: number, innerR: number, minDim: number): void {
    const { ctx, dpr } = this;
    const labelR = innerR * 1.28;
    const labelSize = Math.round(minDim * 0.04);
    ctx.font = `300 ${labelSize}px 'Inter', system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < NOTE_COUNT; i++) {
      const hue = VISUAL_CONFIG.noteHues[i];
      const intensity = this.noteIntensity[i];
      const inScale = !this.activeNotes || this.activeNotes.has(i);
      const midAngle = -Math.PI / 2 + i * SEGMENT_SPAN + SEGMENT_SPAN / 2;
      const lx = cx + Math.cos(midAngle) * labelR;
      const ly = cy + Math.sin(midAngle) * labelR;

      const baseAlpha = inScale ? 0.3 + intensity * 0.7 : 0.08;
      ctx.fillStyle = `hsla(${hue}, 70%, 75%, ${baseAlpha})`;

      if (inScale && intensity > 0.05) {
        ctx.save();
        ctx.shadowColor = `hsla(${hue}, 80%, 65%, ${intensity})`;
        ctx.shadowBlur = 10 * dpr * intensity;
        ctx.fillText(VISUAL_CONFIG.noteNames[i], lx, ly);
        ctx.restore();
      } else {
        ctx.fillText(VISUAL_CONFIG.noteNames[i], lx, ly);
      }
    }
  }

  private drawRepeatFlash(cx: number, cy: number, innerR: number): void {
    const { ctx, dpr } = this;
    // Ring expands as flash decays: starts at innerR, grows outward
    const progress = 1 - this.repeatFlash; // 0 = just triggered, 1 = faded
    const r = innerR * (1 + progress * 1.8);
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, TAU);
    ctx.strokeStyle = `rgba(255, 255, 255, ${this.repeatFlash * 0.55})`;
    ctx.lineWidth = 2.5 * dpr * this.repeatFlash;
    ctx.stroke();
    ctx.restore();
  }

  private drawAtmosphere(cx: number, cy: number, wheelR: number, activeHue: number): void {
    if (activeHue < 0) return;
    const { ctx, dpr } = this;
    const r = wheelR * 1.6;
    const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r);
    grad.addColorStop(0, `hsla(${activeHue}, 70%, 25%, 0.12)`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }

  private drawWaveRing(cx: number, cy: number, wheelR: number, activeHue: number): void {
    const wf = this.currentWaveform;
    if (!wf) return;

    const { ctx, dpr } = this;
    const N = VISUAL_CONFIG.waveSamples;
    const baseR = wheelR * VISUAL_CONFIG.waveBaseRadiusFactor;
    const ampR = wheelR * VISUAL_CONFIG.waveAmplitudeFactor;

    // Use every (wf.length / N)-th sample
    const step = Math.floor(wf.length / N);
    const hue = activeHue >= 0 ? activeHue : 200;
    const alpha = activeHue >= 0 ? 0.75 : 0.2;

    ctx.save();
    ctx.beginPath();
    for (let i = 0; i < N; i++) {
      const sample = wf[i * step] ?? 0;
      const r = baseR + sample * ampR;
      const angle = (i / N) * TAU - Math.PI / 2;
      const x = cx + r * Math.cos(angle);
      const y = cy + r * Math.sin(angle);
      i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.strokeStyle = `hsla(${hue}, 80%, 65%, ${alpha})`;
    ctx.lineWidth = VISUAL_CONFIG.waveStrokeWidth * dpr;
    ctx.shadowColor = `hsla(${hue}, 80%, 65%, 0.4)`;
    ctx.shadowBlur = 6 * dpr;
    ctx.stroke();
    ctx.restore();
  }

  private drawMelodyArcs(cx: number, cy: number, innerR: number): void {
    const { ctx, dpr, melodyHistory } = this;
    if (melodyHistory.length < 2) return;

    const total = melodyHistory.length;

    for (let i = 0; i < total - 1; i++) {
      const a = melodyHistory[i];
      const b = melodyHistory[i + 1];

      const alpha = 0.05 + (i / (total - 1)) * 0.85;

      // Points on the inner ring for each note (segment midpoint)
      const angleA = -Math.PI / 2 + a.noteIndex * SEGMENT_SPAN + SEGMENT_SPAN / 2;
      const angleB = -Math.PI / 2 + b.noteIndex * SEGMENT_SPAN + SEGMENT_SPAN / 2;

      const ax = cx + Math.cos(angleA) * innerR;
      const ay = cy + Math.sin(angleA) * innerR;
      const bx = cx + Math.cos(angleB) * innerR;
      const by = cy + Math.sin(angleB) * innerR;

      // Control point: center area + unique offset fixed at arc creation
      const cpx = cx + b.cpOffsetX * innerR;
      const cpy = cy + b.cpOffsetY * innerR;

      // Gradient along the arc
      const grad = ctx.createLinearGradient(ax, ay, bx, by);
      grad.addColorStop(0, `hsla(${a.hue}, 80%, 65%, ${alpha})`);
      grad.addColorStop(1, `hsla(${b.hue}, 80%, 65%, ${alpha})`);

      ctx.save();
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.quadraticCurveTo(cpx, cpy, bx, by);
      ctx.strokeStyle = grad;
      ctx.lineWidth = b.lineWidth * dpr;
      if (alpha > 0.4) {
        ctx.shadowColor = `hsla(${b.hue}, 80%, 65%, ${alpha * 0.5})`;
        ctx.shadowBlur = 8 * dpr;
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawCenterNote(
    cx: number, cy: number, innerR: number, minDim: number,
    pitch: PitchInfo | null,
  ): void {
    const { ctx } = this;

    // Background circle
    ctx.beginPath();
    ctx.arc(cx, cy, innerR * 0.82, 0, TAU);
    ctx.fillStyle = 'rgba(10,10,10,0.72)';
    ctx.fill();

    if (!pitch) return;

    const activeIntensity = this.noteIntensity[pitch.noteIndex];
    const hue = VISUAL_CONFIG.noteHues[pitch.noteIndex];

    const noteSize = Math.round(minDim * 0.16);
    ctx.font = `300 ${noteSize}px 'Inter', system-ui, sans-serif`;
    ctx.fillStyle = `hsla(${hue}, 80%, 75%, ${activeIntensity})`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(pitch.noteName, cx, cy + noteSize * 0.3);

    const octaveSize = Math.round(minDim * 0.055);
    ctx.font = `300 ${octaveSize}px 'Inter', system-ui, sans-serif`;
    ctx.fillStyle = `hsla(${hue}, 60%, 60%, ${activeIntensity * 0.7})`;
    ctx.textBaseline = 'top';
    ctx.fillText(String(pitch.octave), cx, cy + noteSize * 0.38);
  }

  private drawTunerBar(cx: number, cy: number, wheelR: number, pitch: PitchInfo): void {
    const { ctx, dpr } = this;
    const hue = VISUAL_CONFIG.noteHues[pitch.noteIndex];
    const inTune = Math.abs(pitch.cents) <= VISUAL_CONFIG.inTuneCentsThreshold;
    const barColor = inTune ? '#4ade80' : `hsl(${hue}, 70%, 65%)`;

    const barY = cy + wheelR * 1.42;
    const barHalfW = wheelR * 0.85;
    const barH = 3 * dpr;
    const dotR = VISUAL_CONFIG.tunerDotRadius * dpr;

    ctx.beginPath();
    ctx.roundRect(cx - barHalfW, barY - barH / 2, barHalfW * 2, barH, barH / 2);
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.fill();

    ctx.beginPath();
    ctx.rect(cx - dpr, barY - dotR * 0.6, dpr * 2, dotR * 1.2);
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.fill();

    const labelSize = Math.round(dotR * 1.2);
    ctx.font = `300 ${labelSize}px 'Inter', system-ui, sans-serif`;
    ctx.fillStyle = 'rgba(255,255,255,0.3)';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♭', cx - barHalfW - dotR * 1.6, barY);
    ctx.fillText('♯', cx + barHalfW + dotR * 1.6, barY);

    const dotX = cx + (pitch.cents / 50) * barHalfW;
    ctx.save();
    ctx.shadowColor = barColor;
    ctx.shadowBlur = inTune ? 10 * dpr : 4 * dpr;
    ctx.beginPath();
    ctx.arc(dotX, barY, dotR, 0, TAU);
    ctx.fillStyle = barColor;
    ctx.fill();
    ctx.restore();
  }


  private syncSize(): void {
    const rect = this.canvas.getBoundingClientRect();
    this.logicalW = rect.width || window.innerWidth;
    this.logicalH = rect.height || window.innerHeight;
    this.dpr = Math.min(window.devicePixelRatio || 1, VISUAL_CONFIG.maxDpr);
    this.canvas.width = Math.round(this.logicalW * this.dpr);
    this.canvas.height = Math.round(this.logicalH * this.dpr);
  }
}
