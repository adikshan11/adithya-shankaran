import { type ReactNode, useRef, useState } from 'react';
import Clef from './Clef';
import { useNowPlaying } from '../useNowPlaying';
import { useSound } from '../useSound';
import SpotifyNote from './SpotifyNote';

/* A music stave that moves like water: five lines that carry the notes of what is playing, the way pipes carry data. */
const BEAT = 240; // one wavelength, and the distance the strip slides before it repeats
const WIDTH = BEAT * 7;
const line = (y: number) => `M0 ${y}q60-16 120 0${' t120 0'.repeat(WIDTH / 120 - 1)}`;
export default function Stave({ children }: { children: ReactNode }) {
  const track = useNowPlaying();
  const stave = useRef<HTMLDivElement>(null);
  const { sounding, play, stop } = useSound(track?.preview, stave);
  const [opened, setOpened] = useState('');
  const open = !!track && opened === track.url;
  const toggle = () => {
    if (!track) return;
    setOpened(open ? '' : track.url);
    if (open) stop();
    else play();
  };
  return (
    // while a song plays the lines swell like an equaliser
    <div ref={stave} className={sounding ? 'stave is-sounding' : track?.playing ? 'stave is-playing' : 'stave'}>
      <div className="room-head">
        {children}
        <SpotifyNote track={track} open={open} sounding={sounding} onToggle={toggle} />
      </div>
      <div className="stave-sheet" aria-hidden="true">
        <div className="stave-lines">
          <svg width={WIDTH} height="88" viewBox={`0 0 ${WIDTH} 88`}>
            {[18, 30, 42, 54, 66].map((y) => <path key={y} className="stave-line" d={line(y)} />)}
            {/* filled while a preview plays, with the notes heard in it */}
            <g className="heard" />
          </svg>
        </div>
        <svg className="stave-over" width="100%" height="88">
          <Clef />
          {/* notes from the keyboard below */}
          <g className="played" />
        </svg>
      </div>
    </div>
  );
}
