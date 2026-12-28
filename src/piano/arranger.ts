// A 61-key arranger keyboard in the browser, modelled on the panel of a Korg Pa300.
// Tones are recorded samples: the Salamander Grand Piano (a Yamaha C5, Alexander Holm, CC BY 3.0) and the
// FluidR3 GM soundfont (CC BY 3.0), served from /samples and loaded only when the piano opens or a sound is picked,
// middle octaves first. Drums, tabla, and any note played before its samples arrive are synthesised with the Web Audio API.
import { parseScore } from './midi';
import type { Note } from './midi';
import { barLength, meters } from './notation';
import { preferPlayback, takePrimed, unlock } from './audioPrime';
import { PC_KEYS, PC_KEY_OFFSET } from './pcKeys';
import type { ScoreNote, TimeSignature } from './notation';
import type { Song } from './songs';

export const LOW = 36; // C2
export const HIGH = 96; // C7, 61 keys
export const SPLIT = 60; // middle C: keys below it set the chord while a style runs

export const NOTE_NAMES = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const SPOKEN = ['C', 'C sharp', 'D', 'D sharp', 'E', 'F', 'F sharp', 'G', 'G sharp', 'A', 'A sharp', 'B'];

export const isBlack = (midi: number) => [1, 3, 6, 8, 10].includes(midi % 12);
export const keyName = (midi: number) => {
  const octave = Math.floor(midi / 12) - 1;
  return isBlack(midi) ? `${SPOKEN[midi % 12]} ${octave}` : `${SPOKEN[midi % 12]}${octave}`;
};
const mtof = (midi: number) => 440 * 2 ** ((midi - 69) / 12);

// Computer keyboard, two rows, one key per note, by physical key position (event.code) so any layout works.
// A plays the B just below the base C, F plays the same F as V, and K the same C as , and Q. Bottom row: Z X C V B N M are the white keys of one octave from the base C, with S D and G H J as its black keys,
// laid out like a real keyboard; , . / continue it (C D E) with L and ; as the black keys between them (C# and D#, as 3 and 4). Top row:
// Q W E R T Y U I O P [ ] are the white keys from the next C up, with 3 4, 5 6 7, 9 0 and = as its black keys. Together they reach 33 notes. [code, offset, label]
export { PC_KEYS, PC_KEY_OFFSET };
// The arrow keys move the base note an octave at a time, from C2 (the lowest key) to C5; keys that would land above C7 stay silent.
export const PC_BASE_MIN = 36;
export const PC_BASE_MAX = 72;

// Sample banks: every minor third, as recorded.
type Bank = { path: string; files: [string, number][]; loop: boolean; release: number };
const thirds = (names: [string, string, string, string]) => {
  const files: [string, number][] = [];
  for (let octave = 0; octave <= 8; octave++) {
    names.forEach((name, index) => {
      const midi = 12 * (octave + 1) + index * 3;
      if (midi >= 21 && midi <= 108) files.push([`${name}${octave}`, midi]);
    });
  }
  return files;
};
const salamanderFiles = thirds(['C', 'Ds', 'Fs', 'A']);
const fluidFiles = thirds(['C', 'Eb', 'Gb', 'A']).filter(([, midi]) => midi >= 24);
const fluidMid = fluidFiles.filter(([, midi]) => midi >= 36 && midi <= 96);
const fluid = (name: string, loop: boolean, release: number, files = fluidFiles): Bank => ({ path: `/samples/fluidr3/${name}/`, files, loop, release });

const BANKS: Record<string, Bank> = {
  salamander: { path: '/samples/salamander/', files: salamanderFiles, loop: false, release: 0.32 },
  bright: fluid('bright_acoustic_piano', false, 0.3),
  honkytonk: fluid('honkytonk_piano', false, 0.3),
  tine: fluid('electric_piano_1', false, 0.4),
  fm: fluid('electric_piano_2', false, 0.4),
  drawbar: fluid('drawbar_organ', true, 0.08),
  church: fluid('church_organ', true, 0.5),
  nylon: fluid('acoustic_guitar_nylon', false, 0.3),
  steel: fluid('acoustic_guitar_steel', false, 0.3),
  strings: fluid('string_ensemble_1', true, 0.6),
  pizzicato: fluid('pizzicato_strings', false, 0.2),
  brass: fluid('brass_section', true, 0.2),
  horn: fluid('french_horn', true, 0.3),
  saw: fluid('lead_2_sawtooth', true, 0.2),
  square: fluid('lead_1_square', true, 0.2),
  pad: fluid('pad_2_warm', true, 1.2),
  choir: fluid('choir_aahs', true, 0.8),
  bass: fluid('electric_bass_finger', false, 0.1),
  accordion: fluid('accordion', true, 0.12, fluidMid),
  violin: fluid('violin', true, 0.3, fluidMid),
  cello: fluid('cello', true, 0.35, fluidMid),
  harp: fluid('orchestral_harp', false, 0.6, fluidMid),
  trumpet: fluid('trumpet', true, 0.15, fluidMid),
  flute: fluid('flute', true, 0.2, fluidMid),
  clarinet: fluid('clarinet', true, 0.15, fluidMid),
  sax: fluid('alto_sax', true, 0.15, fluidMid),
  harmonica: fluid('harmonica', true, 0.12, fluidMid),
  vibes: fluid('vibraphone', false, 0.8, fluidMid),
  marimba: fluid('marimba', false, 0.3, fluidMid),
  sitar: fluid('sitar', false, 0.6, fluidMid),
  shehnai: fluid('shanai', true, 0.15, fluidMid),
  santoor: fluid('dulcimer', false, 0.5, fluidMid),
  koto: fluid('koto', false, 0.4, fluidMid),
};

// Download the grand piano's notes nearest middle C into the browser cache before the piano is opened, so opening it
// only has to decode them. No AudioContext is needed for this.
const fetched = new Map<string, Promise<ArrayBuffer>>(); // downloaded ahead, waiting to be decoded
const used = new Set<string>(); // already taken by an engine, so not worth asking for ahead of time again
const download = (url: string) => fetch(url).then((response) => response.arrayBuffer());

// A recording reaches seven semitones either way, so these five (F♯2 to F♯6) make every key of the 61 sound like
// the piano while the rest are still arriving.
const SPREAD = [42, 54, 66, 78, 90];

// Without a count: the spread, for the large piano. With one: that many around middle C, for the small keyboard.
export function prefetchGrand(count?: number) {
  const wanted = count
    ? [...salamanderFiles].sort((a, b) => Math.abs(a[1] - 62) - Math.abs(b[1] - 62)).slice(0, count)
    : salamanderFiles.filter(([, midi]) => SPREAD.includes(midi));
  for (const [file] of wanted) {
    const url = `/samples/salamander/${file}.mp3`;
    if (fetched.has(url) || used.has(url)) continue;
    const bytes = download(url);
    fetched.set(url, bytes);
    bytes.catch(() => fetched.delete(url));
  }
}


type Kind = 'piano' | 'epiano' | 'organ' | 'pluck' | 'strings' | 'brass' | 'lead' | 'pad' | 'bass';
export type Sound = { category: string; name: string; bank: string; kind: Kind; bright?: boolean };

export const categories = ['Piano', 'E.Piano', 'Organ', 'Guitar', 'Strings', 'Brass', 'Woodwind', 'Mallet', 'Ethnic', 'Synth', 'Pad', 'Bass'];

export const sounds: Sound[] = [
  { category: 'Piano', name: 'Grand Piano', bank: 'salamander', kind: 'piano' },
  { category: 'Piano', name: 'Bright Piano', bank: 'bright', kind: 'piano', bright: true },
  { category: 'Piano', name: 'Honky-Tonk', bank: 'honkytonk', kind: 'piano' },
  { category: 'E.Piano', name: 'Tine E.Piano', bank: 'tine', kind: 'epiano' },
  { category: 'E.Piano', name: 'FM E.Piano', bank: 'fm', kind: 'epiano' },
  { category: 'Organ', name: 'Drawbar Organ', bank: 'drawbar', kind: 'organ' },
  { category: 'Organ', name: 'Church Organ', bank: 'church', kind: 'organ' },
  { category: 'Organ', name: 'Accordion', bank: 'accordion', kind: 'organ' },
  { category: 'Guitar', name: 'Nylon Guitar', bank: 'nylon', kind: 'pluck' },
  { category: 'Guitar', name: 'Steel Guitar', bank: 'steel', kind: 'pluck' },
  { category: 'Strings', name: 'String Ensemble', bank: 'strings', kind: 'strings' },
  { category: 'Strings', name: 'Violin', bank: 'violin', kind: 'strings' },
  { category: 'Strings', name: 'Cello', bank: 'cello', kind: 'strings' },
  { category: 'Strings', name: 'Pizzicato', bank: 'pizzicato', kind: 'pluck' },
  { category: 'Strings', name: 'Concert Harp', bank: 'harp', kind: 'pluck' },
  { category: 'Brass', name: 'Brass Section', bank: 'brass', kind: 'brass' },
  { category: 'Brass', name: 'Trumpet', bank: 'trumpet', kind: 'brass' },
  { category: 'Brass', name: 'French Horn', bank: 'horn', kind: 'brass' },
  { category: 'Woodwind', name: 'Flute', bank: 'flute', kind: 'lead' },
  { category: 'Woodwind', name: 'Clarinet', bank: 'clarinet', kind: 'lead' },
  { category: 'Woodwind', name: 'Alto Sax', bank: 'sax', kind: 'lead' },
  { category: 'Woodwind', name: 'Harmonica', bank: 'harmonica', kind: 'lead' },
  { category: 'Mallet', name: 'Vibraphone', bank: 'vibes', kind: 'pluck' },
  { category: 'Mallet', name: 'Marimba', bank: 'marimba', kind: 'pluck' },
  { category: 'Ethnic', name: 'Sitar', bank: 'sitar', kind: 'pluck' },
  { category: 'Ethnic', name: 'Shehnai', bank: 'shehnai', kind: 'lead' },
  { category: 'Ethnic', name: 'Santoor', bank: 'santoor', kind: 'pluck' },
  { category: 'Ethnic', name: 'Koto', bank: 'koto', kind: 'pluck' },
  { category: 'Synth', name: 'Saw Lead', bank: 'saw', kind: 'lead' },
  { category: 'Synth', name: 'Square Lead', bank: 'square', kind: 'lead' },
  { category: 'Pad', name: 'Warm Pad', bank: 'pad', kind: 'pad' },
  { category: 'Pad', name: 'Choir Aahs', bank: 'choir', kind: 'pad' },
  { category: 'Bass', name: 'Finger Bass', bank: 'bass', kind: 'bass' },
];

