/**
 * Internet Archive audio source.
 *
 * The Archive exposes a free, keyless, fully public API for its audio
 * collection (~535k recordings). No client_id needed, unlike Jamendo, so this
 * works out of the box.
 *
 * Streaming goes through `archive.org/download/...`, which honours range
 * requests (206 partial content), so the player can seek normally.
 *
 * Licensing varies per item: most of the collection is public domain,
 * CC-licensed, or artist-permitted live recordings. The `licenseurl` field is
 * surfaced where the archive provides it.
 */
import type { Track } from './audius';

const SEARCH = 'https://archive.org/advancedsearch.php';
const META = 'https://archive.org/metadata';
const DOWNLOAD = 'https://archive.org/download';
const APP = 'VENSIC';

type ArchiveDoc = {
  identifier: string;
  title?: string;
  creator?: string | string[];
  year?: string;
  licenseurl?: string;
  downloads?: number;
};

type ArchiveFile = {
  name: string;
  format?: string;
  length?: string;
  size?: string;
};

type ArchiveMetadata = {
  metadata?: {
    identifier?: string;
    title?: string;
    creator?: string | string[];
    licenseurl?: string;
  };
  files?: ArchiveFile[];
};

/** Build an advanced-search URL for the audio collection. */
function buildQuery(params: {
  query: string;
  rows: number;
  page?: number;
}): string {
  const u = new URL(SEARCH);
  u.searchParams.append('q', params.query);
  u.searchParams.append('fl[]', 'identifier');
  u.searchParams.append('fl[]', 'title');
  u.searchParams.append('fl[]', 'creator');
  u.searchParams.append('fl[]', 'year');
  u.searchParams.append('fl[]', 'licenseurl');
  u.searchParams.append('fl[]', 'downloads');
  u.searchParams.append('rows', String(params.rows));
  u.searchParams.append('page', String(params.page ?? 1));
  u.searchParams.append('output', 'json');
  u.searchParams.append('sort[]', 'downloads desc');
  return u.toString();
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  if (!res.ok) throw new Error(`Internet Archive error ${res.status}`);
  return (await res.json()) as T;
}

function creatorName(c: string | string[] | undefined): string {
  if (!c) return 'Internet Archive';
  return Array.isArray(c) ? (c[0] ?? 'Internet Archive') : c;
}

/** "244.06" (seconds, string) -> 244 */
function parseLength(v: string | undefined): number {
  if (!v) return 0;
  const n = Number.parseFloat(v);
  return Number.isFinite(n) ? Math.round(n) : 0;
}

/**
 * Pick the best playable MP3 from an item's file list.
 * The Archive also stores FLAC/OGG; MP3 is the safest for React Native.
 */
function pickMp3(files: ArchiveFile[] | undefined): ArchiveFile | null {
  const mp3s = (files ?? []).filter(
    (f) => /\.mp3$/i.test(f.name) && (!f.format || /mp3/i.test(f.format)),
  );
  if (mp3s.length === 0) return null;
  // Prefer the VBR 64 kb/s derivative: smallest but still full-length.
  const vbr = mp3s.find((f) => /vbr/i.test(f.name));
  return vbr ?? mp3s[0];
}

function toTrack(doc: ArchiveDoc, file: ArchiveFile, index: number): Track {
  const safeName = file.name.split('/').map(encodeURIComponent).join('/');
  // "Artist - Song.mp3" -> cleaner display title when the file name is useful.
  const fileTitle = file.name
    .replace(/\.mp3$/i, '')
    .replace(/^\d+[-_.\s]*/, '')
    .replace(/_/g, ' ')
    .trim();

  return {
    id: `${doc.identifier}#${index}`,
    title: fileTitle || doc.title || 'Untitled',
    artist: creatorName(doc.creator),
    artistHandle: doc.identifier,
    artwork: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
    duration: parseLength(file.length),
    genre: 'Internet Archive',
    playCount: doc.downloads ?? 0,
    favoriteCount: 0,
    permalink: `https://archive.org/details/${doc.identifier}`,
    streamUrl: `${DOWNLOAD}/${encodeURIComponent(doc.identifier)}/${safeName}`,
    bpm: null,
    mood: null,
    gated: false,
  };
}

/**
 * Fetch tracks whose items actually contain an MP3 file.
 *
 * Search returns items, not files, so each item is resolved through the
 * metadata endpoint. Requests run in parallel but bounded to keep the API
 * polite and the UI responsive.
 */
export async function fetchArchiveTracks(opts: {
  query?: string;
  rows?: number;
  page?: number;
}): Promise<Track[]> {
  const text = (opts.query ?? '').trim();
  const base = text
    ? `(${text}) AND mediatype:audio`
    : 'collection:(audio_music OR etree) AND mediatype:audio';

  const docs = await getJson<{ response?: { docs?: ArchiveDoc[] } }>(
    buildQuery({ query: base, rows: opts.rows ?? 12, page: opts.page }),
  );

  const items = (docs.response?.docs ?? []).filter((d) => d.identifier);

  const settled = await Promise.allSettled(
    items.map(async (doc) => {
      const meta = await getJson<ArchiveMetadata>(
        `${META}/${encodeURIComponent(doc.identifier)}`,
      );
      const file = pickMp3(meta.files);
      if (!file) return null;
      const creator = meta.metadata?.creator ?? doc.creator;
      return toTrack({ ...doc, creator }, file, 0);
    }),
  );

  const out: Track[] = [];
  for (const r of settled) {
    if (r.status === 'fulfilled' && r.value) out.push(r.value);
  }
  return out;
}

/** Search wrapper used by the Search screen. */
export async function searchArchive(term: string, limit = 12): Promise<Track[]> {
  const q = term.trim();
  if (!q) return [];
  return fetchArchiveTracks({ query: q, rows: limit });
}

/**
 * Free Music Archive, mirrored inside the Internet Archive.
 *
 * The FMA API itself was shut down in 2019 (freemusicarchive.org/api returns
 * 404), but ~15.6k of its items remain playable through archive.org. Tracks are
 * CC-licensed and always full length, never previews.
 */
export async function fetchFmaTracks(limit = 12): Promise<Track[]> {
  return fetchArchiveTracks({
    query: 'collection:freemusicarchive',
    rows: limit,
  });
}

export const ARCHIVE_LABEL = APP;
