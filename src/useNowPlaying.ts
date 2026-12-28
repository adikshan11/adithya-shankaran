import { useEffect, useState } from 'react';

export type Track = { playing: boolean; title: string; artist: string; url: string; image?: string };

/* What is on Spotify right now, or the last track played. Null until the site's Spotify account is connected. */
export function useNowPlaying() {
  const [track, setTrack] = useState<Track | null>(null);

  useEffect(() => {
    let active = true;
    const load = () =>
      fetch('/api/now-playing')
        .then((response) => (response.ok ? response.json() : null))
        .then((data) => active && setTrack(data))
        .catch(() => {});
    load();
    const timer = window.setInterval(load, 60000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, []);

  return track;
}