export const soundNamed = (name: string) => sounds.find((item) => item.name === name) ?? sounds[0];
const sound = soundNamed;
const BASS = sound('Finger Bass');

// Each bar has `steps` sixteenth steps (16 for 4/4, 12 for 3/4 and 6/8). Bass entries are [step, interval from the chord
// root, length in steps]; comp entries are [step, length]. `swing` delays the off-beat eighths; `tabla` lists [step, bol].
type Bol = 'dha' | 'dhin' | 'ge' | 'na' | 'tin' | 'ka' | 'ti';
export type Style = {
  name: string;
  category: string;
  tempo: number;
  steps: number;
  beatSteps: number;
  swing?: number;
  kick: number[];
  snare: number[];
  hat: number[];
  open?: number[];
  rim?: number[];
  tabla?: [number, Bol][];
  bass: [number, number, number][];
  comp: [number, number][];
  compSound: Sound;
};

const eighths = [0, 2, 4, 6, 8, 10, 12, 14];
const quarters = [0, 4, 8, 12];
const sixteenths = Array.from({ length: 16 }, (_, step) => step);
const four = { steps: 16, beatSteps: 4 };

// The time signature a style is written in, for the screen and the sheet music.
export const styleMeter = (style: { steps: number; beatSteps: number }) => (style.steps === 12 ? (style.beatSteps === 4 ? '3/4' : '6/8') : '4/4');

export const styleCategories = ['Pop', 'Ballad', 'Rock', 'Dance', 'Jazz', 'Latin', 'World', 'Indian'];

export const styles: Style[] = [
  {
    name: '8Beat Pop', category: 'Pop', tempo: 100, ...four, kick: [0, 6, 8], snare: [4, 12], hat: eighths,
    bass: [[0, 0, 3], [6, 0, 2], [8, 7, 3], [14, 12, 2]], comp: [[0, 3], [4, 3], [8, 3], [12, 3]], compSound: sound('Tine E.Piano'),
  },
  {
    name: '16Beat Pop', category: 'Pop', tempo: 94, ...four, kick: [0, 7, 8, 10], snare: [4, 12], hat: sixteenths,
    bass: [[0, 0, 2], [3, 0, 1], [6, 0, 2], [8, 7, 2], [10, 7, 2], [14, 12, 2]], comp: [[0, 2], [3, 2], [6, 2], [8, 2], [11, 2], [14, 2]], compSound: sound('Steel Guitar'),
  },
  {
    name: 'Slow Ballad', category: 'Ballad', tempo: 72, ...four, kick: [0, 10], snare: [8], hat: eighths,
    bass: [[0, 0, 8], [8, 7, 6], [14, 0, 2]], comp: [[0, 16]], compSound: sound('String Ensemble'),
  },
  {
    name: 'Viennese Waltz', category: 'Ballad', tempo: 150, steps: 12, beatSteps: 4, kick: [0], snare: [], hat: [4, 8],
    bass: [[0, 0, 4]], comp: [[4, 3], [8, 3]], compSound: sound('Grand Piano'),
  },
  {
    name: 'Classic Rock', category: 'Rock', tempo: 118, ...four, kick: [0, 3, 8, 10], snare: [4, 12], hat: eighths, open: [14],
    bass: eighths.map((step) => [step, 0, 2] as [number, number, number]), comp: [[0, 6], [8, 6]], compSound: sound('Drawbar Organ'),
  },
  {
    name: 'Disco', category: 'Dance', tempo: 120, ...four, kick: quarters, snare: [4, 12], hat: eighths, open: [2, 6, 10, 14],
    bass: eighths.map((step, index) => [step, index % 2 ? 12 : 0, 1] as [number, number, number]), comp: [[2, 1], [6, 1], [10, 1], [14, 1]], compSound: sound('String Ensemble'),
  },
  {
    name: 'Funk', category: 'Dance', tempo: 100, ...four, kick: [0, 3, 6, 10], snare: [4, 12], rim: [7, 9, 15], hat: sixteenths,
    bass: [[0, 0, 1], [3, 12, 1], [6, 0, 1], [7, 10, 1], [10, 7, 1], [13, 0, 1]], comp: [[2, 1], [5, 1], [9, 1], [13, 1]], compSound: sound('Tine E.Piano'),
  },
  {
    name: 'Swing Jazz', category: 'Jazz', tempo: 140, ...four, swing: 0.34, kick: [0, 8], snare: [], hat: [0, 4, 6, 8, 12, 14], rim: [4, 12],
    bass: [[0, 0, 4], [4, 4, 4], [8, 7, 4], [12, 9, 4]], comp: [[6, 2], [12, 3]], compSound: sound('Grand Piano'),
  },
  {
    name: 'Bossa Nova', category: 'Latin', tempo: 128, ...four, kick: [0, 3, 4, 8, 11, 12], snare: [], hat: eighths, rim: [0, 3, 6, 10, 12],
    bass: [[0, 0, 3], [3, 7, 1], [4, 7, 4], [8, 0, 3], [11, 7, 1], [12, 7, 4]], comp: [[0, 2], [3, 2], [6, 2], [10, 2], [12, 2]], compSound: sound('Nylon Guitar'),
  },
  {
    name: 'Reggae One Drop', category: 'World', tempo: 76, ...four, kick: [8], snare: [], rim: [8], hat: eighths,
    bass: [[0, 0, 3], [6, 7, 2], [10, 0, 2]], comp: [[4, 1], [12, 1]], compSound: sound('Drawbar Organ'),
  },
  {
    name: 'Bhangra', category: 'World', tempo: 160, ...four, kick: [0, 3, 6, 8, 11, 14], snare: [4, 12], hat: eighths,
    bass: [[0, 0, 2], [3, 0, 2], [6, 7, 2], [8, 0, 2], [11, 0, 2], [14, 7, 2]], comp: [[0, 2], [3, 2], [8, 2], [11, 2]], compSound: sound('Sitar'),
  },
  {
    name: 'Keherwa (8 beats)', category: 'Indian', tempo: 84, steps: 16, beatSteps: 2, kick: [], snare: [], hat: [],
    tabla: [[0, 'dha'], [2, 'ge'], [4, 'na'], [6, 'tin'], [8, 'na'], [10, 'ka'], [12, 'dhin'], [14, 'na']],
    bass: [[0, 0, 4], [8, 7, 4]], comp: [[0, 4], [6, 2], [8, 4], [14, 2]], compSound: sound('Accordion'),
  },
  {
    name: 'Dadra (6 beats)', category: 'Indian', tempo: 90, steps: 12, beatSteps: 2, kick: [], snare: [], hat: [],
    tabla: [[0, 'dha'], [2, 'dhin'], [4, 'na'], [6, 'dha'], [8, 'tin'], [10, 'na']],
    bass: [[0, 0, 4], [6, 7, 4]], comp: [[0, 6], [6, 6]], compSound: sound('Accordion'),
  },
];

const CHORD_TYPES: [string, number[]][] = [
  ['', [0, 4, 7]],
  ['m', [0, 3, 7]],
  ['7', [0, 4, 7, 10]],
  ['m7', [0, 3, 7, 10]],
  ['maj7', [0, 4, 7, 11]],
  ['dim', [0, 3, 6]],
  ['aug', [0, 4, 8]],
  ['sus4', [0, 5, 7]],
  // Common extras. The lowest held note is tried as the root first, so C E G A (lowest C) reads C6 and A C E G
  // (lowest A) reads Am7; C D G reads Csus2 and G C D reads Gsus4.
  ['sus2', [0, 2, 7]],
  ['6', [0, 4, 7, 9]],
  ['m6', [0, 3, 7, 9]],
  ['7sus4', [0, 5, 7, 10]],
  ['m7b5', [0, 3, 6, 10]],
  ['dim7', [0, 3, 6, 9]],
  ['add9', [0, 2, 4, 7]],
  ['9', [0, 2, 4, 7, 10]],
];

export type Chord = { root: number; type: string };

// Recognises the chord in the held left-hand notes; one key alone plays its major chord (single-finger mode).
export function detectChord(notes: number[]): Chord | null {
  if (!notes.length) return null;
  const lowest = Math.min(...notes);
  const classes = [...new Set(notes.map((note) => note % 12))];
  if (classes.length === 1) return { root: lowest % 12, type: '' };
  for (const exact of [true, false]) {
    for (const root of [lowest % 12, ...classes]) {
      const relative = classes.map((pc) => (pc - root + 12) % 12);
      for (const [type, intervals] of CHORD_TYPES) {
        const covers = relative.every((interval) => intervals.includes(interval));
        if (covers && (!exact || relative.length === intervals.length)) return { root, type };
      }
    }
  }
  return { root: lowest % 12, type: classes.some((pc) => (pc - lowest + 12) % 12 === 3) ? 'm' : '' };
}

