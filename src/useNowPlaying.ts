import { useEffect, useState } from 'react';

export type Track = {
  playing: boolean;
  title: string;
  artist: string;
  url: string;
  image?: string;
  // where the song was (ms) when the server asked, at time `at`
  progress?: number;
  duration?: number;
  at?: number;
  // Apple's 30 second preview of the same song, and its store page
  preview?: string;
  store?: string;
};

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
