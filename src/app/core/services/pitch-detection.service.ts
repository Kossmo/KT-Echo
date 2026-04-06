import { Injectable, inject } from '@angular/core';
import { AUDIO_CONFIG } from '../config/audio.config';
import { PitchInfo } from '../models/pitch-info.model';
import { NoteMapperService } from './note-mapper.service';

@Injectable({ providedIn: 'root' })
export class PitchDetectionService {
  private readonly noteMapper = inject(NoteMapperService);

  // Pre-allocated buffers — zero allocation per frame
  private readonly floatBuffer = new Float32Array(AUDIO_CONFIG.fftSize);
  private readonly yinBuffer = new Float32Array(AUDIO_CONFIG.fftSize / 2);

  lastRms = 0;

  /** Exposes the time-domain float buffer after the last detect() call */
  get waveformBuffer(): Float32Array {
    return this.floatBuffer;
  }

  detect(analyser: AnalyserNode): PitchInfo | null {
    analyser.getFloatTimeDomainData(this.floatBuffer);

    this.lastRms = this.computeRms();
    if (this.lastRms < AUDIO_CONFIG.silenceThreshold) return null;

    const frequency = this.runYin(analyser.context.sampleRate);
    if (frequency < 0) return null;
    if (frequency < AUDIO_CONFIG.pitchMin || frequency > AUDIO_CONFIG.pitchMax) return null;

    return this.noteMapper.map(frequency);
  }

  private computeRms(): number {
    let sum = 0;
    const N = this.floatBuffer.length;
    for (let i = 0; i < N; i++) {
      sum += this.floatBuffer[i] * this.floatBuffer[i];
    }
    return Math.sqrt(sum / N);
  }

  /**
   * YIN pitch detection algorithm.
   * de Cheveigné & Kawahara (2002) — "YIN, a fundamental frequency estimator for speech and music"
   * Returns the fundamental frequency in Hz, or -1 if not found.
   */
  private runYin(sampleRate: number): number {
    const halfSize = this.yinBuffer.length;
    const { yinThreshold } = AUDIO_CONFIG;

    // Step 2: Difference function
    // d(tau) = sum_j (x[j] - x[j+tau])²
    this.yinBuffer[0] = 1;
    for (let tau = 1; tau < halfSize; tau++) {
      let sum = 0;
      for (let j = 0; j < halfSize; j++) {
        const diff = this.floatBuffer[j] - this.floatBuffer[j + tau];
        sum += diff * diff;
      }
      this.yinBuffer[tau] = sum;
    }

    // Step 3: Cumulative mean normalized difference function
    // d'(tau) = d(tau) / [(1/tau) * sum_{j=1}^{tau} d(j)]
    let runningSum = 0;
    for (let tau = 1; tau < halfSize; tau++) {
      runningSum += this.yinBuffer[tau];
      this.yinBuffer[tau] *= tau / runningSum;
    }

    // Step 4: Absolute threshold — find first dip below threshold
    let tau = 2;
    while (tau < halfSize) {
      if (this.yinBuffer[tau] < yinThreshold) {
        // Follow the minimum
        while (tau + 1 < halfSize && this.yinBuffer[tau + 1] < this.yinBuffer[tau]) {
          tau++;
        }
        break;
      }
      tau++;
    }

    if (tau === halfSize || this.yinBuffer[tau] >= yinThreshold) {
      return -1; // no pitch found
    }

    // Step 5: Parabolic interpolation for sub-sample accuracy
    const x0 = tau > 1 ? tau - 1 : tau;
    const x2 = tau + 1 < halfSize ? tau + 1 : tau;

    let betterTau: number;
    if (x0 === tau) {
      betterTau = this.yinBuffer[tau] <= this.yinBuffer[x2] ? tau : x2;
    } else if (x2 === tau) {
      betterTau = this.yinBuffer[tau] <= this.yinBuffer[x0] ? tau : x0;
    } else {
      const denom = 2 * (2 * this.yinBuffer[tau] - this.yinBuffer[x2] - this.yinBuffer[x0]);
      betterTau =
        denom === 0 ? tau : tau + (this.yinBuffer[x2] - this.yinBuffer[x0]) / denom;
    }

    return sampleRate / betterTau;
  }
}