const chordTypes = Object.fromEntries(CHORD_TYPES);
function voicing(chord: Chord) {
  return (chordTypes[chord.type] ?? [0, 4, 7]).map((interval) => {
    let note = 48 + chord.root + interval;
    while (note < 55) note += 12;
    while (note > 67) note -= 12;
    return note;
  });
}

// Every sample set was recorded at its own level, so each bank is scaled to the same loudness. Loudness is the
// loudest 400 ms of its middle sample (sliding in 100 ms steps over the first 2 s, both channels), like the momentary
// loudness of broadcast meters (EBU R128): a piano is judged by its strike, an organ by its steady tone. A 1.5 s
// average of the left channel (the first version) judged the stereo grand by its decay and left organs at a third.
const TARGET_LOUDNESS = 0.1;
function loudnessGain(buffer: AudioBuffer) {
  const rate = buffer.sampleRate;
  const channels = Array.from({ length: buffer.numberOfChannels }, (_, index) => buffer.getChannelData(index));
  const window = Math.floor(rate * 0.4);
  const limit = Math.min(channels[0].length, Math.floor(rate * 2));
  let loudest = 0;
  for (let from = 0; from + window <= limit; from += Math.floor(rate * 0.1)) {
    let sum = 0;
    for (const data of channels) for (let i = from; i < from + window; i++) sum += data[i] * data[i];
    loudest = Math.max(loudest, Math.sqrt(sum / (window * channels.length)));
  }
  return loudest > 0 ? Math.min(8, Math.max(0.2, TARGET_LOUDNESS / loudest)) : 1;
}

// Sheet music for a song: semiquaver positions from the score file (or from the beat length for the raga pieces),
// shifted so a pickup bar lines up: the offset that puts the most bass notes on downbeats wins.
function scoreFor(notes: Note[], meter: { beats: number; unit: number }, beatSeconds?: number, shift16?: number) {
  const bar = barLength(meter);
  const sixteenth = (beatSeconds ?? 0.5) / 4;
  const first = notes[0]?.time ?? 0;
  const timed = notes.map((note) => ({
    start: note.start16 ?? Math.round((note.time - first) / sixteenth),
    length: note.length16 ?? Math.max(1, Math.round(note.duration / sixteenth)),
    midi: note.midi,
  }));
  notes.forEach((note, index) => (note.start16 = timed[index].start));
  let offset = shift16 ?? 0;
  let best = shift16 === undefined ? -1 : Infinity; // a piece that states its pickup skips the search
  for (let shift = 0; shift < bar && best !== Infinity; shift++) {
    const hits = timed.filter((note) => note.midi < 60 && (note.start + shift) % bar === 0).length;
    if (hits > best) [best, offset] = [hits, shift];
  }
  const shifted = timed.map((note) => ({ ...note, start: note.start + offset }));
  return { notes: shifted, meter, offset, length16: shifted.reduce((end, note) => Math.max(end, note.start + note.length), 0) };
}

type Voice = { stop: (time: number) => void };
type Playing = { voice: Voice; sources: AudioBufferSourceNode[] };
type SongNote = Note & { glide?: number };
export type Hand = 'right' | 'left' | 'both';
export type Mood = 'idle' | 'happy' | 'astonished' | 'upset' | 'angry' | 'ashamed';
export type Grade = 'perfect' | 'great' | 'good' | 'practice' | 'poor';
export type LearnResult = { grade: Grade; stars: number; accuracy: number; misses: number; notes: number; seconds: number; steady: boolean; bar: number[] };

// The grade for a finished piece. The bar is set by how hard the attempt was: an easy piece at half speed with one
// hand expects nearly every note right; a classical piece, both hands or full speed allows a few more slips.
export function gradeOf(notes: number, misses: number, easy: boolean, hand: Hand, speed: number) {
  const accuracy = notes / Math.max(1, notes + misses);
  let relief = easy ? 0 : 0.05;
  if (hand === 'both') relief += 0.04;
  if (speed >= 1) relief += 0.03;
  else if (speed >= 0.75) relief += 0.015;
  const bar = [0.95 - relief, 0.85 - relief, 0.7 - relief];
  const grade: Grade = misses === 0 ? 'perfect' : accuracy >= bar[0] ? 'great' : accuracy >= bar[1] ? 'good' : accuracy >= bar[2] ? 'practice' : 'poor';
  const stars = { perfect: 3, great: 3, good: 2, practice: 1, poor: 0 }[grade];
  return { grade, stars, accuracy, bar };
}
// A note name for the coach, with a real sharp sign and the octave: C♯4.
// Written note values by length in semiquavers.
const NOTE_VALUES: Record<number, string> = { 4: 'crotchet', 6: 'dotted crotchet', 8: 'minim', 12: 'dotted minim', 16: 'semibreve' };
const spoken = (midi: number) => `${NOTE_NAMES[midi % 12].replace('#', '♯')}${Math.floor(midi / 12) - 1}`;

export class Arranger {
  ctx: AudioContext | null = null;
  soundIndex = 0;
  styleIndex = 0;
  tempo = styles[0].tempo;
  transpose = 0;
  octave = 0;
  volume = 0.8;
  reverb = true;
  metronome = false;
  // Split on: with a style running, keys below middle C set the chord and play the Lower sound (as a Pa300's
  // Lower part). Split off: the whole keyboard plays the Upper sound and chords come from three or more held notes.
  split = true;
  lowerSound = 'String Ensemble';
  meterIndex = 2;
  liveChord = '';
  modulation = 0;
  pedal = false;
  bend = 0;
  variation = 2;
  running = false;
  intro = false;
  measure = 0;
  beat = 0;
  loading = '';
  chord: Chord = { root: 0, type: '' };
  song: Song | null = null;
  songScore: { notes: ScoreNote[]; meter: TimeSignature; length16: number; offset: number } | null = null;
  songLength = 0;
  songElapsed = 0;
  onChange: () => void = () => {};
  onNote: (key: number, on: boolean) => void = () => {};
  // Every note and pedal change as played (sounding pitch), for the recorder's MIDI file.
  onPlayed: (event: { type: 'on' | 'off' | 'pedal'; note?: number; velocity?: number; down?: boolean }) => void = () => {};
  onBeat: () => void = () => {};

  private bus!: GainNode;
  private accompaniment!: GainNode;
  private drums!: GainNode;
  private master!: GainNode;
  private wet!: GainNode;
  private analyser: AnalyserNode | null = null;
  private noise!: AudioBuffer;
  private banks = new Map<string, Map<number, AudioBuffer>>();
  private bankLoads = new Map<string, Promise<void>>();
  private loudness = new Map<string, number>();
  private ready = new Set<string>();
  private loadPausedUntil = 0;
  private songItem: Sound | null = null;
  balance = 0.5;
  private held = new Map<number, Playing>();
  private down = new Set<number>();
  private left = new Set<number>();
  private live = new Set<AudioBufferSourceNode>();
  private timer: ReturnType<typeof setInterval> | null = null;
  private step = 0;
  private nextTime = 0;
  private fillNext = false;
  private inFill = false;
  private endNext = false;
  private crashNext = false;
  private songTimer: ReturnType<typeof setInterval> | null = null;
  private songNotes: SongNote[] = [];
  // Learn mode (like MuseScore's wait-for-input practice): the score waits on each chord until its notes are played.
  learn: {
    song: Song;
    hand: Hand;
    steps: { start16: number; notes: number[]; lengths: Map<number, number> }[];
    at: number;
    remaining: Set<number>;
    // A chord (two or more notes at once) counts only when every note is held down together: when its first note
    // went down, and whether this chord already cost a slip (a note let go before the others were down).
    chordAt: number;
    chordSlip: boolean;
    misses: number;
    streak: number;
    wrongRun: number;
    // Right (true) or wrong (false) for the last ten chords, for the 'almost perfect' reaction.
    recent: boolean[];
    startedAt: number;
    result: LearnResult | null;
    // Rhythm: practice speed (share of the piece's tempo), seconds per semiquaver at that speed, the time signature,
    // when the last chord was completed, and how long each gap took compared with the score (1 = in time).
    speed: number;
    per16: number;
    meterLabel: string;
    lastAt: number;
    ratios: number[];
    // Note lengths: when each accepted key went down and the length it should be held for (semiquavers, plus the
    // gap to the next chord); a tip shown is kept on screen for a moment before plain praise replaces it.
    held: Map<number, { at: number; length16: number; gap16: number }>;
    holdUntil: number;
    tipAt: number;
  } | null = null;
  // What the coach says and how it looks after each note in Learn mode.
  coach: { mood: Mood; text: string; tick: number } = { mood: 'idle', text: '', tick: 0 };
  private songAt = 0;
  private songStart = 0;
  private songVoices: Voice[] = [];
  private droneVoices: Voice[] = [];
  private sounding = new Set<number>();

  // During a song the chord display follows the harmony of the notes sounding now.
  private songChord() {
    if (this.sounding.size < 3) return;
    const chord = detectChord([...this.sounding]);
    const name = chord ? NOTE_NAMES[chord.root] + chord.type : '';
    if (name && name !== this.liveChord) {
      this.liveChord = name;
      this.onChange();
    }
  }
  private meterData = new Float32Array(512);
  private modDepth: GainNode | null = null;
  private metroTimer: ReturnType<typeof setInterval> | null = null;
  private metroNext = 0;
  private metroCount = 0;

  get sound() {
    return sounds[this.soundIndex];
  }

  get style() {
    return styles[this.styleIndex];
  }

  get chordName() {
    return NOTE_NAMES[this.chord.root] + this.chord.type;
  }

  get meter() {
    return meters[this.meterIndex];
  }

  // Chord shown on the screen: the left hand while a style runs, otherwise whatever is held.
  get displayChord() {
    return this.running ? this.chordName : this.liveChord;
  }

  get beatsPerBar() {
    return this.style.steps / this.style.beatSteps;
  }

