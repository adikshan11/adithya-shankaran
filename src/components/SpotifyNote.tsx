import { useState } from 'react';
import { useNowPlaying } from '../useNowPlaying';

/* The track on my Spotify, riding the stave. Spotify's player takes its place only when someone asks to play it. */
export default function SpotifyNote() {
  const track = useNowPlaying();
  const [asked, setAsked] = useState('');
  const id = track?.url.match(/track\/([A-Za-z0-9]+)/)?.[1];
  if (!track || !id) return null;

  if (asked === id)
    return (
      <iframe
        className="spotify-player"
        src={`https://open.spotify.com/embed/track/${id}`}
        title={`Spotify player: ${track.title} by ${track.artist}`}
        height="80"
        allow="autoplay; encrypted-media"
      />
    );

  return (
    <button type="button" className="spotify-note" onClick={() => setAsked(id)} aria-label={`Play ${track.title} by ${track.artist}`}>
      <span className="spotify-art">
        {track.image && <img src={track.image} alt="" width={56} height={56} />}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z" /></svg>
      </span>
      <span>
        <span className="spotify-title">{track.title}</span>
        <span className="spotify-by">{track.playing ? 'Playing now' : 'Last played'} · {track.artist}</span>
      </span>
    </button>
  );
}
