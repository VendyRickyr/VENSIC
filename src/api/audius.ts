const BASE = 'https://api.audius.co/v1';
const APP_NAME = 'VENSIC';

export type Track = {
  id: string;
  title: string;
  artist: string;
  artistHandle: string;
  artwork: string | null;
  duration: number;
  genre: string | null;
  playCount: number;
  favoriteCount: number;
  permalink: string;
  streamUrl: string;
};

type RawTrack = {
  id: string;
  title: string;
  duration: number;
  genre?: string | null;
  artwork?: { '150x150'?: string; '480x480'?: string; '1000x1000'?: string } | null;
  user?: { name?: string; handle?: string } | null;
  play_count?: number;
  favorite_count?: number;
  permalink?: string;
};

function pickArtwork(art: RawTrack['artwork']): string | null {
  if (!art) return null;
  return art['480x480'] ?? art['1000x1000'] ?? art['150x150'] ?? null;
}

export function normalizeTrack(raw: RawTrack): Track {
  return {
    id: raw.id,
    title: raw.title ?? 'Untitled',
    artist: raw.user?.name ?? 'Unknown artist',
    artistHandle: raw.user?.handle ?? '',
    artwork: pickArtwork(raw.artwork),
    duration: raw.duration ?? 0,
    genre: raw.genre ?? null,
    playCount: raw.play_count ?? 0,
    favoriteCount: raw.favorite_count ?? 0,
    permalink: raw.permalink ?? '',
    streamUrl: `${BASE}/tracks/${raw.id}/stream?app_name=${APP_NAME}`,
  };
}

async function getJson(url: string): Promise<unknown> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) {
    throw new Error(`Request failed (${res.status})`);
  }
  return res.json();
}

function extractTracks(payload: unknown): RawTrack[] {
  if (!payload || typeof payload !== 'object') return [];
  const data = (payload as { data?: unknown }).data;
  // Trending returns { data: { tracks: [...] } }, search returns { data: [...] }
  if (Array.isArray(data)) return data as RawTrack[];
  if (data && typeof data === 'object') {
    const nested = (data as { tracks?: unknown }).tracks;
    if (Array.isArray(nested)) return nested as RawTrack[];
  }
  return [];
}

export type Genre = string;

export const GENRES: Genre[] = [
  'Electronic',
  'Hip-Hop/Rap',
  'Pop',
  'Rock',
  'Lo-Fi',
  'R&B/Soul',
  'House',
  'Techno',
  'Jazz',
  'Classical',
];

export async function fetchTrending(limit = 25, genre?: Genre): Promise<Track[]> {
  const params = new URLSearchParams({ limit: String(limit), app_name: APP_NAME });
  if (genre) params.set('genre', genre);
  const payload = await getJson(`${BASE}/tracks/trending?${params.toString()}`);
  return extractTracks(payload).map(normalizeTrack);
}

export async function searchTracks(query: string, limit = 25): Promise<Track[]> {
  if (!query.trim()) return [];
  const params = new URLSearchParams({
    query: query.trim(),
    limit: String(limit),
    app_name: APP_NAME,
  });
  const payload = await getJson(`${BASE}/tracks/search?${params.toString()}`);
  return extractTracks(payload).map(normalizeTrack);
}
