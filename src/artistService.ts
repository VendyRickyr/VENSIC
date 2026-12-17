import type { Track } from './api/audius';

export type ArtistProfile = {
  id: string;
  name: string;
  avatar: string | null;
  cover: string | null;
  verified: boolean;
  monthlyListeners: number;
  bio: string;
  origin: string;
  formedYear: number;
  latestRelease: { id: string; title: string; type: 'Single' | 'Album' | 'EP'; year: number; artwork: string | null } | null;
  topTracks: Track[];
  discography: { id: string; title: string; type: 'Album' | 'Single' | 'EP'; year: number; artwork: string | null }[];
  videos: { id: string; title: string; thumbnail: string | null; views: number }[];
  similar: { id: string; name: string; avatar: string | null }[];
  playlists: { id: string; title: string; owner: string; artwork: string | null; trackCount: number }[];
};

const ART = (seed: string) => `https://picsum.photos/seed/${encodeURIComponent(seed)}/400`;

const MOCK: Record<string, ArtistProfile> = {
  'counterlast': {
    id: 'counterlast',
    name: 'Counterlast',
    avatar: ART('counterlast-avatar'),
    cover: ART('counterlast-cover'),
    verified: true,
    monthlyListeners: 1240000,
    bio: 'Counterlast adalah band asal Temanggung, Indonesia, yang terbentuk pada 2023. Mereka memadukan rock alternatif dengan nuansa elektronik modern. Karya mereka dikenal enerjik dan emosional.',
    origin: 'Temanggung, Indonesia',
    formedYear: 2023,
    latestRelease: { id: 'rl1', title: 'Hide Your Face', type: 'Single', year: 2024, artwork: ART('release-hide') },
    topTracks: [
      { id: 'ct1', title: 'Red Zone', artist: 'Counterlast', artistHandle: 'counterlast', artwork: ART('ct1'), duration: 214, genre: 'Rock', playCount: 1200000, favoriteCount: 42000, permalink: '', streamUrl: '', bpm: 128, mood: null, isPreview: false, isDownloadable: false, license: null, releaseDate: '', tags: [] } as any,
      { id: 'ct2', title: 'Hide Your Face', artist: 'Counterlast', artistHandle: 'counterlast', artwork: ART('ct2'), duration: 198, genre: 'Rock', playCount: 980000, favoriteCount: 31000, permalink: '', streamUrl: '', bpm: 132, mood: null, isPreview: false, isDownloadable: false, license: null, releaseDate: '', tags: [] } as any,
    ],
    discography: [
      { id: 'd1', title: 'Hide Your Face', type: 'Single', year: 2024, artwork: ART('d1') },
      { id: 'd2', title: 'Midnight Static', type: 'EP', year: 2023, artwork: ART('d2') },
    ],
    videos: [
      { id: 'v1', title: 'Red Zone (Official Video)', thumbnail: ART('v1'), views: 540000 },
    ],
    similar: [
      { id: 'sim1', name: 'Nova Lane', avatar: ART('sim1') },
      { id: 'sim2', name: 'The Parallels', avatar: ART('sim2') },
    ],
    playlists: [
      { id: 'pl1', title: 'Chill Vibes', owner: 'VENSIC', artwork: ART('pl1'), trackCount: 42 },
    ],
  },
};

export function getArtist(id: string): ArtistProfile | null {
  return MOCK[id] ?? null;
}

export function followArtist(id: string, followed: boolean) {
  try {
    const raw = localStorage.getItem('vensic.followedArtists');
    const set = new Set<string>(raw ? JSON.parse(raw) : []);
    if (followed) set.add(id); else set.delete(id);
    localStorage.setItem('vensic.followedArtists', JSON.stringify(Array.from(set)));
  } catch {}
}

export function isFollowing(id: string): boolean {
  try {
    const raw = localStorage.getItem('vensic.followedArtists');
    const set = new Set<string>(raw ? JSON.parse(raw) : []);
    return set.has(id);
  } catch {
    return false;
  }
}