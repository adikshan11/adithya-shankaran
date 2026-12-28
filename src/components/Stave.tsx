import { useRef, useState } from 'react';
import { useNowPlaying } from '../useNowPlaying';
import { useSound } from '../useSound';
import SpotifyNote from './SpotifyNote';

/* A music stave that moves like water: five lines carry the notes along, the way the pipes above carry data. */
const BEAT = 240; // one wavelength, and the distance the strip slides before it repeats
const WIDTH = BEAT * 7;
const line = (y: number) => `M0 ${y}q60-16 120 0${' t120 0'.repeat(WIDTH / 120 - 1)}`;
// where each note sits inside one wavelength: across, and which line (a crest at 60, a trough at 180)
const notes = [{ x: 60, y: 30 - 8 }, { x: 180, y: 54 + 8 }];

export default function Stave() {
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
    // while a song plays the lines swell like an equaliser and the notes ride them
    <div ref={stave} className={sounding ? 'stave is-sounding' : track?.playing ? 'stave is-playing' : 'stave'}>
      <div className="stave-lines" aria-hidden="true">
      <svg width={WIDTH} height="88" viewBox={`0 0 ${WIDTH} 88`}>
        {[18, 30, 42, 54, 66].map((y) => <path key={y} className="stave-line" d={line(y)} />)}
        {Array.from({ length: WIDTH / BEAT }, (_, i) => notes.map((note, n) => (
          <g key={`${i}-${n}`} className="stave-note" transform={`translate(${i * BEAT + note.x} ${note.y})`}>
            <g className="note-ride">
              <ellipse rx="7" ry="5" transform="rotate(-22)" />
              {/* engraving rule: a high note's stem goes down on the left, a low note's up on the right */}
              <path d={n ? 'M6-1v-26' : 'M-6 1v26'} />
            </g>
          </g>
        )))}
      </svg>
      </div>
      <SpotifyNote track={track} open={open} sounding={sounding} onToggle={toggle} />
    </div>
  );
}