  init() {
    if (this.ctx) {
      // Safari reports 'suspended' or 'interrupted' (a call, another app, the screen locking): resume either way.
      if (this.ctx.state !== 'running' && this.ctx.state !== 'closed') void this.ctx.resume().catch(() => undefined);
      return true;
    }
    if (typeof window === 'undefined') return false;
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return false;
    preferPlayback();
    const ctx = takePrimed() ?? new Context({ latencyHint: 'interactive' });
    this.ctx = ctx;
    // iOS interrupts the audio for a call, a share sheet or another app without always hiding the page; any state
    // other than running that we did not ask for means the next tap must bring the sound back.
    ctx.onstatechange = () => {
      if (this.ctx === ctx && !this.parked && ctx.state !== 'running') this.stale = true;
    };
    const limiter = ctx.createDynamicsCompressor();
    limiter.threshold.value = -10;
    limiter.ratio.value = 4;
    this.master = ctx.createGain();
    this.master.gain.value = this.volume;
    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 512;
    this.master.connect(limiter).connect(this.analyser).connect(ctx.destination);

    const reverb = ctx.createConvolver();
    reverb.buffer = this.impulse(2.6);
    this.wet = ctx.createGain();
    this.wet.gain.value = this.reverb ? 0.22 : 0;
    reverb.connect(this.wet).connect(this.master);

    this.bus = ctx.createGain();
    this.bus.connect(this.master);
    this.bus.connect(reverb);
    this.accompaniment = ctx.createGain();
    this.accompaniment.gain.value = 0.55;
    this.accompaniment.connect(this.bus);
    this.drums = ctx.createGain();
    this.drums.gain.value = 0.6;
    this.drums.connect(this.master);

    // Modulation (joystick up): one shared vibrato, wired into every note's detune.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 5.6;
    this.modDepth = ctx.createGain();
    this.modDepth.gain.value = 0;
    lfo.connect(this.modDepth);
    lfo.start();

    this.noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = this.noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return true;
  }

  // Unlock audio from a completed tap or a click (iOS will not start sound from a finger going down).
  unlockAudio() {
    if (!this.init() || !this.ctx) return;
    // A context that says "running" but whose clock has not moved since the last tap is iOS's silent context.
    const wall = performance.now();
    const clock = this.ctx.currentTime;
    if (this.ctx.state === 'running' && this.lastCheck && wall - this.lastCheck.wall > 400 && clock === this.lastCheck.clock) this.stale = true;
    this.lastCheck = { wall, clock };
    if (this.parked || this.stale) {
      this.parked = false;
      this.stale = false;
      this.revive();
      this.lastCheck = null;
      return;
    }
    if (this.ctx.state !== 'running') unlock(this.ctx);
  }

  // Something took the audio away while the page stayed visible (a share sheet, Siri, a call banner).
  markStale() {
    if (this.ctx && !this.parked) this.stale = true;
  }
  private stale = false;
  private lastCheck: { wall: number; clock: number } | null = null;

  // Leaving the page (another app, the lock screen): stop what is playing and suspend the audio on purpose, so its
  // state is known when the page comes back. iOS can otherwise hand back an interrupted context that says
  // "running" and plays nothing.
  private parked = false;
  park() {
    if (!this.ctx || this.parked) return;
    this.parked = true;
    this.releaseAll();
    if (this.running) this.stopStyle();
    if (this.song && !this.learn) this.stopSong();
    this.stopMetro();
    void this.ctx.suspend().catch(() => undefined);
  }

  // Coming back: on a touch screen, inside the first tap, a fresh audio context replaces the old one (the only
  // reliable cure for iOS's silent "running" context); the loaded samples are reused, since an AudioBuffer works in
  // any context. On a computer the same context simply resumes.
  private revive() {
    const old = this.ctx;
    if (!old) return;
    const touch = typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches;
    if (touch) {
      // A new context has a new clock, so anything scheduled on the old one stops first.
      this.releaseAll();
      if (this.running) this.stopStyle();
      if (this.song && !this.learn) this.stopSong();
      this.stopMetro();
      this.ctx = null;
      this.init();
      if (this.ctx) unlock(this.ctx);
      void old.close().catch(() => undefined);
    } else {
      unlock(old);
    }
    if (this.metronome && !this.running) this.startMetro();
    this.onChange();
  }

  // The final output (after the limiter), for recording exactly what the speakers play.
  tap(): AudioNode | null {
    return this.init() ? this.analyser : null;
  }

  dispose() {
    this.stopClock();
    this.stopMetro();
    this.stopSong();
    void this.ctx?.close();
    this.ctx = null;
    this.banks.clear();
    this.bankLoads.clear();
  }

  level() {
    if (!this.analyser) return 0;
    this.analyser.getFloatTimeDomainData(this.meterData);
    let sum = 0;
    for (const value of this.meterData) sum += value * value;
    return Math.sqrt(sum / this.meterData.length);
  }

  // Samples: fetched nearest-to-middle-C first, six at a time, so the keys in use sound real within a moment.

  load(bankId: string) {
    if (!this.init() || !this.ctx) return Promise.resolve();
    const existing = this.bankLoads.get(bankId);
    if (existing) return existing;
    const ctx = this.ctx;
    const bank = BANKS[bankId];
    const buffers = new Map<number, AudioBuffer>();
    this.banks.set(bankId, buffers);
    // Already downloaded first, then a spread across the keyboard, then outwards from middle C.
    const rank = ([file, midi]: (typeof bank.files)[number]) =>
      (fetched.has(`${bank.path}${file}.mp3`) ? 0 : 2000) + (SPREAD.includes(midi) ? 0 : 1000) + Math.abs(midi - 62);
    const queue = [...bank.files].sort((a, b) => rank(a) - rank(b));
    const total = queue.length;
    let done = 0;
    const worker = async () => {
      for (let next = queue.shift(); next; next = queue.shift()) {
        while (performance.now() < this.loadPausedUntil) await new Promise((resolve) => setTimeout(resolve, 100));
        const [file, midi] = next;
        try {
          const url = `${bank.path}${file}.mp3`;
          const bytes = fetched.get(url) ?? download(url);
          fetched.delete(url); // decoding takes the bytes, so they are used once
          used.add(url);
          const buffer = await ctx.decodeAudioData(await bytes);
          buffers.set(midi, buffer);
          if (!this.loudness.has(bankId)) this.loudness.set(bankId, loudnessGain(buffer));
        } catch {
          // a missing sample falls back to its neighbours
        }
        done++;
        if (done % 5 === 0 || done === total) {
          this.loading = done === total ? '' : `Loading sounds ${Math.round((done / total) * 100)}%`;
          this.onChange();
        }
      }
    };
    this.loading = 'Loading sounds 0%';
    const promise = Promise.all(Array.from({ length: 4 }, worker)).then(() => {
      this.ready.add(bankId);
    });
    this.bankLoads.set(bankId, promise);
    this.onChange();
    return promise;
  }

  // Background sample decoding runs on several threads at once; pause it while an animation (the curtain) plays.
  pauseLoading(ms: number) {
    this.loadPausedUntil = performance.now() + ms;
  }

  // Resolves when the spread of recordings has decoded, so any key sounds like itself, or the bank is done.
  loadSpread(bankId: string) {
    const all = this.load(bankId);
    return new Promise<void>((resolve) => {
      const check = () => {
        if (this.ready.has(bankId) || SPREAD.every((midi) => this.banks.get(bankId)?.has(midi)) || !this.ctx) resolve();
        else setTimeout(check, 40);
      };
      check();
      void all.then(() => resolve());
    });
  }

  // True once a recording close to this pitch is decoded (they are three semitones apart), so it plays as itself.
  canSample(bankId: string, pitch: number) {
    return [...(this.banks.get(bankId)?.keys() ?? [])].some((midi) => Math.abs(midi - pitch) <= 2);
  }

  // Resolves when it can, or after `limit` ms, so a press on a slow line still sounds.
  whenSampled(bankId: string, pitch: number, limit = 1500) {
    void this.load(bankId);
    const until = performance.now() + limit;
    return new Promise<void>((resolve) => {
      const check = () => {
        if (this.canSample(bankId, pitch) || this.ready.has(bankId) || !this.ctx || performance.now() > until) resolve();
        else setTimeout(check, 10);
      };
      check();
    });
  }

  private sampled(pitch: number, item: Sound, time: number, output: AudioNode, velocity: number, glide = 0): Playing | null {
    const buffers = this.banks.get(item.bank);
    if (!buffers?.size || !this.ctx) return null;
    const ctx = this.ctx;
    const bank = BANKS[item.bank];
    let nearest = -1;
    for (const midi of buffers.keys()) if (nearest < 0 || Math.abs(midi - pitch) < Math.abs(nearest - pitch)) nearest = midi;
    if (Math.abs(nearest - pitch) > 7) return null;
    const buffer = buffers.get(nearest)!;

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = 2 ** ((pitch - nearest) / 12);
    if (glide) {
      source.detune.setValueAtTime(glide * 100 + this.bend * 100, time);
      source.detune.linearRampToValueAtTime(this.bend * 100, time + 0.14);
    } else source.detune.value = this.bend * 100;
    if (bank.loop && buffer.duration > 2.5) {
      source.loop = true;
      source.loopStart = 1.0;
      source.loopEnd = 2.3;
    }

    // Soft notes are darker as well as quieter, as on an acoustic piano.
    const tone = ctx.createBiquadFilter();
    tone.type = 'lowpass';
    tone.frequency.value = item.kind === 'piano' ? 1400 + velocity * velocity * 17000 : 18000;
    const shelf = ctx.createBiquadFilter();
    shelf.type = 'highshelf';
    shelf.frequency.value = 3000;
    shelf.gain.value = item.bright ? 7 : 0;
    const amp = ctx.createGain();
    const level = (this.loudness.get(item.bank) ?? 1) * (0.18 + 0.82 * velocity * velocity) * 0.6;
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(level, time + 0.004);
    // Samples are trimmed (the piano to 8.5 s): a held note fades out before the recording ends, never clicks.
    if (!source.loop) amp.gain.setTargetAtTime(0, time + Math.max(0.5, buffer.duration / source.playbackRate.value - 0.9), 0.2);
    source.connect(tone).connect(shelf).connect(amp).connect(output);
    this.modDepth?.connect(source.detune);
    source.start(time);
    this.live.add(source);
    source.onended = () => this.live.delete(source);

    const release = bank.release;
    return {
      sources: [source],
      voice: {
        stop: (at: number) => {
          const gain = amp.gain;
          if (typeof gain.cancelAndHoldAtTime === 'function') gain.cancelAndHoldAtTime(at);
          else gain.cancelScheduledValues(at);
          gain.setTargetAtTime(0, at, release / 4);
          try {
            source.stop(at + release * 2 + 0.05);
          } catch {
            // already stopped
          }
        },
      },
    };
  }

