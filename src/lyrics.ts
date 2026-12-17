export type LyricWord = {
  time: number;
  text: string;
  /** Render a space after this word/syllable (TTML spans and enhanced LRC keep spacing here). */
  space?: boolean;
};

export type LyricLine = {
  time: number;
  text: string;
  /** Per-word timings when the source has word/syllable sync (TTML, enhanced LRC). */
  words?: LyricWord[];
};

export type Lyrics = {
  synced: LyricLine[] | null;
  plain: string | null;
  source: string;
  /** True when synced lines carry per-word timing. */
  wordSync?: boolean;
};

const CLIENT_HEADER = 'VENSIC v1.0 (https://vensic.app)';
const PROVIDER_HEADERS = { 'User-Agent': 'VENSIC/1.0 (https://vensic.app)', Accept: 'application/json' };
const TIMEOUT_MS = 7000;

type RawRecord = {
  trackName?: string;
  artistName?: string;
  duration?: number;
  instrumental?: boolean;
  plainLyrics?: string | null;
  syncedLyrics?: string | null;
};

async function fetchWithTimeout(url: string, init?: RequestInit, ms = TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    return await fetch(url, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(timer);
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function stampToSeconds(min: string, sec: string, fracRaw?: string): number {
  const frac = Number((fracRaw ?? '0').padEnd(3, '0').slice(0, 3)) / 1000;
  return Number(min) * 60 + Number(sec) + frac;
}

/** Parse `mm:ss.xx`, `hh:mm:ss.xx` or a plain seconds value (TTML clocks). */
function clockToSeconds(value: string): number {
  const parts = value.trim().split(':').map((p) => Number(p));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return parts[0] || 0;
}

function stripTags(s: string): string {
  return decodeEntities(s.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ');
}

function joinWords(words: LyricWord[]): string {
  let out = '';
  for (let i = 0; i < words.length; i++) {
    out += words[i].text;
    if (words[i].space && i < words.length - 1) out += ' ';
  }
  return out.trim();
}

function wordsToLine(time: number, words: LyricWord[]): LyricLine {
  const clean = words
    .map((w) => ({ time: w.time, text: w.text.trim(), space: w.space }))
    .filter((w) => w.text.length > 0);
  return {
    time: Math.min(time, clean[0]?.time ?? time),
    text: joinWords(clean),
    words: clean,
  };
}

/**
 * Parse LRC content into time-stamped lines.
 * Supports multiple timestamps per line and [mm:ss.xx] / [mm:ss:xx] forms.
 */
export function parseLrc(lrc: string): LyricLine[] {
  const lines: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const stamps = [...rawLine.matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (stamps.length === 0) continue;
    const text = decodeEntities(rawLine.replace(/\[[^\]]*\]/g, '')).trim();
    if (!text) continue;
    for (const m of stamps) {
      lines.push({ time: stampToSeconds(m[1], m[2], m[3]), text });
    }
  }
  lines.sort((a, b) => a.time - b.time);
  return lines;
}

/**
 * Enhanced LRC: `[mm:ss.xx] <mm:ss.xx>word <mm:ss.xx>word …`.
 * Returns null when the text has no word stamps.
 */
export function parseEnhancedLrc(lrc: string): LyricLine[] | null {
  const out: LyricLine[] = [];
  for (const rawLine of lrc.split(/\r?\n/)) {
    const lineMatch = rawLine.match(/^\s*((?:\[\d{1,2}:\d{2}(?:[.:]\d{1,3})?\])+)(.*)$/);
    if (!lineMatch) continue;
    const body = lineMatch[2];
    if (!/<\d{1,2}:\d{2}(?:[.:]\d{1,3})?>/.test(body)) continue;
    const stamps = [...lineMatch[1].matchAll(/\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g)];
    if (!stamps.length) continue;
    const lineTime = stampToSeconds(stamps[0][1], stamps[0][2], stamps[0][3]);
    const words: LyricWord[] = [];
    const re = /<(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?>([^<]*)/g;
    let m: RegExpExecArray | null;
    let prev: LyricWord | null = null;
    while ((m = re.exec(body))) {
      const raw = decodeEntities(m[4]);
      const text = raw.trim();
      if (!text) {
        if (prev && /\s/.test(raw)) prev.space = true;
        continue;
      }
      const word: LyricWord = { time: stampToSeconds(m[1], m[2], m[3]), text };
      if (prev) {
        if (/^\s/.test(raw)) prev.space = true;
        else if (/\s$/.test(prev.text)) prev.space = true;
      }
      if (/\s$/.test(raw)) word.space = true;
      words.push(word);
      prev = word;
    }
    if (!words.length) continue;
    const line = wordsToLine(lineTime, words);
    if (line.text) out.push(line);
  }
  out.sort((a, b) => a.time - b.time);
  return out.length ? out : null;
}

/**
 * Parse Apple-style TTML lyrics: `<p begin="…">` lines with `<span begin="…">`
 * per word/syllable. Word timings are kept when present.
 */
export function parseTtml(ttml: string): LyricLine[] {
  const out: LyricLine[] = [];
  const paragraph = /<p\b([^>]*)>([\s\S]*?)<\/p>/gi;
  let pm: RegExpExecArray | null;
  while ((pm = paragraph.exec(ttml))) {
    const attrs = pm[1];
    const inner = pm[2];
    const begin = attrs.match(/\bbegin\s*=\s*"([^"]*)"/i)?.[1];
    if (!begin) continue;
    const lineTime = clockToSeconds(begin);
    const words: LyricWord[] = [];
    const token = /<span\b([^>]*)>([\s\S]*?)<\/span>|([^<]+)/gi;
    let pendingSpace = false;
    let tm: RegExpExecArray | null;
    while ((tm = token.exec(inner))) {
      if (tm[1] !== undefined) {
        const sb = tm[1].match(/\bbegin\s*=\s*"([^"]*)"/i)?.[1];
        const raw = decodeEntities(tm[2].replace(/<[^>]*>/g, ' '));
        const text = raw.replace(/\s+/g, ' ').trim();
        if (!text) {
          if (/\s/.test(raw)) pendingSpace = true;
          continue;
        }
        if (words.length && (pendingSpace || /^\s/.test(raw))) {
          words[words.length - 1].space = true;
        }
        const word: LyricWord = {
          time: sb ? clockToSeconds(sb) : lineTime,
          text,
          space: /\s$/.test(raw) ? true : undefined,
        };
        words.push(word);
        pendingSpace = false;
      } else if (/\s/.test(tm[3]) && words.length) {
        pendingSpace = true;
      }
    }
    if (words.length) {
      const line = wordsToLine(lineTime, words);
      if (line.text) out.push(line);
      continue;
    }
    const text = stripTags(inner).trim();
    if (text) out.push({ time: lineTime, text });
  }
  out.sort((a, b) => a.time - b.time);
  return out;
}

/** Turn a generic lyric payload (plain, LRC, enhanced LRC or TTML) into lines. */
function parseProviderContent(raw: string): Lyrics['synced'] {
  let content = decodeEntities(raw.replace(/^\uFEFF/, '').trim());
  if (!content) return null;
  if (/\<tt(?:\s|>)/i.test(content) || content.includes('http://www.w3.org/ns/ttml')) {
    const ttml = parseTtml(content);
    return ttml.length ? ttml : null;
  }
  const enhanced = parseEnhancedLrc(content);
  const lrc = parseLrc(content);
  const lines = enhanced && enhanced.length ? enhanced : lrc;
  if (lines.length) return lines;
  // Plain text with no timing: reject provider error strings.
  if (/^</.test(content) || /\b(lyrics? (not found|unavailable)|error)\b/i.test(content)) return null;
  const plainLines = content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^\[[A-Za-z]+:.*\]$/.test(l));
  return plainLines.length ? plainLines.map((text) => ({ time: 0, text })) : null;
}

