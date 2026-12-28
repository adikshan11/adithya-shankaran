import { type RefObject, useEffect, useRef, useState } from 'react';

// which slice of the spectrum drives each stave line, top line first: highs at the top, bass at the bottom
const BANDS = [[41, 120], [17, 40], [7, 16], [3, 6], [1, 2]];

/* Plays a preview and moves the stave with what is really in the sound: each line follows one band of it. */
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
    context.createMediaElementSource(audio).connect(analyser).connect(context.destination);

    const lines = [...(stave.current?.querySelectorAll<SVGPathElement>('.stave-line') ?? [])];
    const riders = [...(stave.current?.querySelectorAll<SVGGElement>('.note-ride') ?? [])];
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
      // notes alternate between the second line's crest and the fourth line's trough, and stay on them
      riders.forEach((rider, i) => (rider.style.transform = `translateY(${i % 2 ? 8 * (swell[3] - 1) : -8 * (swell[1] - 1)}px)`));
      stave.current?.style.setProperty('--beat', String(levels[4]));
      frame = requestAnimationFrame(draw);
    };

    stopRef.current = () => {
      cancelAnimationFrame(frame);
      audio.pause();
      void context.close();
      [...lines, ...riders].forEach((element) => element.removeAttribute('style'));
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
