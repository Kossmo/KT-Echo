import { Injectable } from '@angular/core';
import { VISUAL_CONFIG } from '../config/visual.config';
import { PitchInfo } from '../models/pitch-info.model';

@Injectable({ providedIn: 'root' })
export class NoteMapperService {
  map(frequency: number): PitchInfo {
    // Convert frequency to MIDI note number (A4 = 69 = 440 Hz)
    const midi = 69 + 12 * Math.log2(frequency / 440);
    const midiRounded = Math.round(midi);

    const noteIndex = ((midiRounded % 12) + 12) % 12; // ensure 0-11
    const octave = Math.floor(midiRounded / 12) - 1;
    const noteName = VISUAL_CONFIG.noteNames[noteIndex];

    // Ideal frequency for the nearest semitone
    const idealFrequency = 440 * Math.pow(2, (midiRounded - 69) / 12);
    const cents = 1200 * Math.log2(frequency / idealFrequency);

    return { frequency, noteIndex, noteName, octave, cents };
  }
}
