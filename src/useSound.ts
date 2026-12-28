import { type RefObject, useEffect, useRef, useState } from 'react';
import { onLedger, onStave, strongestNote } from './pitch';

// which slice of the spectrum drives each stave line, top line first: highs at the top, bass at the bottom
const BANDS = [[41, 120], [17, 40], [7, 16], [3, 6], [1, 2]];

const SPEED = 90; // px a second the notes travel, right to left
const GAP = 750; // ms at least between two notes, about 70px of air

const shape = (tag: string, attributes: Record<string, string | number>) => {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
};

/* One note head with its stem, by the engraving rule, and a sharp sign when it has one. */
function noteShape(midi: number, { name, sharp, y } = onStave(midi)) {
  const group = shape('g', { class: 'stave-note', 'data-note': name });
  const down = y <= 42;
  group.append(shape('ellipse', { rx: 7, ry: 5, transform: 'rotate(-22)' }), shape('path', { d: down ? 'M-6 1v26' : 'M6-1v-26' }));
  if (sharp) group.append(shape('path', { class: 'sharp', d: 'M-17-7v14M-13-8v14M-20-1.5l10-2.5M-20 4l10-2.5' }));
  return { group, y };
}

/* A key pressed on the keyboard below is written above it, then drifts off to the left like the song's notes. */
export function writePlayed(layer: SVGGElement, midi: number, x: number) {
  const place = onLedger(midi);
  const { group, y } = noteShape(midi, place);
  if (place.ledger !== null) group.append(shape('path', { class: 'ledger', d: `M-12 ${place.ledger - y}h24` }));
  group.setAttribute('transform', `translate(${x} ${y})`);
  layer.append(group);
  const still = typeof group.animate !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) return void window.setTimeout(() => group.remove(), 1600);
  group.animate(
    [{ transform: `translate(${x}px, ${y}px)`, opacity: 1 }, { opacity: 1, offset: 0.6 }, { transform: `translate(${x - 220}px, ${y}px)`, opacity: 0 }],
    { duration: 2400, easing: 'linear' },
  ).onfinish = () => group.remove();
}

/* The height of the wave at x, from a line's resting place: the same curve the lines are drawn with. */
const wave = (x: number) => {
  const u = (x % 120) / 120;
  return (Math.floor(x / 120) % 2 ? 32 : -32) * u * (1 - u);
};

/* Plays a preview and moves the stave with what is really in the sound: each line follows one band of it, and the
   notes written on it are the strongest ones heard. */
export function useSound(url: string | undefined, stave: RefObject<HTMLDivElement | null>) {
  const [sounding, setSounding] = useState(false);
  const stopRef = useRef(() => {});

  const stop = () => stopRef.current();
  const play = () => {
    if (!url) return;
    stop();
    const audio = new Audio();
    audio.crossOrigin = 'anonymous';
    audio.src = url;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    analyser.smoothingTimeConstant = 0.75;
    // a second, finer view of the same sound to tell one note from the next
    const ear = context.createAnalyser();
    ear.fftSize = 4096;
    ear.smoothingTimeConstant = 0.4;
    const source = context.createMediaElementSource(audio);
    source.connect(analyser).connect(context.destination);
    source.connect(ear);

    const lines = [...(stave.current?.querySelectorAll<SVGPathElement>('.stave-line') ?? [])];
    const sheet = stave.current?.querySelector<SVGGElement>('.heard') ?? null;
    const width = stave.current?.clientWidth ?? 0;
    const decibels = new Float32Array(ear.frequencyBinCount);
    const loudness = new Float32Array(ear.frequencyBinCount);
    let written: { group: Element; y: number; born: number }[] = [];
    let last = 0;
    let lastMidi = 0;
    const spectrum = new Uint8Array(analyser.frequencyBinCount);
    let frame = 0;
    // each band is measured against its own recent loudest, so quiet highs move their line as much as the bass does
    const peaks = BANDS.map(() => 40);
    const draw = () => {
      analyser.getByteFrequencyData(spectrum);
      const levels = BANDS.map(([from, to], i) => {
        let sum = 0;
        for (let bin = from; bin <= to; bin++) sum += spectrum[bin];
        const loud = sum / (to - from + 1);
        peaks[i] = Math.max(loud, peaks[i] * 0.995, 40);
        return (loud / peaks[i]) ** 3;
      });
      const swell = levels.map((level) => 0.3 + level * 2);
      lines.forEach((line, i) => {
        line.style.transform = `scaleY(${swell[i]})`;
        line.style.strokeWidth = `${1.2 + levels[i] * 2}`;
      });
      const now = performance.now();
      if (now - last > GAP) {
        ear.getFloatFrequencyData(decibels);
        for (let i = 0; i < decibels.length; i++) loudness[i] = 10 ** (decibels[i] / 20);
        const midi = strongestNote(loudness, context.sampleRate / ear.fftSize);
        // a held note is written once, and again only after a while
        if (midi !== null && sheet && (midi !== lastMidi || now - last > 2200)) {
          const note = { ...noteShape(midi), born: now };
          sheet.append(note.group);
          written.push(note);
          last = now;
          lastMidi = midi;
          const key = stave.current?.closest('section')?.querySelector(`[data-midi="${midi}"]`);
          key?.classList.add('is-heard');
          window.setTimeout(() => key?.classList.remove('is-heard'), 450);
        }
      }
      written = written.filter(({ group, y, born }) => {
        const x = width - ((now - born) / 1000) * SPEED;
        const line = Math.min(4, Math.max(0, (y - 18) / 12));
        const scale = swell[Math.floor(line)] + (swell[Math.ceil(line)] - swell[Math.floor(line)]) * (line % 1);
        group.setAttribute('transform', `translate(${x} ${y + wave(Math.max(0, x)) * scale})`);
        if (x > -20) return true;
        group.remove();
        return false;
      });
      stave.current?.style.setProperty('--beat', String(levels[4]));
      frame = requestAnimationFrame(draw);
    };

    stopRef.current = () => {
      cancelAnimationFrame(frame);
      audio.pause();
      void context.close();
      lines.forEach((line) => line.removeAttribute('style'));
      sheet?.replaceChildren();
      stave.current?.style.removeProperty('--beat');
      stopRef.current = () => {};
      setSounding(false);
    };
    audio.onended = stop;
    audio
      .play()
      .then(() => {
        setSounding(true);
        if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) draw();
      })
      .catch(stop);
  };

  useEffect(() => () => stopRef.current(), [url]);

  return { sounding, play, stop };
}
