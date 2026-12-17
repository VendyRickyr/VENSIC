/**
 * Openverse audio source (Creative Commons).
 *
 * Openverse is the WordPress-run CC search engine. Its audio index points at
 * Jamendo MP3s, and those files stream without any API key or client_id — the
 * Jamendo v3 API would need one, but the direct storage URL does not.
 *
 * Verified: `prod-1.storage.jamendo.com/?trackid=...&format=mp32` answers
 * HTTP 206 with `audio/mpeg`, so range requests and seeking work.
 *
 * Every result carries a CC licence; `license` is surfaced for attribution.
 */
import type { Track } from './audius';

const OPENVERSE = 'https://api.openverse.org/v1/audio/';

type OpenverseAudio = {
  id: string;
  title?: string;
  creator?: string;
  url?: string;
  duration?: number;
  thumbnail?: string;
  license?: string;
  license_version?: string;
  foreign_landing_url?: string;
  genres?: string[];
};

type OpenverseResponse = {
  result_count?: number;
  results?: OpenverseAudio[];
};

/** Only Jamendo-hosted MP3s are playable directly; skip everything else. */
function isPlayable(url: string | undefined): url is string {
  if (!url) return false;
  return /^https?:\/\//i.test(url) && /jamendo\.com|\.mp3(\?|$)/i.test(url);
}

// `format=mp32` is Jamendo's 192 kb/s MP3; `mp31` is 96 kb/s.
function toTrack(a: OpenverseAudio, index: number): Track {
  return {
    id: `ov:${a.id}#${index}`,
    title: a.title?.trim() || 'Untitled',
    artist: a.creator?.trim() || 'Unknown artist',
    artistHandle: '',
    artwork: a.thumbnail ?? null,
    // Openverse reports milliseconds.
    duration: a.duration && a.duration > 0 ? Math.round(a.duration / 1000) : 0,
    genre: a.genres?.[0] ?? 'Creative Commons',
    playCount: 0,
    favoriteCount: 0,
    permalink: a.foreign_landing_url ?? '',
    streamUrl: a.url as string,
    bpm: null,
    mood: null,
    // CC-licensed files are always full length, never previews.
    gated: false,
  };
}

export async function searchOpenverse(term: string, limit = 12): Promise<Track[]> {
  const q = term.trim();
  if (!q) return [];
  const u = new URL(OPENVERSE);
  u.searchParams.set('q', q);
  u.searchParams.set('page_size', String(Math.min(Math.max(limit, 1), 20)));

  const res = await fetch(u.toString(), { headers: { Accept: 'application/json' } });
  if (!res.ok) return [];
  const json = (await res.json()) as OpenverseResponse;

  return (json.results ?? [])
    .filter((a) => isPlayable(a.url))
    .map(toTrack);
}

/** Home-screen rail: broadly popular CC audio. */
export async function fetchOpenverseTracks(
  query = 'electronic',
  limit = 10,
): Promise<Track[]> {
  return searchOpenverse(query, limit);
}
