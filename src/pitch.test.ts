import { expect, test } from 'vitest';
import { onStave, strongestNote } from './pitch';

const binHz = 44100 / 4096;
const tone = (...hz: number[]) => {
  const spectrum = new Array(2048).fill(0.001);
  hz.forEach((f, i) => (spectrum[Math.round(f / binHz)] = 1 / (i + 1)));
  return spectrum;
};

test('hears A4 with its overtones, and nothing in a flat hiss', () => {
  expect(strongestNote(tone(440, 880, 1320), binHz)).toBe(69);
  expect(strongestNote(new Array(2048).fill(0.2), binHz)).toBeNull();
});

test('puts notes on their treble stave places', () => {
  expect(onStave(64).y).toBe(66); // E4, bottom line
  expect(onStave(71).y).toBe(42); // B4, middle line
  expect(onStave(77).y).toBe(18); // F5, top line
  expect(onStave(73)).toMatchObject({ name: 'C♯', sharp: true, y: 36 });
  expect(onStave(52).y).toBe(66); // E3 moves up an octave
});
