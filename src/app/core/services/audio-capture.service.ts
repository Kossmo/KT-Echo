import { Injectable, signal } from '@angular/core';
import { AUDIO_CONFIG } from '../config/audio.config';

export type MicrophoneState = 'idle' | 'requesting' | 'active' | 'denied';

@Injectable({ providedIn: 'root' })
export class AudioCaptureService {
  readonly state = signal<MicrophoneState>('idle');

  private audioContext: AudioContext | null = null;
  private analyserNode: AnalyserNode | null = null;
  private mediaStream: MediaStream | null = null;

  get analyser(): AnalyserNode | null {
    return this.analyserNode;
  }

  async requestMicrophone(): Promise<void> {
    if (this.state() !== 'idle') return;

    this.state.set('requesting');

    try {
      // AudioContext must be created in the same user gesture call stack (mobile requirement)
      this.audioContext = new AudioContext();
      this.mediaStream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });

      // Chrome suspends AudioContext created outside a user gesture — resume it now.
      // If resume() fails here (not a gesture context), the interaction fallback below will catch it.
      if (this.audioContext.state === 'suspended') {
        await this.audioContext.resume().catch(() => {});
      }

      // Fallback: resume on first user interaction (click/keydown/touch) if still suspended
      if (this.audioContext.state !== 'running') {
        const ctx = this.audioContext;
        const resume = () => ctx.resume();
        document.addEventListener('click', resume, { once: true });
        document.addEventListener('keydown', resume, { once: true });
        document.addEventListener('touchstart', resume, { once: true });
      }

      this.analyserNode = this.audioContext.createAnalyser();
      this.analyserNode.fftSize = AUDIO_CONFIG.fftSize;
      this.analyserNode.smoothingTimeConstant = AUDIO_CONFIG.smoothingTimeConstant;

      const source = this.audioContext.createMediaStreamSource(this.mediaStream);
      // Connect source → analyser only — never to destination (no mic playback)
      source.connect(this.analyserNode);

      this.state.set('active');
    } catch {
      this.state.set('denied');
      this.cleanup();
    }
  }

  stop(): void {
    this.cleanup();
    this.state.set('idle');
  }

  private cleanup(): void {
    this.mediaStream?.getTracks().forEach((t) => t.stop());
    this.mediaStream = null;
    this.analyserNode = null;
    this.audioContext?.suspend();
    this.audioContext = null;
  }
}
