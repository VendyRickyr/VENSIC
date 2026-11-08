export type LyricLine = { time: number; text: string };

export type Lyrics = {
  synced: LyricLine[] | null;
  plain: string | null;
  source: string;
};

const CLIENT_HEADER = 'VENSIC v1.0 (https://vensic.app)';

type RawRecord = {
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
};

/**
 * Parse LRC content into time-stamped lines.
 * Supports multiple timestamps per line and [mm:ss.xx] / [mm:ss:xx] forms.
 */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const stamps = [...rawLine.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;
    const text = rawLine.replace(/\[[^\]]*\]/g, '').trim();
    if (!text) continue;
    for (const m of stamps) {
      const min = Number(m[1]);
      const sec = Number(m[2]);
      const fracRaw = m[3] ?? '0';
      const frac = Number(fracRaw.padEnd(3, '0')) / 1000;
      lines.push({ time: min * 60 + sec + frac, text });
    }
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function pickBest(records: RawRecord[], title: string, artist: string, duration?: number): RawRecord | null {
  if (!records.length) return null;
  const wantTitle = normalize(title);
  const wantArtist = normalize(artist);

  let best: RawRecord | null = null;
  let bestScore = -1;

  for (const r of records) {
    if (!r.syncedLyrics && !r.plainLyrics) continue;
    let score = 0;
    if (normalize(r.trackName ?? '') === wantTitle) score += 50;
    else if (normalize(r.trackName ?? '').includes(wantTitle)) score += 20;

    const recArtist = normalize(r.artistName ?? '');
    if (wantArtist && (recArtist === wantArtist || recArtist.includes(wantArtist))) score += 30;

    if (duration && r.duration && Math.abs(r.duration - duration) < 3) score += 25;
    if (r.syncedLyrics) score += 15;

    if (score > bestScore) {
      bestScore = score;
      best = r;
    }
  }
  return bestScore >= 20 ? best : null;
}

export async function fetchLyrics(
  title: string,
  artist: string,
  duration?: number,
): Promise<Lyrics | null> {
  const headers = { 'Lrclib-Client': CLIENT_HEADER, Accept: 'application/json' };

  // 1) Exact signature lookup (most reliable when the match exists).
  if (duration && duration > 0) {
    try {
      const u = new URL('https://lrclib.net/api/get');
      u.searchParams.set('track_name', title);
      u.searchParams.set('artist_name', artist);
      u.searchParams.set('duration', String(Math.round(duration)));
      const res = await fetch(u.toString(), { headers });
      if (res.ok) {
        const rec = (await res.json()) as RawRecord;
        if (rec?.syncedLyrics) {
          return { synced: parseLrc(rec.syncedLyrics), plain: rec.plainLyrics ?? null, source: 'LRCLIB' };
        }
        if (rec?.plainLyrics) {
          return { synced: null, plain: rec.plainLyrics, source: 'LRCLIB' };
        }
      }
    } catch {
      /* fall through to search */
    }
  }

  // 2) Fuzzy search, then score candidates.
  try {
    const u = new URL('https://lrclib.net/api/search');
    u.searchParams.set('q', `${title} ${artist}`.trim());
    const res = await fetch(u.toString(), { headers });
    if (!res.ok) return null;
    const records = (await res.json()) as RawRecord[];
    const best = pickBest(Array.isArray(records) ? records : [], title, artist, duration);
    if (!best) return null;
    return {
      synced: best.syncedLyrics ? parseLrc(best.syncedLyrics) : null,
      plain: best.plainLyrics ?? null,
      source: 'LRCLIB',
    };
  } catch {
    return null;
  }
}

/** Index of the line that should be highlighted at time t, or -1. */
export function activeLineIndex(lines: LyricLine[], t: number): number {
  if (!lines.length) return -1;
  let lo = 0;
  let hi = lines.length - 1;
  let ans = -1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    if (lines[mid].time <= t + 0.12) {
      ans = mid;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  return ans;
}
