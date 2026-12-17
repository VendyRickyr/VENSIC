/**
 * Addon sources (BitChord-compatible HTTP addon protocol).
 *
 * An addon is a plain HTTP server:
 *   GET {base}/manifest.json   -> { id, name, ... }
 *   GET {base}/search?q=...    -> { tracks: [{ id, title, artist, duration, artworkURL, ... }] }
 *   GET {base}/stream/{id}     -> { url, mimeType?, ... }   (proxied by our backend)
 */
import type { Track } from './audius';
import type { AddonSource, AudioQuality } from '../settings';
import { YT_BACKEND } from './youtube';

type AddonTrack = {
  id?: string;
  title?: string;
  artist?: string;
  album?: string;
  duration?: number;
  artworkURL?: string | null;
  albumArtworkURL?: string | null;
  format?: string;
  audioQuality?: string;
  streamURL?: string | null;
};

/** Strip /manifest.json and trailing slashes; require http(s). */
export function normalizeAddonUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw) return null;
  const withScheme = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const u = new URL(withScheme);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u
      .toString()
      .replace(/\/manifest\.json\/?$/i, '')
      .replace(/\/+$/, '');
  } catch {
    return null;
  }
}

export async function fetchAddonManifest(input: string): Promise<AddonSource> {
  const url = normalizeAddonUrl(input);
  if (!url) throw new Error('URL addon tidak valid');
  const res = await fetch(`${url}/manifest.json`, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Manifest tidak ditemukan (HTTP ${res.status})`);
  const json = (await res.json()) as { id?: string; name?: string };
  if (!json?.id && !json?.name) throw new Error('URL itu bukan server addon');
  return {
    id: String(json.id || url),
    name: String(json.name || json.id || 'Addon'),
    url,
  };
}

export type AddonSearchResult = {
  tracks: Track[];
  /** Short user-facing reasons for addons that could not be searched. */
  errors: string[];
};

function addonFailure(addon: AddonSource, status: number, body: { error?: string; code?: string }): string {
  if (body.code) return `${addon.name}: verifikasi BitChord gagal (${body.code})`;
  if (status === 400 && body.error) return `${addon.name}: ${body.error}`;
  return `${addon.name}: pencarian gagal${body.error ? ` (${body.error})` : ` (HTTP ${status})`}`;
}

export async function searchAddons(
  addons: AddonSource[],
  query: string,
  limitPerAddon = 8,
  quality: AudioQuality = 'high',
): Promise<AddonSearchResult> {
  const q = query.trim();
  if (!q || addons.length === 0) return { tracks: [], errors: [] };

  const settled = await Promise.allSettled(
    addons.map(async (addon): Promise<AddonSearchResult> => {
      try {
        // Search goes through the VENSIC backend so addons that declare
        // bitchordAuth receive the BitChord token and proof headers.
        const u = new URL(`${YT_BACKEND}/api/addon/search`);
        u.searchParams.set('base', addon.url);
        u.searchParams.set('q', q);
        u.searchParams.set('quality', quality);
        const res = await fetch(u.toString(), { headers: { Accept: 'application/json' } });
        if (!res.ok) {
          let body: { error?: string; code?: string } = {};
          try {
            body = (await res.json()) as { error?: string; code?: string };
          } catch {
            /* not JSON */
          }
          return { tracks: [], errors: [addonFailure(addon, res.status, body)] };
        }
        const json = (await res.json()) as { tracks?: AddonTrack[] };
        const rows = Array.isArray(json.tracks) ? json.tracks.slice(0, limitPerAddon) : [];
        const tracks = rows
          .filter((t) => t && t.id && t.title)
          .map<Track>((t) => {
            const direct = t.streamURL && /^https?:\/\//i.test(t.streamURL) ? t.streamURL : null;
            return {
              id: `addon:${encodeURIComponent(addon.url)}:${t.id}`,
              title: t.title ?? 'Untitled',
              artist: t.artist || 'Unknown artist',
              artistHandle: '',
              artwork: t.artworkURL || t.albumArtworkURL || null,
              duration: Math.max(0, Math.round(Number(t.duration) || 0)),
              genre: addon.name,
              playCount: 0,
              favoriteCount: 0,
              permalink: addon.url,
              streamUrl:
                direct ??
                `${YT_BACKEND}/api/addon/stream?base=${encodeURIComponent(addon.url)}&id=${encodeURIComponent(t.id!)}`,
              bpm: null,
              mood: null,
              gated: false,
            };
          });
        return { tracks, errors: [] };
      } catch {
        return { tracks: [], errors: [`${addon.name} tidak bisa dihubungi`] };
      }
    }),
  );

  const tracks: Track[] = [];
  const errors: string[] = [];
  for (const r of settled) {
    if (r.status === 'fulfilled') {
      tracks.push(...r.value.tracks);
      errors.push(...r.value.errors);
    } else {
      errors.push(r.reason instanceof Error ? r.reason.message : 'Pencarian addon gagal');
    }
  }
  return { tracks, errors };
}
