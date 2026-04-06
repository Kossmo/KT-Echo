export interface PitchInfo {
  frequency: number; // Hz
  noteIndex: number; // 0-11  (C=0, C#=1, ..., B=11)
  noteName: string;  // e.g. "A♯"
  octave: number;    // e.g. 4
  cents: number;     // -50 to +50
}
