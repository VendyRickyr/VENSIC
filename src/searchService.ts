import type { Track } from './api/audius';

export type SearchAlbum = {
  id: string;
  title: string;
  artist: string;
  year: number;
  artwork: string | null;
  trackCount: number;
};

export type SearchArtist = {
  id: string;
  name: string;
  avatar: string | null;
  listeners: number;
  following: boolean;
};

export type SearchPlaylist = {
  id: string;
  title: string;
  owner: string;
  trackCount: number;
  artwork: string | null;
};

export type SearchPodcast = {
  id: string;
  title: string;
  author: string;
  artwork: string | null;
};

export type SearchCategory = {
  id: string;
  label: string;
  color: string;
  artwork: string | null;
};

const ART = (seed: string) => `https://picsum.photos/seed/${encodeURIComponent(seed)}/200`;

export const MOCK_ALBUMS: SearchAlbum[] = [
  { id: 'al1', title: 'Midnight Echoes', artist: 'Nova Lane', year: 2024, artwork: ART('album1'), trackCount: 12 },
  { id: 'al2', title: 'Neon Skies', artist: 'The Parallels', year: 2023, artwork: ART('album2'), trackCount: 10 },
  { id: 'al3', title: 'Quiet Hours', artist: 'Mira Sol', year: 2025, artwork: ART('album3'), trackCount: 8 },
];

export const MOCK_ARTISTS: SearchArtist[] = [
  { id: 'counterlast', name: 'Counterlast', avatar: ART('counterlast-avatar'), listeners: 1240000, following: false },
  { id: 'ar1', name: 'Nova Lane', avatar: ART('artist1'), listeners: 1240000, following: false },
  { id: 'ar2', name: 'The Parallels', avatar: ART('artist2'), listeners: 890000, following: true },
  { id: 'ar3', name: 'Mira Sol', avatar: ART('artist3'), listeners: 560000, following: false },
];

export const MOCK_PLAYLISTS: SearchPlaylist[] = [
  { id: 'pl1', title: 'Chill Vibes', owner: 'VENSIC', trackCount: 42, artwork: ART('playlist1') },
  { id: 'pl2', title: 'Workout Mix', owner: 'VENSIC', trackCount: 30, artwork: ART('playlist2') },
];

export const MOCK_PODCASTS: SearchPodcast[] = [
  { id: 'pc1', title: 'Music Stories', author: 'VENSIC', artwork: ART('podcast1') },
];

export type SearchChannel = {
  id: string;
  title: string;
  thumbnail: string | null;
  subscriberCount: number;
};

export const MOCK_CHANNELS: SearchChannel[] = [
  { id: 'UCcounterlast', title: 'Counterlast', thumbnail: ART('counterlast-avatar'), subscriberCount: 12400 },
  { id: 'UCcounterlasttopic', title: 'Counterlast - Topic', thumbnail: ART('counterlast-avatar'), subscriberCount: 5600 },
];

export const MOCK_TRACKS: Track[] = [
  {
    id: 'ct-red-zone',
    title: 'Red Zone',
    artist: 'Counterlast',
    artistHandle: 'counterlast',
    artwork: ART('ct1'),
    duration: 214,
    genre: 'Rock',
    playCount: 1200000,
    favoriteCount: 42000,
    permalink: '',
    streamUrl: '',
    bpm: 128,
    mood: null,
    isPreview: false,
    isDownloadable: false,
    license: null,
    releaseDate: '',
    tags: [],
  } as any,
  {
    id: 'ct-hide-your-face',
    title: 'Hide Your Face',
    artist: 'Counterlast feat. Aldo Dgp',
    artistHandle: 'counterlast',
    artwork: ART('ct2'),
    duration: 198,
    genre: 'Rock',
    playCount: 980000,
    favoriteCount: 31000,
    permalink: '',
    streamUrl: '',
    bpm: 132,
    mood: null,
    isPreview: false,
    isDownloadable: false,
    license: null,
    releaseDate: '',
    tags: [],
  } as any,
];

export const CATEGORIES: SearchCategory[] = [
  { id: 'pop', label: 'Pop', color: '#E91E63', artwork: ART('cat-pop') },
  { id: 'hiphop', label: 'Hip-Hop', color: '#9C27B0', artwork: ART('cat-hiphop') },
  { id: 'rock', label: 'Rock', color: '#F44336', artwork: ART('cat-rock') },
  { id: 'electronic', label: 'Electronic', color: '#2196F3', artwork: ART('cat-electronic') },
  { id: 'jazz', label: 'Jazz', color: '#FF9800', artwork: ART('cat-jazz') },
  { id: 'classical', label: 'Classical', color: '#795548', artwork: ART('cat-classical') },
  { id: 'rnb', label: 'R&B', color: '#4CAF50', artwork: ART('cat-rnb') },
  { id: 'indie', label: 'Indie', color: '#607D8B', artwork: ART('cat-indie') },
];

export const TRENDING_KEYWORDS = [
  'Top Hits 2025',
  'Chill Mix',
  'Workout',
  'Lofi Beats',
  'Jazz Night',
  'Acoustic',
];

