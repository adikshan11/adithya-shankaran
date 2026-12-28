import { useEffect, useState, type ReactNode } from 'react';
import { AppleMusicIcon, SpotifyIcon } from './Icons';
import type { Track } from '../useNowPlaying';

// "Blackest Eyes - 2017 Remaster" reads as "Blackest Eyes"
const REMASTER = /\s+(-\s+(\d{4}\s+)?remaster(ed)?(\s+\d{4})?|\((\d{4}\s+)?remaster(ed)?(\s+\d{4})?\))$/i;

/* The track on my Spotify, riding the stave. Spotify's player takes its place only when someone asks to play it. */
const clock = (ms: number) => `${Math.floor(ms / 60000)}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`;
const WAVE = `M1 5q7.5-6 15 0${' t15 0'.repeat(14)}`;

/* Where I am in the song, drawn as water filling a line. */
function Progress({ track }: { track: Track }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  const { progress = 0, duration, at = now } = track;
  if (!duration) return null;
  const position = Math.min(duration, progress + Math.max(0, now - at));
  return (
    <div className="spotify-progress">
      <span>{clock(position)}</span>
      <svg viewBox="0 0 227 10" preserveAspectRatio="none" aria-hidden="true">
        <path className="is-rest" d={WAVE} />
        <path d={WAVE} pathLength={100} strokeDasharray={`${(position / duration) * 100} 100`} />
      </svg>
      <span>{clock(duration)}</span>
    </div>
  );
}

type Props = { track: Track | null; open: boolean; sounding: boolean; onToggle: () => void };

/* The track on my Spotify. A click plays its preview here and shows where else to hear it. Apple has no preview of some
   versions: then there is nothing to play, and the card is a link to the song on Spotify. */
export default function SpotifyNote({ track, open, sounding, onToggle }: Props) {
  if (!track) return null;
  const title = track.title.replace(REMASTER, '');
  const state = track.playing ? 'Listening' : 'Last played';
  const art = (glyph?: ReactNode) => (
    <span className="spotify-art">
      {track.image && <img key={track.image} src={track.image} alt="" width={64} height={64} onError={(event) => (event.currentTarget.style.display = 'none')} />}
      {glyph && <svg viewBox="0 0 24 24" aria-hidden="true">{glyph}</svg>}
    </span>
  );
  const words = (hidden?: string) => (
    <span>
      <span className="spotify-title">{title}</span>{' '}
      <span className="spotify-by">{state} · {track.artist}</span>
      {hidden && <span className="sr-only">{hidden}</span>}
    </span>
  );

  return (
    <div className="spotify-box">
      <div className="spotify-actions">
        {track.store && (
          <a href={track.store} target="_blank" rel="noreferrer" aria-label="Open in Apple Music" title="Apple Music"><AppleMusicIcon /></a>
        )}
        <a href={track.url} target="_blank" rel="noreferrer" aria-label="Open in Spotify" title="Spotify"><SpotifyIcon /></a>
      </div>
      {track.preview ? (
        <button type="button" className="spotify-note" onClick={onToggle} aria-expanded={open}>
          {art(<path d={sounding ? 'M7 5h3.5v14H7zM13.5 5H17v14h-3.5z' : 'M8 5.5v13l11-6.5z'} />)}
          {words(`, ${open ? 'close' : 'play'} preview`)}
        </button>
      ) : (
        <a className="spotify-note" href={track.url} target="_blank" rel="noreferrer">
          {art()}
          {words()}
        </a>
      )}
      {(open || !track.preview) && track.playing && <Progress track={track} />}
    </div>
  );
}