  private play(pitch: number, item: Sound, time: number, output: AudioNode, velocity = 0.8, glide = 0): Playing {
    pitch = Math.min(108, Math.max(21, pitch));
    const sampled = this.sampled(pitch, item, time, output, velocity, glide);
    if (sampled) return sampled;
    void this.load(item.bank);
    return { voice: this.synth(pitch, item.kind, time, output, velocity), sources: [] };
  }

  // Keys and controllers

  noteOn(key: number, velocity = 0.8) {
    if (!this.init() || !this.ctx) return;
    const time = this.ctx.currentTime;
    const pitch = key + this.transpose + this.octave * 12;
    if (this.running && this.split && key < SPLIT) {
      this.left.add(key);
      this.chord = detectChord([...this.left]) ?? this.chord;
      this.held.get(key)?.voice.stop(time);
      this.held.set(key, this.play(pitch, soundNamed(this.lowerSound), time, this.bus, velocity * 0.75));
      this.onNote(key, true);
      this.onPlayed({ type: 'on', note: pitch, velocity });
      this.onChange();
      return;
    }
    this.held.get(key)?.voice.stop(time);
    this.down.add(key);
    this.held.set(key, this.play(pitch, this.sound, time, this.bus, velocity));
    this.onNote(key, true);
    this.onPlayed({ type: 'on', note: pitch, velocity });
    this.learnHit(pitch);
    if (this.running && !this.split && this.down.size >= 3) {
      this.chord = detectChord([...this.down]) ?? this.chord;
      this.onChange();
    }
    if (this.down.size >= 2) {
      const chord = detectChord([...this.down].map((held) => held + this.transpose));
      const name = chord ? NOTE_NAMES[chord.root] + chord.type : '';
      if (name !== this.liveChord) {
        this.liveChord = name;
        this.onChange();
      }
    }
  }

  noteOff(key: number) {
    this.onNote(key, false);
    this.onPlayed({ type: 'off', note: key + this.transpose + this.octave * 12 });
    this.learnRelease(key + this.transpose + this.octave * 12);
    this.left.delete(key);
    this.down.delete(key);
    if (this.pedal) return;
    const playing = this.held.get(key);
    if (playing && this.ctx) playing.voice.stop(this.ctx.currentTime);
    this.held.delete(key);
  }

  setPedal(down: boolean) {
    if (this.pedal === down) return;
    this.pedal = down;
    this.onPlayed({ type: 'pedal', down });
    if (!down && this.ctx) {
      for (const [key, playing] of this.held) {
        if (this.down.has(key)) continue;
        playing.voice.stop(this.ctx.currentTime);
        this.held.delete(key);
      }
    }
    this.onChange();
  }

  setModulation(amount: number) {
    this.modulation = amount;
    if (this.ctx && this.modDepth) this.modDepth.gain.setTargetAtTime(amount * 40, this.ctx.currentTime, 0.05);
  }

  setBend(semitones: number) {
    this.bend = semitones;
    if (this.ctx) for (const source of this.live) source.detune.setTargetAtTime(semitones * 100, this.ctx.currentTime, 0.01);
  }

  releaseAll() {
    this.setPedal(false);
    for (const key of [...this.held.keys(), ...this.left]) this.noteOff(key);
  }

  chime() {
    if (!this.init() || !this.ctx) return;
    void this.load(this.sound.bank).then(() => {
      if (!this.ctx) return;
      const start = this.ctx.currentTime + 0.05;
      [48, 55, 60, 64, 67, 72, 76, 79, 84].forEach((note, index) => {
        const time = start + index * 0.075;
        this.play(note, sounds[0], time, this.bus, 0.55 + index * 0.03).voice.stop(time + 2.4);
      });
    });
  }

  // Panel

  selectCategory(category: string) {
    const options = sounds.map((item, index) => [item, index] as const).filter(([item]) => item.category === category);
    const position = options.findIndex(([, index]) => index === this.soundIndex);
    this.soundIndex = options[(position + 1) % options.length][1];
    void this.load(this.sound.bank);
    this.onChange();
  }

  selectSound(index: number) {
    this.soundIndex = index;
    void this.load(this.sound.bank);
    this.onChange();
  }

  selectStyleCategory(category: string) {
    const options = styles.map((item, index) => [item, index] as const).filter(([item]) => item.category === category);
    const position = options.findIndex(([, index]) => index === this.styleIndex);
    this.selectStyle(options[(position + 1) % options.length][1]);
  }

  selectStyle(index: number) {
    const restart = this.running && styles[index].steps !== this.style.steps;
    this.styleIndex = index;
    if (!this.running) this.tempo = styles[index].tempo;
    void this.load(styles[index].compSound.bank);
    if (restart) this.startStyle();
    this.onChange();
  }

  setVariation(variation: number) {
    this.variation = variation;
    this.onChange();
  }

  changeTempo(delta: number) {
    this.tempo = Math.min(240, Math.max(40, Math.round(this.tempo + delta)));
    this.onChange();
  }

  changeTranspose(delta: number) {
    this.releaseAll();
    this.transpose = Math.min(12, Math.max(-12, this.transpose + delta));
    this.onChange();
  }

  changeOctave(delta: number) {
    this.releaseAll();
    this.octave = Math.min(2, Math.max(-2, this.octave + delta));
    this.onChange();
  }

  setVolume(value: number) {
    this.volume = value;
    if (this.ctx) this.master.gain.setTargetAtTime(value, this.ctx.currentTime, 0.03);
    this.onChange();
  }

  toggleSplit() {
    this.releaseAll();
    this.split = !this.split;
    this.onChange();
  }

  setBalance(value: number) {
    this.balance = value;
    if (this.ctx) {
      this.accompaniment.gain.setTargetAtTime(1.1 * value, this.ctx.currentTime, 0.03);
      this.drums.gain.setTargetAtTime(1.2 * value, this.ctx.currentTime, 0.03);
    }
    this.onChange();
  }

  toggleReverb() {
    this.reverb = !this.reverb;
    if (this.ctx) this.wet.gain.setTargetAtTime(this.reverb ? 0.22 : 0, this.ctx.currentTime, 0.05);
    this.onChange();
  }

  toggleMetronome() {
    this.metronome = !this.metronome;
    if (this.metronome && !this.running) this.startMetro();
    if (!this.metronome) this.stopMetro();
    this.onChange();
  }

  setMeter(index: number) {
    this.meterIndex = index;
    if (this.metronome && !this.running) this.startMetro();
    this.onChange();
  }

  // Metronome on its own (no style running), in any time signature. Compound and odd metres accent each group:
  // 6/8 as 3+3, 7/8 as 2+2+3, 5/4 as 3+2. With /8 metres the click is on every quaver.
  private startMetro() {
    if (!this.init() || !this.ctx) return;
    this.stopMetro();
    this.metroCount = 0;
    this.measure = 0;
    this.metroNext = this.ctx.currentTime + 0.1;
    this.metroTimer = setInterval(() => this.metroTick(), 25);
  }

  private stopMetro() {
    if (this.metroTimer) clearInterval(this.metroTimer);
    this.metroTimer = null;
    if (!this.running) this.measure = this.beat = 0;
  }

  private metroTick() {
    if (!this.ctx) return;
    const meter = this.meter;
    const interval = (60 / this.tempo) * (meter.unit === 8 ? 0.5 : 1);
    const groupStarts = meter.groups.reduce<number[]>((starts, size) => [...starts, (starts.at(-1) ?? 0) + size], [0]);
    while (this.metroNext < this.ctx.currentTime + 0.12) {
      const beat = this.metroCount % meter.beats;
      if (beat === 0) this.measure++;
      this.click(this.metroNext, beat === 0 ? 'bar' : groupStarts.includes(beat) ? 'group' : 'beat');
      this.later(this.metroNext, () => {
        this.beat = beat + 1;
        this.onBeat();
      });
      this.metroNext += interval;
      this.metroCount++;
    }
  }

  toggleStyle() {
    if (this.running) this.stopStyle();
    else this.startStyle();
  }

  startStyle(withIntro = false) {
    if (!this.init()) return;
    void this.load(soundNamed(this.lowerSound).bank);
    this.stopSong();
    this.stopMetro();
    void this.load(BASS.bank);
    void this.load(this.style.compSound.bank);
    this.running = true;
    this.intro = withIntro;
    this.fillNext = this.inFill = this.endNext = this.crashNext = false;
    this.startClock(true);
    this.onChange();
  }

  stopStyle() {
    this.running = false;
    this.intro = false;
    this.left.clear();
    this.stopClock();
    this.measure = this.beat = 0;
    if (this.metronome) this.startMetro();
    this.onChange();
  }

  fill() {
    if (this.running) this.fillNext = true;
  }