function hasWordSync(lines: LyricLine[] | null): boolean {
  return !!lines?.some((l) => !!l.words?.length);
}

function unwrapJson(raw: string): string | null {
  let value = raw.replace(/^\uFEFF/, '').trim();
  if (value.startsWith('```')) {
    value = value.split('\n').slice(1).join('\n').replace(/```\s*$/, '').trim();
  }
  if (!value) return null;
  try {
    let parsed: unknown = JSON.parse(value);
    for (let depth = 0; depth < 3; depth++) {
      if (typeof parsed === 'string') {
        const inner = parsed.trim();
        try {
          parsed = JSON.parse(inner);
          continue;
        } catch {
          return inner;
        }
      }
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        const obj = parsed as Record<string, unknown>;
        if (obj.isError === true || obj.ok === false) return null;
        if (obj.error && obj.error !== false && obj.error !== '') return null;
        const keys = ['ttml', 'ttmlContent', 'lyrics', 'lrc', 'content', 'text', 'syncedLyrics', 'plainLyrics', 'line', 'lines', 'lyric', 'data', 'result', 'response'];
        let next: unknown;
        for (const k of keys) {
          if (obj[k] !== undefined && obj[k] !== null) {
            next = obj[k];
            break;
          }
        }
        if (next === undefined) return null;
        parsed = next;
        continue;
      }
      return null;
    }
    return typeof parsed === 'string' ? parsed : null;
  } catch {
    return value;
  }
}

function normalize(s: string): string {
  return s
    .toLowerCase()
    .replace(/\s*[([][^)\]]*[)\]]\s*/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function searchTitle(title: string): string {
  const cleaned = title
    .replace(/\s*[([][^)\]]*(official|lyric|video|audio|visualizer|remaster|live|version|hd|4k|mv)[^)\]]*[)\]]/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned || title.trim();
}

function searchArtist(artist: string): string {
  return artist.replace(/\s*-\s*Topic\s*$/i, '').trim() || artist.trim();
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

// ---------------------------------------------------------------------------
// Providers (same family of sources as BitChord)
// ---------------------------------------------------------------------------

/** BetterLyrics (Apple Music TTML, often word-synced). */
async function fromBetterLyrics(title: string, artist: string, duration: number): Promise<Lyrics | null> {
  try {
    const u = new URL('https://lyrics-api.boidu.dev/getLyrics');
    u.searchParams.set('s', title);
    u.searchParams.set('a', artist);
    if (duration > 0) u.searchParams.set('d', String(Math.round(duration)));
    const res = await fetchWithTimeout(u.toString(), { headers: PROVIDER_HEADERS });
    if (!res.ok) return null;
    const raw = await res.text();
    const content = unwrapJson(raw);
    if (!content) return null;
    const lines = parseProviderContent(content);
    if (!lines?.length) return null;
    return { synced: lines, plain: null, source: 'BetterLyrics', wordSync: hasWordSync(lines) };
  } catch {
    return null;
  }
}

/** LyricsPlus (YouLy+ backend): word/syllable timing. Multiple mirrors. */
async function fromLyricsPlus(title: string, artist: string, duration: number): Promise<Lyrics | null> {
  const mirrors = [
    'https://lyricsplus.binimum.org',
    'https://lyricsplus.prjktla.my.id',
    'https://lyricsplus.atomix.one',
    'https://lyricsplus.prjktla.workers.dev',
  ];
  const attempts = mirrors.map(async (host) => {
    const u = new URL(`${host}/v2/lyrics/get`);
    u.searchParams.set('title', title);
    u.searchParams.set('artist', artist);
    if (duration > 0) u.searchParams.set('duration', String(Math.round(duration)));
    const res = await fetchWithTimeout(u.toString(), { headers: PROVIDER_HEADERS }, 5000);
    if (!res.ok) return null;
    const json = (await res.json()) as {
      lyrics?: { time?: number; duration?: number; text?: string; syllabus?: { time?: number; duration?: number; text?: string }[] }[];
    };
    const rows = Array.isArray(json.lyrics) ? json.lyrics : [];
    const lines: LyricLine[] = [];
    for (const row of rows) {
      const start = typeof row.time === 'number' ? row.time / 1000 : 0;
      const syl = Array.isArray(row.syllabus) ? row.syllabus : [];
      const words: LyricWord[] = syl
        .map((s) => {
          const raw = s.text ?? '';
          return {
            time: typeof s.time === 'number' ? s.time / 1000 : start,
            text: raw.trim(),
            space: /\s$/.test(raw) ? true : undefined,
          };
        })
        .filter((w) => w.text.length > 0);
      if (words.length) {
        const line = wordsToLine(start, words);
        if (line.text) lines.push(line);
      } else if (row.text?.trim()) {
        lines.push({ time: start, text: row.text.trim() });
      }
    }
    lines.sort((a, b) => a.time - b.time);
    return lines.length ? lines : null;
  });
  const settled = await Promise.allSettled(attempts);
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value?.length) {
      return { synced: r.value, plain: null, source: 'LyricsPlus', wordSync: hasWordSync(r.value) };
    }
  }
  return null;
}

/** Unison: contributed lyrics in TTML, enhanced LRC or plain text. */
async function fromUnison(title: string, artist: string, duration: number): Promise<Lyrics | null> {
  try {
    const u = new URL('https://unison.boidu.dev/lyrics');
    u.searchParams.set('song', title);
    u.searchParams.set('artist', artist);
    if (duration > 0) u.searchParams.set('duration', String(Math.round(duration)));
    const res = await fetchWithTimeout(u.toString(), { headers: PROVIDER_HEADERS });
    if (!res.ok) return null;
    const json = (await res.json()) as {
      success?: boolean;
      data?: { lyrics?: string; format?: string; syncType?: string };
    };
    const data = json.data;
    const text = data?.lyrics?.trim();
    if (!json.success || !text) return null;
    if ((data?.syncType ?? '').toLowerCase() === 'plain') {
      const plainLines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
      return plainLines.length ? { synced: null, plain: plainLines.join('\n'), source: 'Unison' } : null;
    }
    const lines =
      (data?.format ?? '').toLowerCase() === 'ttml'
        ? parseTtml(text)
        : parseEnhancedLrc(text) ?? parseLrc(text);
    if (!lines.length) return null;
    return { synced: lines, plain: null, source: 'Unison', wordSync: hasWordSync(lines) };
  } catch {
    return null;
  }
}

/** LRCLIB: exact signature lookup, then fuzzy search. Line-synced. */
async function fromLrclib(title: string, artist: string, duration: number): Promise<Lyrics | null> {
  const headers = { 'Lrclib-Client': CLIENT_HEADER, Accept: 'application/json' };
  if (duration > 0) {
    try {
      const u = new URL('https://lrclib.net/api/get');
      u.searchParams.set('track_name', title);
      u.searchParams.set('artist_name', artist);
      u.searchParams.set('duration', String(Math.round(duration)));
      const res = await fetchWithTimeout(u.toString(), { headers });
      if (res.ok) {
        const rec = (await res.json()) as RawRecord;
        if (rec?.syncedLyrics) {
          const lines = parseLrc(rec.syncedLyrics);
          if (lines.length) return { synced: lines, plain: rec.plainLyrics ?? null, source: 'LRCLIB' };
        }
        if (rec?.plainLyrics) return { synced: null, plain: rec.plainLyrics, source: 'LRCLIB' };
      }
    } catch {
      /* fall through to search */
    }
  }
  try {
    const u = new URL('https://lrclib.net/api/search');
    u.searchParams.set('q', `${title} ${artist}`.trim());
    const res = await fetchWithTimeout(u.toString(), { headers });
    if (!res.ok) return null;
    const records = (await res.json()) as RawRecord[];
    const best = pickBest(Array.isArray(records) ? records : [], title, artist, duration);
    if (!best) return null;
    const synced = best.syncedLyrics ? parseLrc(best.syncedLyrics) : [];
    if (synced.length) return { synced, plain: best.plainLyrics ?? null, source: 'LRCLIB' };
    return best.plainLyrics ? { synced: null, plain: best.plainLyrics, source: 'LRCLIB' } : null;
  } catch {
    return null;
  }
}

/**
 * Plain-text fallback.
 *
 * lyrics.ovh is free and keyless but returns unsynchronised lyrics only, so it
 * is used strictly when the synced sources have nothing. The UI labels it as
 * unsynced rather than pretending it scrolls in time.
 */
async function fetchPlainFallback(title: string, artist: string): Promise<Lyrics | null> {
  try {
    const url =
      'https://api.lyrics.ovh/v1/' + encodeURIComponent(artist) + '/' + encodeURIComponent(title);
    const res = await fetchWithTimeout(url, { headers: { Accept: 'application/json' } });
    if (!res.ok) return null;
    const data = (await res.json()) as { lyrics?: string };
    const text = (data.lyrics ?? '').replace(/\r/g, '').replace(/\n{3,}/g, '\n\n').trim();
    if (!text) return null;
    return { synced: null, plain: text, source: 'lyrics.ovh' };
  } catch {
    return null;
  }
}

export async function fetchLyrics(
  title: string,
  artist: string,
  duration?: number,
): Promise<Lyrics | null> {
  const t = searchTitle(title);
  const a = searchArtist(artist);
  const d = duration && duration > 0 ? duration : 0;

  // Ask every source at once, then take the first hit by BitChord's priority:
  // word-synced providers first, then line-synced ones.
  const [better, plus, unison, lrclib] = await Promise.all([
    fromBetterLyrics(t, a, d).catch(() => null),
    fromLyricsPlus(t, a, d).catch(() => null),
    fromUnison(t, a, d).catch(() => null),
    fromLrclib(t, a, d).catch(() => null),
  ]);

  for (const hit of [better, plus, unison, lrclib]) {
    if (hit?.synced?.length) return hit;
  }
  for (const hit of [better, plus, unison, lrclib]) {
    if (hit?.plain) return hit;
  }
  return fetchPlainFallback(t, a);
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
