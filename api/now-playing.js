async function accessToken() {
  const credentials = Buffer.from(`${process.env.SPOTIFY_CLIENT_ID}:${process.env.SPOTIFY_CLIENT_SECRET}`).toString('base64');
  const response = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { Authorization: `Basic ${credentials}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: process.env.SPOTIFY_REFRESH_TOKEN ?? '' }),
  });
  if (!response.ok) throw new Error(`token ${response.status}`);
  return (await response.json()).access_token;
}

const REMASTER = /\s+(-\s+(\d{4}\s+)?remaster(ed)?(\s+\d{4})?|\((\d{4}\s+)?remaster(ed)?(\s+\d{4})?\))$/i;
const plain = (text) => text.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
const found = new Map();

/* Spotify gives a website no sound, so the preview comes from Apple. Only the same song by the same artist counts. */
async function appleMatch(item) {
  if (found.has(item.id)) return found.get(item.id);
  const artist = item.artists[0].name;
  const title = item.name.replace(REMASTER, '');
  try {
    const search = new URLSearchParams({ term: `${artist} ${title}`, media: 'music', entity: 'song', limit: '10', country: 'IN' });
    const response = await fetch(`https://itunes.apple.com/search?${search}`, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return {};
    const same = (await response.json()).results.filter(
      (song) => song.previewUrl && plain(song.artistName) === plain(artist) && plain(song.trackName.replace(REMASTER, '')) === plain(title),
    );
    const song = same.find((one) => plain(one.trackName) === plain(item.name)) ?? same[0];
    const match = song ? { preview: song.previewUrl, store: song.trackViewUrl } : {};
    found.set(item.id, match);
    return match;
  } catch {
    return {};
  }
}

function trackOf(item) {
  return {
    title: item.name,
    artist: item.artists.map((artist) => artist.name).join(', '),
    url: item.external_urls.spotify,
    image: item.album.images.at(-1)?.url,
  };
}

export async function GET() {
  const headers = { 'Content-Type': 'application/json', 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' };
  try {
    const token = await accessToken();
    const auth = { headers: { Authorization: `Bearer ${token}` } };
    const current = await fetch('https://api.spotify.com/v1/me/player/currently-playing', auth);
    if (current.status === 200) {
      const body = await current.json();
      if (body.item?.type === 'track') {
        const position = { progress: body.progress_ms, duration: body.item.duration_ms, at: Date.now() };
        return new Response(
          JSON.stringify({ playing: body.is_playing, ...position, ...trackOf(body.item), ...(await appleMatch(body.item)) }),
          { headers },
        );
      }
    }
    const recent = await fetch('https://api.spotify.com/v1/me/player/recently-played?limit=1', auth);
    const item = (await recent.json()).items?.[0]?.track;
    if (!item) return new Response('null', { headers });
    return new Response(JSON.stringify({ playing: false, ...trackOf(item), ...(await appleMatch(item)) }), { headers });
  } catch (error) {
    // Spotify refused (for example an expired refresh token). Log it for the Vercel logs, and answer with a
    // cached empty result so every visitor does not start the function again for the same failure.
    console.error('now-playing', error instanceof Error ? error.message : error);
    return new Response('null', { headers: { ...headers, 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } });
  }
}
