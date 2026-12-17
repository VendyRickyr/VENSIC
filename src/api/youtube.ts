/**
 * YouTube Music source through the local VENSIC backend (server/index.mjs).
 *
 * The backend uses YouTube's InnerTube API to search and resolve audio URLs,
 * then proxies the stream so the player can seek with Range requests.
 *
 * Default address: http://127.0.0.1:8787
 *   - Android emulator: use your machine IP or `adb reverse tcp:8787 tcp:8787`
 *   - USB phone: `adb reverse tcp:8787 tcp:8787`
 * Override with EXPO_PUBLIC_YT_API (e.g. http://192.168.1.5:8787).
 */
import type { Track } from './audius';

export const YT_BACKEND = (
  process.env.EXPO_PUBLIC_YT_API ?? 'http://127.0.0.1:8787'
).replace(/\/+$/, '');

export async function searchYouTubeMusic(query: string, limit = 20): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `${YT_BACKEND}/api/search?q=${encodeURIComponent(q)}&limit=${limit}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`YouTube Music backend error (${res.status})`);
  const json = (await res.json()) as { tracks?: Track[] };
  return json.tracks ?? [];
}
