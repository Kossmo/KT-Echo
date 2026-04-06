export const AUDIO_CONFIG = {
  fftSize: 2048,
  // No smoothing — YIN needs the raw time-domain signal
  smoothingTimeConstant: 0,
  silenceThreshold: 0.015, // RMS below this = silence
  pitchMin: 60,            // Hz — lower bound of vocal range
  pitchMax: 1050,          // Hz — upper bound of vocal range
  yinThreshold: 0.1,       // Lower = more accurate but misses more frames
} as const;
