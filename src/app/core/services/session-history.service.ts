import { Injectable } from '@angular/core';
import { VISUAL_CONFIG } from '../config/visual.config';
import { PitchInfo } from '../models/pitch-info.model';

export interface NoteEvent {
  noteIndex: number;
  octave: number;
  midiNote: number;
  startMs: number;
  durationMs: number;
}

export interface SessionStats {
  lowestMidi: number;
  highestMidi: number;
  mostUsedNoteIndex: number;
  totalDistinctNotes: number;
}

@Injectable({ providedIn: 'root' })
export class SessionHistoryService {
  private readonly events: NoteEvent[] = [];
  private readonly seenNotes = new Set<number>(); // distinct MIDI notes heard
  private currentEvent: NoteEvent | null = null;
  private readonly sessionStartMs = Date.now();

  getDistinctNoteCount(): number {
    return this.seenNotes.size;
  }

  onPitch(pitch: PitchInfo | null): void {
    const nowRelative = Date.now() - this.sessionStartMs;

    if (!pitch) {
      if (this.currentEvent) {
        this.currentEvent.durationMs = nowRelative - this.currentEvent.startMs;
        this.currentEvent = null;
      }
      return;
    }

    const midiNote = pitch.noteIndex + (pitch.octave + 1) * 12;

    if (this.currentEvent && this.currentEvent.midiNote === midiNote) {
      this.currentEvent.durationMs = nowRelative - this.currentEvent.startMs;
      return;
    }

    if (this.currentEvent) {
      this.currentEvent.durationMs = nowRelative - this.currentEvent.startMs;
    }

    const event: NoteEvent = {
      noteIndex: pitch.noteIndex,
      octave: pitch.octave,
      midiNote,
      startMs: nowRelative,
      durationMs: 0,
    };

    this.events.push(event);
    this.currentEvent = event;
    this.seenNotes.add(midiNote);

    // Prune events older than 60s
    const cutoff = nowRelative - 60_000;
    while (this.events.length > 0 && this.events[0].startMs < cutoff) {
      this.events.shift();
    }
  }

  /** Returns events whose startMs falls within the last windowMs milliseconds */
  getRecent(windowMs: number): NoteEvent[] {
    const now = Date.now() - this.sessionStartMs;
    return this.events.filter((e) => e.startMs >= now - windowMs);
  }

  /** Total duration (ms) spent on each noteIndex (0-11) */
  getNoteDurations(): Float32Array {
    const durations = new Float32Array(12);
    for (const e of this.events) {
      durations[e.noteIndex] += e.durationMs;
    }
    if (this.currentEvent) {
      durations[this.currentEvent.noteIndex] +=
        Date.now() - this.sessionStartMs - this.currentEvent.startMs;
    }
    return durations;
  }

  getStats(): SessionStats {
    if (this.events.length === 0) {
      return { lowestMidi: 60, highestMidi: 60, mostUsedNoteIndex: 0, totalDistinctNotes: this.seenNotes.size };
    }

    let lowestMidi = Infinity;
    let highestMidi = -Infinity;
    for (const e of this.events) {
      if (e.midiNote < lowestMidi) lowestMidi = e.midiNote;
      if (e.midiNote > highestMidi) highestMidi = e.midiNote;
    }

    const durations = this.getNoteDurations();
    let mostUsedNoteIndex = 0;
    let maxDur = 0;
    for (let i = 0; i < 12; i++) {
      if (durations[i] > maxDur) { maxDur = durations[i]; mostUsedNoteIndex = i; }
    }

    return { lowestMidi, highestMidi, mostUsedNoteIndex, totalDistinctNotes: this.seenNotes.size };
  }
}
