import { useState } from 'react';
import type { Track } from '../useNowPlaying';

// "Blackest Eyes - 2017 Remaster" reads as "Blackest Eyes"
const REMASTER = /\s+(-\s+(\d{4}\s+)?remaster(ed)?(\s+\d{4})?|\((\d{4}\s+)?remaster(ed)?(\s+\d{4})?\))$/i;

/* The track on my Spotify, riding the stave. Spotify's player takes its place only when someone asks to play it. */
export default function SpotifyNote({ track }: { track: Track | null }) {
  const [asked, setAsked] = useState('');
  const id = track?.url.match(/track\/([A-Za-z0-9]+)/)?.[1];
  if (!track || !id) return null;
  const title = track.title.replace(REMASTER, '');

  if (asked === id)
    return (
      <iframe
        className="spotify-player"
        src={`https://open.spotify.com/embed/track/${id}`}
        title={`Spotify player: ${title} by ${track.artist}`}
        height="80"
        allow="autoplay; encrypted-media"
      />
    );

  return (
    <button type="button" className="spotify-note" onClick={() => setAsked(id)} aria-label={`Play ${title} by ${track.artist}`}>
      <span className="spotify-art">
        {track.image && <img src={track.image} alt="" width={56} height={56} />}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
      </span>
      <span>
        <span className="spotify-title">{title}</span>
        <span className="spotify-by">{track.playing ? 'Playing now' : 'Last played'} · {track.artist}</span>
      </span>
    </button>
  );
}
