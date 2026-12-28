// Which computer key plays which note, as semitones above the base C. Shared by the full piano and the one on the page.
export const PC_KEYS: [string, number, string][] = [
  ['KeyA', -1, 'A'], ['KeyZ', 0, 'Z'], ['KeyS', 1, 'S'], ['KeyX', 2, 'X'], ['KeyD', 3, 'D'], ['KeyC', 4, 'C'], ['KeyV', 5, 'V'], ['KeyF', 5, 'F'], ['KeyG', 6, 'G'],
  ['KeyB', 7, 'B'], ['KeyH', 8, 'H'], ['KeyN', 9, 'N'], ['KeyJ', 10, 'J'], ['KeyM', 11, 'M'],
  // , . / carry the bottom row on into the next octave: the same C, D and E as Q, W and E.
  ['Comma', 12, ','], ['KeyK', 12, 'K'], ['KeyL', 13, 'L'], ['Period', 14, '.'], ['Semicolon', 15, ';'], ['Slash', 16, '/'],
  ['KeyQ', 12, 'Q'], ['Digit3', 13, '3'], ['KeyW', 14, 'W'], ['Digit4', 15, '4'], ['KeyE', 16, 'E'], ['KeyR', 17, 'R'], ['Digit5', 18, '5'],
  ['KeyT', 19, 'T'], ['Digit6', 20, '6'], ['KeyY', 21, 'Y'], ['Digit7', 22, '7'], ['KeyU', 23, 'U'], ['KeyI', 24, 'I'], ['Digit9', 25, '9'],
  ['KeyO', 26, 'O'], ['Digit0', 27, '0'], ['KeyP', 28, 'P'], ['BracketLeft', 29, '['], ['Equal', 30, '='], ['BracketRight', 31, ']'],
];
export const PC_KEY_OFFSET = Object.fromEntries(PC_KEYS.map(([code, offset]) => [code, offset]));
