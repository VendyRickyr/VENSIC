/**
 * JioSaavn source through the local VENSIC backend.
 *
 * Mirrors BitChord's optional JioSaavn source: songs stream up to 320 kbps
 * AAC/MP4 when the catalogue has a 320 rendition. Uses the unofficial public
 * API, so it can change or be blocked at any time.
 */
import type { Track } from './audius';
import { YT_BACKEND } from './youtube';

export async function searchJioSaavn(query: string, limit = 15): Promise<Track[]> {
  const q = query.trim();
  if (!q) return [];
  const url = `${YT_BACKEND}/api/jiosaavn/search?q=${encodeURIComponent(q)}&limit=${limit}`;
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`JioSaavn backend error (${res.status})`);
  const json = (await res.json()) as { tracks?: Track[] };
  return json.tracks ?? [];
}
