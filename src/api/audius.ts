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
  /** beats per minute reported by the artist, if any */
  bpm: number | null;
  mood: string | null;
  /**
   * True when Audius only serves a short preview for this track (gated /
   * premium). The UI must say so instead of silently stopping mid-song.
   */
  gated: boolean;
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
  bpm?: number | null;
  mood?: string | null;
  is_stream_gated?: boolean;
  stream_conditions?: unknown;
  access?: { stream?: boolean } | null;
  is_available?: boolean;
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
    bpm: typeof raw.bpm === 'number' && raw.bpm > 0 ? raw.bpm : null,
    mood: raw.mood ?? null,
    // A gated track (or one with premium conditions) streams as a preview only.
    gated:
      raw.is_stream_gated === true ||
      (raw.stream_conditions != null && raw.is_stream_gated !== false) ||
      raw.access?.stream === false,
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
  // Ask for extra rows: gated tracks are filtered out afterwards, and asking
  // for exactly `limit` would leave the list short.
  const params = new URLSearchParams({
    limit: String(Math.ceil(limit * 1.6)),
    app_name: APP_NAME,
  });
  if (genre) params.set('genre', genre);
  const payload = await getJson(`${BASE}/tracks/trending?${params.toString()}`);
  return extractTracks(payload)
    .map(normalizeTrack)
    .filter((t) => !t.gated)
    .slice(0, limit);
}

export async function searchTracks(query: string, limit = 25): Promise<Track[]> {
  if (!query.trim()) return [];
  const params = new URLSearchParams({
    query: query.trim(),
    limit: String(Math.ceil(limit * 1.6)),
    app_name: APP_NAME,
  });
  const payload = await getJson(`${BASE}/tracks/search?${params.toString()}`);
  // Only full-length tracks: a 30-second preview is worse than no result.
  return extractTracks(payload)
    .map(normalizeTrack)
    .filter((t) => !t.gated)
    .slice(0, limit);
}

/* ------------------------------------------------------------------ *
 * Artists (users) and community playlists.
 * Added for the Aura-style profile and playlist browsing screens.
 * ------------------------------------------------------------------ */

export type Artist = {
  id: string;
  name: string;
  handle: string;
  bio: string | null;
  avatar: string | null;
  banner: string | null;
  followerCount: number;
  trackCount: number;
};

type RawUser = {
  id?: string;
  name?: string;
  handle?: string;
  bio?: string | null;
  profile_picture?: Record<string, string> | null;
  cover_photo?: Record<string, string> | null;
  follower_count?: number;
  track_count?: number;
};

function bestOf(map: Record<string, string> | null | undefined): string | null {
  if (!map) return null;
  const pref = ['1000x1000', '640x480', '480x480', '150x150'];
  for (const k of pref) if (map[k]) return map[k];
  const vals = Object.values(map).filter(Boolean);
  return vals.length ? vals[vals.length - 1] : null;
}

function normalizeArtist(raw: RawUser): Artist {
  return {
    id: raw.id ?? '',
    name: raw.name ?? 'Unknown artist',
    handle: raw.handle ?? '',
    bio: raw.bio ?? null,
    avatar: bestOf(raw.profile_picture),
    banner: bestOf(raw.cover_photo),
    followerCount: raw.follower_count ?? 0,
    trackCount: raw.track_count ?? 0,
  };
}

export async function fetchArtist(id: string): Promise<Artist | null> {
  const payload = await getJson(`${BASE}/users/${id}?app_name=${APP_NAME}`);
  const d = (payload as { data?: RawUser })?.data;
  return d ? normalizeArtist(d) : null;
}

export async function fetchArtistTracks(id: string, limit = 10): Promise<Track[]> {
  const params = new URLSearchParams({
    limit: String(limit),
    sort: 'plays',
    app_name: APP_NAME,
  });
  const payload = await getJson(`${BASE}/users/${id}/tracks?${params.toString()}`);
  return extractTracks(payload)
    .map(normalizeTrack)
    .filter((t) => !t.gated);
}

export type Playlist = {
  id: string;
  name: string;
  description: string | null;
  artwork: string | null;
  owner: string;
  trackCount: number;
  totalPlayCount: number;
  isAlbum: boolean;
};

type RawPlaylist = {
  id?: string;
  playlist_name?: string;
  description?: string | null;
  artwork?: Record<string, string> | null;
  user?: { name?: string; handle?: string };
  track_count?: number;
  total_play_count?: number;
  is_album?: boolean;
};

function normalizePlaylist(raw: RawPlaylist): Playlist {
  return {
    id: raw.id ?? '',
    name: raw.playlist_name ?? 'Untitled',
    description: raw.description ?? null,
    artwork: bestOf(raw.artwork),
    owner: raw.user?.name ?? raw.user?.handle ?? 'Unknown',
    trackCount: raw.track_count ?? 0,
    totalPlayCount: raw.total_play_count ?? 0,
    isAlbum: Boolean(raw.is_album),
  };
}

export async function fetchTrendingPlaylists(limit = 20): Promise<Playlist[]> {
  const params = new URLSearchParams({ limit: String(limit), app_name: APP_NAME });
  const payload = await getJson(`${BASE}/playlists/trending?${params.toString()}`);
  const rows = (payload as { data?: RawPlaylist[] })?.data ?? [];
  return rows.map(normalizePlaylist);
}

export async function fetchPlaylistTracks(id: string): Promise<Track[]> {
  const payload = await getJson(`${BASE}/playlists/${id}/tracks?app_name=${APP_NAME}`);
  return extractTracks(payload)
    .map(normalizeTrack)
    .filter((t) => !t.gated);
}
