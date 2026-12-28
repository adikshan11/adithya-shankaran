/* The strongest note in a spectrum, and where it sits on a treble stave. */

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B'];
const LETTER = [0, 0, 1, 1, 2, 3, 3, 4, 4, 5, 5, 6];
const LOW = 48; // C3
const HIGH = 84; // C6

/* `spectrum` holds linear loudness per bin, `binHz` apart. Each candidate note is scored with its first overtones, so a
   loud overtone is not mistaken for the note. Null when nothing stands out (silence, drums, noise). */
export function strongestNote(spectrum: ArrayLike<number>, binHz: number): number | null {
  const at = (hz: number) => {
    const bin = Math.round(hz / binHz);
    return bin < spectrum.length - 1 ? Math.max(spectrum[bin - 1] ?? 0, spectrum[bin], spectrum[bin + 1]) : 0;
  };
  let best = 0;
  let found = LOW;
  let total = 0;
  for (let midi = LOW; midi <= HIGH; midi++) {
    const hz = 440 * 2 ** ((midi - 69) / 12);
    // a note must be heard at its own pitch, or an overtone below it would claim it
    const score = at(hz) && at(hz) + at(hz * 2) / 2 + at(hz * 3) / 3;
    total += score;
    if (score > best) {
      best = score;
      found = midi;
    }
  }
  return best > 0.01 && best > (total / (HIGH - LOW + 1)) * 3 ? found : null;
}

/* A played key on the same stave, moved by octaves into C4..B5 so it needs at most one ledger line. */
export function onLedger(midi: number) {
  const pc = midi % 12;
  const octave = Math.min(5, Math.max(4, Math.floor(midi / 12) - 1));
  const step = (octave - 4) * 7 + LETTER[pc] - 2; // steps above E4, the bottom line
  return { name: NAMES[pc], sharp: NAMES[pc].length > 1, y: 66 - step * 6, ledger: step <= -2 ? 78 : step >= 10 ? 6 : null };
}

/* Lines at y 18, 30, 42, 54, 66 are F5, D5, B4, G4, E4. Notes outside move by octaves, keeping their names. */
export function onStave(midi: number) {
  const pc = midi % 12;
  let step = (Math.floor(midi / 12) - 1) * 7 + LETTER[pc] - 30; // 30 is E4, the bottom line
  while (step < -1) step += 7;
  while (step > 9) step -= 7;
  return { name: NAMES[pc], sharp: NAMES[pc].length > 1, y: 66 - step * 6 };
}