  ending() {
    if (this.running) this.endNext = true;
  }

  // Song player: notes are booked on the audio clock a little ahead of time, like the style clock.

  async playSong(song: Song) {
    if (!this.init() || !this.ctx) return;
    this.learn = null;
    if (this.running) this.stopStyle();
    this.stopSong();
    this.song = song;
    this.songElapsed = 0;
    this.songLength = 0;
    this.onChange();
    const item = soundNamed(song.sound);
    this.soundIndex = sounds.indexOf(item);
    this.songItem = item;
    const [score] = await Promise.all([
      song.file
        ? fetch(song.file).then((response) => response.arrayBuffer()).then(parseScore)
        : Promise.resolve({ notes: song.notes?.() ?? [], meter: song.meter ?? { beats: 4, unit: 4 } }),
      this.load(item.bank),
      song.drone !== undefined ? this.load('sitar') : Promise.resolve(),
    ]);
    if (this.song !== song || !this.ctx) return;
    const notes = score.notes;
    this.songScore = scoreFor(notes, score.meter, song.beat, song.shift16);
    this.songNotes = notes;
    this.songLength = notes.reduce((end, note) => Math.max(end, note.time + note.duration), 0);
    this.songAt = 0;
    this.songStart = this.ctx.currentTime + 0.25;
    if (song.drone !== undefined) this.drone(song.drone, this.songStart, this.songLength + 1.5);
    this.songTimer = setInterval(() => this.songTick(), 30);
    this.onChange();
  }

  // Learn: load a song's score without playing it, then wait for each chord (one hand or both) in turn.
  async startLearn(song: Song, hand: Hand, speed = 0.5) {
    if (!this.init()) return;
    if (this.running) this.stopStyle();
    this.stopSong();
    this.learn = null;
    this.song = song;
    this.onChange();
    const score = song.file
      ? await fetch(song.file).then((response) => response.arrayBuffer()).then(parseScore)
      : { notes: song.notes?.() ?? [], meter: song.meter ?? { beats: 4, unit: 4 } };
    if (this.song !== song) return;
    this.songScore = scoreFor(score.notes, score.meter, song.beat, song.shift16);
    // Steps: the chords in order, each with its written note lengths (semiquavers) from the score.
    const chosen = this.songScore.notes.filter((note) => hand === 'both' || (hand === 'right' ? note.midi >= 60 : note.midi < 60));
    const byStart = new Map<number, Map<number, number>>();
    for (const note of chosen) byStart.set(note.start, (byStart.get(note.start) ?? new Map()).set(note.midi, note.length));
    const steps = [...byStart.entries()].sort((a, b) => a[0] - b[0]).map(([start16, lengths]) => ({ start16, notes: [...lengths.keys()], lengths }));
    // The piece's own pace, from the score: seconds per semiquaver between its first and last notes.
    const timed = score.notes.filter((note) => note.start16 !== undefined);
    const first = timed[0];
    const last = timed[timed.length - 1];
    const songPer16 = first && last && last.start16! > first.start16! ? (last.time - first.time) / (last.start16! - first.start16!) : 0.125;
    const meter = score.meter;
    const meterLabel = `${meter.beats}/${meter.unit}`;
    const pieceTempo = Math.round(60 / (songPer16 * 4));
    // Practice at the chosen speed: the tempo and time signature follow, so Metro clicks along with the piece.
    // Up to 600 so the Metro click keeps pace with fast pieces and the bonus speeds (the Minute Waltz's file tempo is
    // 280 at 100%); the hand tempo controls still stop at 240.
    this.tempo = Math.min(600, Math.max(20, Math.round(pieceTempo * speed)));
    const meterIndex = meters.findIndex((item) => item.label === meterLabel);
    if (meterIndex >= 0) this.setMeter(meterIndex);
    this.learn = { song, hand, steps, at: 0, remaining: new Set(steps[0]?.notes), chordAt: 0, chordSlip: false, misses: 0, streak: 0, wrongRun: 0, recent: [], startedAt: 0, result: null, speed, per16: songPer16 / speed, meterLabel, lastAt: 0, ratios: [], held: new Map(), holdUntil: 0, tipAt: -10 };
    const count = meter.unit === 8 ? `${meter.beats} quavers` : `${meter.beats} crotchet beats`;
    this.say('idle', `${meterLabel}: count ${count} a bar. ${Math.round(speed * 100)}% speed (♩ = ${this.tempo}); Metro gives a click. First: ${(steps[0]?.notes ?? []).map(spoken).join(' + ')}.`);
    this.onChange();
  }

  stopLearn() {
    this.learn = null;
    this.song = null;
    this.songScore = null;
    this.onChange();
  }

  // The notes still to play in the current chord (sounding pitches).
  get learnTargets() {
    return this.learn?.remaining ?? new Set<number>();
  }

  private say(mood: Mood, text: string) {
    this.coach = { mood, text, tick: this.coach.tick + 1 };
  }

  // A teaching tip stays up for 3 seconds (and at most one every 3 chords), so it can be read.
  private tip(mood: Mood, text: string) {
    if (!this.learn) return;
    this.learn.holdUntil = performance.now() + 3000;
    this.learn.tipAt = this.learn.at;
    this.say(mood, text);
  }

  // The coming chords are semiquavers or faster at this speed, for at least three in a row (once per 16 chords).
  private fastRunAhead() {
    const learn = this.learn;
    if (!learn || learn.at - learn.tipAt < 16) return false;
    const steps = learn.steps.slice(learn.at, learn.at + 4);
    return steps.length === 4 && steps.slice(1).every((step, index) => step.start16 - steps[index].start16 <= 1) && learn.per16 < 0.2;
  }

  // Note lengths, judged when a key comes up: a long note let go too soon, a short (staccato) note held on, or a
  // legato line broken by lifting before the next note.
  private learnRelease(pitch: number) {
    const learn = this.learn;
    const hold = learn?.held.get(pitch);
    if (!learn || !hold) return;
    // A note of an unfinished chord let go before the rest went down: it was not played together, so it goes back
    // to green and must be played again with the others (one slip per chord).
    const chord = learn.steps[learn.at]?.notes ?? [];
    if (chord.length > 1 && chord.includes(pitch) && learn.remaining.size > 0 && !learn.remaining.has(pitch)) {
      learn.held.delete(pitch);
      learn.remaining.add(pitch);
      if (!learn.chordSlip) {
        learn.chordSlip = true;
        learn.misses++;
        learn.streak = 0;
        learn.recent = [...learn.recent, false].slice(-10);
      }
      if (![...learn.held.keys()].some((note) => chord.includes(note))) learn.chordAt = 0;
      this.say('upset', `Together! ${chord.map(spoken).join(' + ')} is one chord: keep ${spoken(pitch)} down while you add ${[...learn.remaining].filter((note) => note !== pitch).map(spoken).join(' + ') || 'the others'}.`);
      this.onChange();
      return;
    }
    learn.held.delete(pitch);
    if (learn.at - learn.tipAt < 3 || learn.at >= learn.steps.length) return;
    const held = (performance.now() - hold.at) / 1000;
    const written = hold.length16 * learn.per16;
    const gap = hold.gap16 * learn.per16;
    const waitingForNext = learn.remaining.size === (learn.steps[learn.at]?.notes.length ?? 0);
    if (hold.length16 >= 4 && held < written * 0.45) {
      this.tip('idle', `${spoken(pitch)} is a ${NOTE_VALUES[hold.length16] ?? `${hold.length16 / 4}-beat note`}: hold it for ${this.countOf(hold.length16)}.`);
    } else if (hold.gap16 >= 2 && hold.length16 <= hold.gap16 * 0.5 && held > Math.max(gap * 0.9, written * 2.5)) {
      this.tip('idle', `${spoken(pitch)} is short and detached (staccato): lift the key quickly.`);
    } else if (hold.gap16 >= 2 && hold.length16 >= hold.gap16 * 0.9 && held < written * 0.5 && waitingForNext) {
      this.tip('idle', `Legato here: keep ${spoken(pitch)} down until you play the next note, so the line sings.`);
    }
    this.onChange();
  }

  private countOf(length16: number) {
    const eighths = this.learn?.meterLabel.endsWith('/8');
    const count = eighths ? length16 / 2 : length16 / 4;
    return `${count} ${eighths ? 'quaver' : 'beat'}${count === 1 ? '' : 's'}`;
  }