const norm = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, '');

export function matchText(text: string, q: string): boolean {
  return norm(text).includes(norm(q));
}

export function searchMockTracks(tracks: Track[], q: string): Track[] {
  if (!q.trim()) return [];
  return tracks.filter((t) => matchText(t.title, q) || matchText(t.artist, q));
}

export function searchAlbums(q: string): SearchAlbum[] {
  if (!q.trim()) return [];
  return MOCK_ALBUMS.filter((a) => matchText(a.title, q) || matchText(a.artist, q));
}

export function searchArtists(q: string): SearchArtist[] {
  if (!q.trim()) return [];
  return MOCK_ARTISTS.filter((a) => matchText(a.name, q));
}

export function searchPlaylists(q: string): SearchPlaylist[] {
  if (!q.trim()) return [];
  return MOCK_PLAYLISTS.filter((p) => matchText(p.title, q) || matchText(p.owner, q));
}

export function searchPodcasts(q: string): SearchPodcast[] {
  if (!q.trim()) return [];
  return MOCK_PODCASTS.filter((p) => matchText(p.title, q) || matchText(p.author, q));
}

export function searchChannels(q: string): SearchChannel[] {
  if (!q.trim()) return [];
  return MOCK_CHANNELS.filter((c) => matchText(c.title, q));
}

export function suggest(q: string, tracks: Track[]): string[] {
  if (!q.trim()) return [];
  const set = new Set<string>();
  tracks.forEach((t) => {
    if (matchText(t.title, q)) set.add(t.title);
    if (matchText(t.artist, q)) set.add(t.artist);
  });
  MOCK_ALBUMS.forEach((a) => { if (matchText(a.title, q)) set.add(a.title); });
  MOCK_ARTISTS.forEach((a) => { if (matchText(a.name, q)) set.add(a.name); });
  return Array.from(set).slice(0, 8);
}

export function highlightMatch(text: string, q: string): { text: string; bold: boolean }[] {
  if (!q.trim()) return [{ text, bold: false }];
  const nq = norm(q);
  const nt = norm(text);
  const idx = nt.indexOf(nq);
  if (idx === -1) return [{ text, bold: false }];
  const before = text.slice(0, idx);
  const match = text.slice(idx, idx + q.length);
  const after = text.slice(idx + q.length);
  const parts: { text: string; bold: boolean }[] = [];
  if (before) parts.push({ text: before, bold: false });
  parts.push({ text: match, bold: true });
  if (after) parts.push({ text: after, bold: false });
  return parts;
}

export function searchVariations(q: string): string[] {
  const v = [q];
  const noSpace = q.replace(/\s+/g, '');
  if (noSpace && noSpace !== q) v.push(noSpace);
  v.push(q + ' band');
  v.push(q.trim());
  return Array.from(new Set(v.filter(Boolean)));
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const seen = new Set<string>();
  const out: T[] = [];
  for (const it of items) {
    if (seen.has(it.id)) continue;
    seen.add(it.id);
    out.push(it);
  }
  return out;
}

export function searchMockTracksAll(tracks: Track[], q: string): Track[] {
  const out: Track[] = [];
  for (const v of searchVariations(q)) out.push(...searchMockTracks(tracks, v));
  return dedupeById(out);
}

export function searchAlbumsAll(q: string): SearchAlbum[] {
  const out: SearchAlbum[] = [];
  for (const v of searchVariations(q)) out.push(...searchAlbums(v));
  return dedupeById(out);
}

export function searchArtistsAll(q: string): SearchArtist[] {
  const out: SearchArtist[] = [];
  for (const v of searchVariations(q)) out.push(...searchArtists(v));
  return dedupeById(out);
}

export function searchPlaylistsAll(q: string): SearchPlaylist[] {
  const out: SearchPlaylist[] = [];
  for (const v of searchVariations(q)) out.push(...searchPlaylists(v));
  return dedupeById(out);
}

export function searchPodcastsAll(q: string): SearchPodcast[] {
  const out: SearchPodcast[] = [];
  for (const v of searchVariations(q)) out.push(...searchPodcasts(v));
  return dedupeById(out);
}

export function searchChannelsAll(q: string): SearchChannel[] {
  const out: SearchChannel[] = [];
  for (const v of searchVariations(q)) out.push(...searchChannels(v));
  return dedupeById(out);
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let cur = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = cur;
  }
  return prev[b.length];
}

export function didYouMean(q: string, candidates: string[]): string | null {
  const nq = norm(q);
  if (!nq) return null;
  let best: string | null = null;
  let bestDist = 3;
  for (const c of candidates) {
    const d = levenshtein(nq, norm(c));
    if (d > 0 && d <= 2 && d < bestDist) {
      bestDist = d;
      best = c;
    }
  }
  return best;
}

export const FILTER_CHIPS = ['Semua', 'Lagu', 'Album', 'Artis', 'Playlist', 'Video', 'Podcast', 'Perpustakaan saya'] as const;
export type FilterChip = (typeof FILTER_CHIPS)[number];
