export const VISUAL_CONFIG = {
  bgColor: '#0a0a0a',

  // Hue for each of the 12 chromatic notes (C, C#, D, D#, E, F, F#, G, G#, A, A#, B)
  noteHues: [0, 30, 60, 90, 120, 150, 180, 210, 240, 270, 300, 330] as const,

  // Display names (using ♯ unicode symbol)
  noteNames: ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'] as const,

  // Wheel geometry
  wheelRadiusFraction: 0.36, // fraction of min(width, height)
  segmentGap: 0.04,          // radians gap between segments
  segmentInnerRatio: 0.45,   // inner radius = wheelRadius * this

  // Note intensity decay multiplier per frame (~60fps: 0.96 ≈ 2.5s half-life)
  noteDecay: 0.96,

  // How much volume contributes to intensity boost per frame
  intensityBoost: 0.4,

  // Cents threshold for "in tune" green indicator
  inTuneCentsThreshold: 8,

  // Tuner bar geometry
  tunerDotRadius: 6, // px (logical)

  maxDpr: 2,

  // --- Wave mode ---
  // Oscilloscope ring: how many samples to use from the waveform buffer
  waveSamples: 512,
  // Ring base radius = wheelRadius * this
  waveBaseRadiusFactor: 0.55,
  // Max displacement = wheelRadius * this (at full amplitude)
  waveAmplitudeFactor: 0.12,
  // Ring stroke width (logical px)
  waveStrokeWidth: 1.5,

  // --- Repeat flash ---
  repeatFlashDecay: 0.97, // multiplier per frame (~2s to fade)

  // --- Melody mode ---
  // Max number of note-change events to keep in history
  melodyHistoryMax: 20,
  // Stroke width range (logical px) — thin for quiet, thick for loud
  melodyStrokeMin: 1,
  melodyStrokeMax: 3.5,
  // Bezier control point pull toward center (0 = at center, 1 = on inner ring)
  melodyCpPull: 0.35,
} as const;