  private learnHit(pitch: number) {
    const learn = this.learn;
    if (!learn || learn.at >= learn.steps.length) return;
    if (!learn.remaining.delete(pitch)) {
      // A wrong note: find the note that was meant (the closest one still to play) and say what went wrong.
      learn.misses++;
      learn.streak = 0;
      learn.wrongRun++;
      learn.recent = [...learn.recent, false].slice(-10);
      const wanted = [...learn.remaining].sort((a, b) => Math.abs(a - pitch) - Math.abs(b - pitch))[0];
      if (wanted !== undefined) {
        const gap = pitch - wanted;
        const steps = Math.abs(gap);
        let tip: string;
        if (steps % 12 === 0) tip = `Right note, wrong octave: ${spoken(wanted)} is ${steps / 12 === 1 ? 'one octave' : `${steps / 12} octaves`} ${gap > 0 ? 'lower' : 'higher'}.`;
        else if (steps <= 2) tip = `You played ${spoken(pitch)}, ${steps === 1 ? 'one semitone' : 'a whole tone'} too ${gap > 0 ? 'high' : 'low'}. The note is ${spoken(wanted)}${isBlack(pitch) !== isBlack(wanted) ? `, a ${isBlack(wanted) ? 'black' : 'white'} key` : ''}.`;
        else tip = `You played ${spoken(pitch)}. The note is ${spoken(wanted)}, ${steps} keys to the ${gap > 0 ? 'left' : 'right'}.`;
        if (learn.wrongRun >= 3) tip = `Three wrong in a row! Slow down and read the green note. ${tip}`;
        // A near miss (the key next door) gets encouragement, not a frown; repeated misses still get firmer.
        if (steps === 1 && learn.wrongRun < 3) this.say('idle', `So close! ${tip}`);
        else this.say(learn.wrongRun >= 3 ? 'angry' : 'upset', tip);
      }
      this.onChange();
      return;
    }
    learn.wrongRun = 0;
    const step = learn.steps[learn.at];
    const nextStart = learn.steps[learn.at + 1]?.start16;
    const length16 = step.lengths.get(pitch) ?? 2;
    learn.held.set(pitch, { at: performance.now(), length16, gap16: nextStart === undefined ? length16 : nextStart - step.start16 });
    if (step.notes.length > 1 && !learn.chordAt) learn.chordAt = performance.now();
    if (learn.remaining.size) {
      // Half a chord is not a right answer yet: no praise until every note is down together.
      this.say('idle', `Keep ${spoken(pitch)} down and add ${[...learn.remaining].map(spoken).join(' + ')}: the notes of a chord sound together.`);
      this.onChange();
      return;
    } else {
      // Struck one after another (but all held): it counts, with a word about striking them at once.
      const spread = step.notes.length > 1 && learn.chordAt ? performance.now() - learn.chordAt : 0;
      if (spread > Math.max(450, learn.per16 * 2000)) this.tip('idle', `All of ${step.notes.map(spoken).join(' + ')} down: next time strike them at the same moment.`);
      // Rhythm: how long this chord took after the last one, against what the score asks at the practice speed.
      const now = performance.now();
      if (learn.lastAt && learn.at > 0) {
        const expected = (learn.steps[learn.at].start16 - learn.steps[learn.at - 1].start16) * learn.per16;
        if (expected >= 0.06) learn.ratios.push((now - learn.lastAt) / 1000 / expected);
        if (learn.ratios.length > 8) learn.ratios.shift();
      }
      learn.lastAt = now;
      if (!learn.startedAt) learn.startedAt = now;
      learn.at++;
      learn.streak++;
      learn.recent = [...learn.recent, true].slice(-10);
      const lastTen = learn.recent.length === 10 ? learn.recent.filter(Boolean).length : 0;
      learn.remaining = new Set(learn.steps[learn.at]?.notes);
      learn.chordAt = 0;
      learn.chordSlip = false;
      const next = ` Next: ${[...learn.remaining].map(spoken).join(' + ')}.`;
      const pace = this.pace();
      if (learn.at >= learn.steps.length) {
        const steady = pace === 'steady';
        const { grade, stars, accuracy, bar } = gradeOf(learn.steps.length, learn.misses, Boolean(learn.song.easy), learn.hand, learn.speed);
        learn.result = { grade, stars, accuracy, misses: learn.misses, notes: learn.steps.length, seconds: (performance.now() - learn.startedAt) / 1000, steady, bar };
        const slips = `${learn.misses} wrong ${learn.misses === 1 ? 'note' : 'notes'}`;
        const said: Record<Grade, [Mood, string]> = {
          perfect: ['astonished', learn.speed > 1 ? `BONUS CLEARED! ${learn.song.title} at ${Math.round(learn.speed * 100)}% with not one wrong note.` : learn.speed >= 1 ? `MASTERED! ${learn.song.title} at full speed with not one wrong note.` : `PERFECT! Not a single wrong note in ${learn.song.title}. Three gold stars!`],
          great: ['happy', `Excellent! Only ${slips}. Three stars, you earned a treat!`],
          good: ['happy', `Well played, ${slips}. Two stars. Smooth out the slips and go for three.`],
          practice: ['upset', `${slips}. One star. Practise the tricky bars slowly, then play it through again.`],
          poor: ['ashamed', `${slips}… I can't watch. No treat this time: play it again, slower.`],
        };
        this.say(...said[grade]);
      } else if (learn.at % 8 === 0 && pace === 'rushing') {
        this.tip('upset', `You're rushing. In ${learn.meterLabel}, count ${this.countWords()} and give each note its full value.${next}`);
      } else if (learn.at % 8 === 0 && pace === 'dragging') {
        this.tip('idle', learn.speed <= 0.5 ? `Take your time while you learn the notes; then try to keep an even pulse (Metro helps).${next}` : `A little slow for ${Math.round(learn.speed * 100)}% speed. Keep the pulse even, or drop to a slower speed.${next}`);
      } else if (learn.at % 8 === 0 && pace === 'steady') {
        this.tip(learn.speed >= 1 ? 'astonished' : 'happy', `Steady rhythm in ${learn.meterLabel}${learn.speed >= 1 ? ' at full speed!' : '!'}${next}`);
      } else if (learn.streak % 10 === 0) this.say('astonished', `${learn.streak} right in a row! Keep going.${next}`);
      else if (learn.streak === 5) this.say('happy', `5 in a row, nice and steady!${next}`);
      else if (lastTen >= 8 && lastTen < 10 && learn.at % 10 === 0) this.say('happy', `${lastTen} of the last 10 right, almost perfect!${next}`);
      else if (this.fastRunAhead()) this.tip('idle', `Fast notes ahead: keep them light and even, fingers close to the keys.${next}`);
      else if (performance.now() >= learn.holdUntil) this.say('happy', ['Nice!', 'Yes!', 'Good!', 'Lovely.', 'That’s it!'][learn.at % 5] + next);
    }
    this.onChange();
  }

  // The player's pace over the last few chords: the middle (median) of their timing ratios, so one pause to read a
  // note does not count as slow playing.
  private pace(): 'steady' | 'rushing' | 'dragging' | 'unknown' {
    const ratios = [...(this.learn?.ratios ?? [])].sort((a, b) => a - b);
    if (ratios.length < 5) return 'unknown';
    const middle = ratios[Math.floor(ratios.length / 2)];
    if (middle < 0.7) return 'rushing';
    if (middle > (this.learn && this.learn.speed <= 0.5 ? 2.2 : 1.5)) return 'dragging';
    return middle >= 0.8 && middle <= 1.3 ? 'steady' : 'unknown';
  }

  private countWords() {
    const beats = Number(this.learn?.meterLabel.split('/')[0] ?? 4);
    return Array.from({ length: beats }, (_, index) => index + 1).join('-');
  }

  // Where the song is now, in semiquavers, for the sheet-music cursor.
  songPosition16() {
    if (this.learn) return this.learn.steps[Math.min(this.learn.at, this.learn.steps.length - 1)]?.start16 ?? 0;
    if (!this.ctx || !this.songScore || !this.songLength) return 0;
    const elapsed = Math.max(0, this.ctx.currentTime - this.songStart);
    const notes = this.songNotes;
    let index = 0;
    while (index + 1 < notes.length && notes[index + 1].time <= elapsed) index++;
    const note = notes[index];
    const perSixteenth = this.songLength / Math.max(1, this.songScore.length16);
    return (note?.start16 ?? 0) + this.songScore.offset + Math.max(0, elapsed - (note?.time ?? 0)) / perSixteenth;
  }

  stopSong() {
    this.learn = null;
    this.songScore = null;
    this.sounding.clear();
    if (this.songTimer) clearInterval(this.songTimer);
    this.songTimer = null;
    if (this.ctx) for (const voice of [...this.songVoices, ...this.droneVoices]) voice.stop(this.ctx.currentTime);
    this.songVoices = [];
    this.droneVoices = [];
    if (this.song) {
      this.song = null;
      this.onChange();
    }
  }

  // The song plays in the selected sound. Choosing another sound mid-song switches from the next note once that
  // sound has loaded (until then the previous one carries on), and notes already ringing finish in their own sound.
  private songTick() {
    if (!this.ctx) return;
    const chosen = this.sound;
    if (chosen !== this.songItem) {
      if (this.ready.has(chosen.bank)) this.songItem = chosen;
      else void this.load(chosen.bank);
    }
    const item = this.songItem ?? chosen;
    const horizon = this.ctx.currentTime + 0.2;
    while (this.songAt < this.songNotes.length && this.songStart + this.songNotes[this.songAt].time < horizon) {
      const note = this.songNotes[this.songAt++];
      const time = this.songStart + note.time;
      const end = time + note.duration + 0.06;
      const playing = this.play(note.midi + this.transpose, item, time, this.bus, 0.35 + note.velocity * 0.6, note.glide ?? 0);
      playing.voice.stop(end);
      this.songVoices.push(playing.voice);
      if (this.songVoices.length > 96) this.songVoices.shift();
      this.later(time, () => {
        this.onNote(note.midi, true);
        this.sounding.add(note.midi);
        this.songChord();
      });
      this.later(Math.min(end, time + 0.6), () => {
        this.onNote(note.midi, false);
        this.sounding.delete(note.midi);
      });
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.songStart);
    if (Math.floor(elapsed) !== Math.floor(this.songElapsed)) {
      this.songElapsed = elapsed;
      this.onChange();
    }
    if (this.songAt >= this.songNotes.length && elapsed > this.songLength + 1.5) this.stopSong();
  }

  // Tanpura: Pa, Sa, Sa, low Sa, plucked softly in a slow cycle under the raga.
  private drone(sa: number, start: number, length: number) {
    const item = soundNamed('Sitar');
    const cycle = [sa - 5, sa, sa, sa - 12];
    for (let time = start, index = 0; time < start + length; time += 0.75, index++) {
      const playing = this.play(cycle[index % 4] - 12, item, time, this.accompaniment, 0.3);
      playing.voice.stop(time + 2.6);
      this.droneVoices.push(playing.voice);
    }
  }

  // Clock: a look-ahead scheduler, so timing comes from the audio clock and not from timers.

  private get stepTime() {
    return 60 / this.tempo / 4;
  }

  private startClock(reset: boolean) {
    if (!this.ctx || (this.timer && !reset)) return;
    this.stopClock();
    this.step = 0;
    this.measure = 0;
    this.nextTime = this.ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 25);
  }

  private stopClock() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  private tick() {
    if (!this.ctx) return;
    while (this.timer && this.nextTime < this.ctx.currentTime + 0.12) {
      const swing = this.style.swing && this.step % 4 === 2 ? this.style.swing * this.stepTime * 2 : 0;
      this.playStep(this.step, this.nextTime + swing);
      this.nextTime += this.stepTime;
      this.step = (this.step + 1) % this.style.steps;
    }
  }

  private later(time: number, action: () => void) {
    const wait = this.ctx ? Math.max(0, (time - this.ctx.currentTime) * 1000) : 0;
    setTimeout(action, wait);
  }

  private playStep(step: number, time: number) {
    const style = this.style;
    if (step === 0) {
      this.measure++;
      if (this.running) {
        if (this.endNext) return this.playEnding(time);
        if (this.intro && this.measure > 1) {
          this.intro = false;
          this.later(time, () => this.onChange());
        }
        this.inFill = this.fillNext;
        this.fillNext = false;
        if (this.crashNext) this.crash(time);
        this.crashNext = false;
      }
    }
    if (step % style.beatSteps === 0) {
      this.beat = step / style.beatSteps + 1;
      this.later(time, () => this.onBeat());
      if (this.metronome) this.click(time, step === 0 ? 'bar' : 'beat');
    }
    if (!this.running) return;
    if (this.intro) {
      if (step % style.beatSteps === 0) this.sticks(time);
      return;
    }

    const variation = this.variation;
    const half = style.steps / 2;
    if (this.inFill && step >= half) {
      if (step === half) this.kick(time, 1);
      if (style.tabla) this.tabla(time, step % 2 ? 'na' : 'dha');
      else this.tom(time, 230 - (step - half) * 14, step % 2 ? 0.55 : 0.8);
      if (step === style.steps - 1) this.crashNext = true;
    } else {
      const kicks = variation === 4 && style.kick.length ? [...style.kick, 10, 14] : style.kick;
      const hats = !style.hat.length ? [] : variation === 1 ? quarters : variation >= 3 && style.steps === 16 ? sixteenths : style.hat;
      if (kicks.includes(step)) this.kick(time, step % 8 === 0 ? 1 : 0.8);
      if (style.snare.includes(step)) this.snare(time, variation === 1 ? 0.6 : 0.9);
      if (variation > 1 && style.rim?.includes(step)) this.rim(time);
      if (hats.includes(step)) this.hat(time, step % 4 === 0 ? 0.6 : step % 2 === 0 ? 0.42 : 0.26, Boolean(style.open?.includes(step)) || (variation === 4 && step === 6));
      for (const [at, bol] of style.tabla ?? []) {
        if (at === step && (variation > 1 || at % (style.beatSteps * 2) === 0)) this.tabla(time, bol);
        if (variation >= 3 && at + 1 === step) this.tabla(time, 'ti');
      }
    }

    const root = this.chord.root;
    for (const [at, interval, length] of style.bass) {
      if (at !== step || (variation === 1 && at % half !== 0)) continue;
      this.play(36 + root + interval, BASS, time, this.accompaniment, 0.85).voice.stop(time + length * this.stepTime * 0.92);
    }
    for (const [at, length] of style.comp) {
      if (at !== step || (variation === 1 && at % half !== 0)) continue;
      const notes = variation === 4 ? [...voicing(this.chord), voicing(this.chord)[0] + 12] : voicing(this.chord);
      for (const note of notes) this.play(note, style.compSound, time, this.accompaniment, 0.6).voice.stop(time + length * this.stepTime * 0.9);
    }
  }

  private playEnding(time: number) {
    this.crash(time);
    this.kick(time, 1);
    const length = this.stepTime * 8;
    this.play(36 + this.chord.root, BASS, time, this.accompaniment, 0.85).voice.stop(time + length);
    for (const note of voicing(this.chord)) this.play(note, this.style.compSound, time, this.accompaniment, 0.6).voice.stop(time + length);
    this.running = false;
    this.endNext = false;
    this.left.clear();
    if (!this.metronome) this.stopClock();
    this.later(time + length, () => {
      this.measure = this.beat = 0;
      this.onChange();
    });
  }

  // Drums and tabla (synthesised)

  private hit(time: number, peak: number, decay: number) {
    const gain = this.ctx!.createGain();
    gain.gain.setValueAtTime(peak, time);
    gain.gain.exponentialRampToValueAtTime(0.0001, time + decay);
    gain.connect(this.drums);
    return gain;
  }

  private noiseBurst(time: number, filter: BiquadFilterType, frequency: number, peak: number, decay: number) {
    const ctx = this.ctx!;
    const source = ctx.createBufferSource();
    source.buffer = this.noise;
    const shape = ctx.createBiquadFilter();
    shape.type = filter;
    shape.frequency.value = frequency;
    source.connect(shape).connect(this.hit(time, peak, decay));
    source.start(time);
    source.stop(time + decay + 0.05);
  }

  private tone(time: number, from: number, to: number, glideTime: number, peak: number, decay: number, type: OscillatorType = 'sine') {
    const osc = this.ctx!.createOscillator();
    osc.type = type;
    osc.frequency.setValueAtTime(from, time);
    osc.frequency.exponentialRampToValueAtTime(to, time + glideTime);
    osc.connect(this.hit(time, peak, decay));
    osc.start(time);
    osc.stop(time + decay + 0.05);
  }

  private kick(time: number, velocity: number) {
    this.tone(time, 130, 45, 0.1, velocity, 0.34);
    this.noiseBurst(time, 'lowpass', 2500, velocity * 0.08, 0.012);
  }

  private snare(time: number, velocity: number) {
    this.noiseBurst(time, 'bandpass', 2200, velocity * 0.55, 0.17);
    this.noiseBurst(time, 'highpass', 4500, velocity * 0.2, 0.09);
    this.tone(time, 220, 170, 0.05, velocity * 0.35, 0.08, 'triangle');
  }

  private hat(time: number, velocity: number, open: boolean) {
    this.noiseBurst(time, 'highpass', 8000, velocity * 0.28, open ? 0.32 : 0.045);
  }

  private rim(time: number) {
    this.noiseBurst(time, 'bandpass', 3200, 0.25, 0.025);
  }

  private sticks(time: number) {
    this.noiseBurst(time, 'bandpass', 2600, 0.35, 0.03);
  }

  private tom(time: number, frequency: number, velocity: number) {
    this.tone(time, frequency, frequency * 0.6, 0.25, velocity * 0.8, 0.28);
  }

  private crash(time: number) {
    this.noiseBurst(time, 'highpass', 5000, 0.3, 1.6);
  }

  // A woodblock-style click: a tuned knock plus a short noise tick, loudest on the bar, then each group, then beats.
  private click(time: number, level: 'bar' | 'group' | 'beat') {
    const pitch = level === 'bar' ? 1760 : level === 'group' ? 1320 : 1050;
    const peak = level === 'bar' ? 0.95 : level === 'group' ? 0.75 : 0.6;
    this.tone(time, pitch, pitch * 0.92, 0.04, peak, 0.08, 'triangle');
    this.noiseBurst(time, 'bandpass', pitch * 2, peak * 0.5, 0.02);
  }

  // Tabla bols: the bayan (left drum) is a low boom that glides up; the dayan (right) rings at a tuned pitch.
  private tabla(time: number, bol: Bol) {
    const bayan = () => this.tone(time, 85, 125, 0.18, 0.75, 0.5);
    const dayan = (ring: number) => {
      this.tone(time, 540, 520, 0.05, 0.32, ring);
      this.tone(time, 1090, 1050, 0.05, 0.1, ring * 0.6);
      this.noiseBurst(time, 'bandpass', 3000, 0.12, 0.015);
    };
    if (bol === 'dha' || bol === 'dhin') bayan();
    if (bol === 'dha' || bol === 'na') dayan(bol === 'dha' ? 0.3 : 0.22);
    if (bol === 'dhin' || bol === 'tin') dayan(0.55);
    if (bol === 'ge') bayan();
    if (bol === 'ti') this.noiseBurst(time, 'bandpass', 1800, 0.18, 0.04);
    if (bol === 'ka') this.noiseBurst(time, 'lowpass', 600, 0.4, 0.05);
  }

  private impulse(seconds: number) {
    const ctx = this.ctx!;
    const length = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
      const data = buffer.getChannelData(channel);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3.5;
    }
    return buffer;
  }

  // Fallback tone while a sample bank is still loading.
  private synth(pitch: number, kind: Kind, time: number, output: AudioNode, velocity: number): Voice {
    const ctx = this.ctx!;
    const frequency = mtof(pitch);
    const sustained = ['organ', 'strings', 'brass', 'lead', 'pad'].includes(kind);
    const osc = ctx.createOscillator();
    osc.type = kind === 'lead' || kind === 'brass' || kind === 'strings' ? 'sawtooth' : 'triangle';
    osc.frequency.value = frequency;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = Math.min(9000, frequency * 6);
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(0, time);
    amp.gain.linearRampToValueAtTime(0.25 * velocity, time + 0.005);
    amp.gain.setTargetAtTime(sustained ? 0.15 * velocity : 0.0001, time + 0.005, sustained ? 0.2 : 0.6);
    osc.connect(filter).connect(amp).connect(output);
    osc.start(time);
    osc.stop(time + 20);
    return {
      stop: (at: number) => {
        amp.gain.cancelScheduledValues(at);
        amp.gain.setTargetAtTime(0, at, 0.06);
        try {
          osc.stop(at + 0.4);
        } catch {
          // already stopped
        }
      },
    };
  }
}
