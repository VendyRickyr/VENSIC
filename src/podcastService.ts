import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PodcastShow, PodcastEpisode } from './api/podcast';
const DISTILLATION_COVER = require('../assets/distillation-cover.jpg');

const ART = (seed: string) => `https://picsum.photos/seed/${encodeURIComponent(seed)}/400`;
const AUDIO = (n: number) => `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-${n}.mp3`;

export type PodcastCategory = {
  id: string;
  label: string;
  color: string;
};

export const PODCAST_CATEGORIES: PodcastCategory[] = [
  { id: 'komedi', label: 'Komedi', color: '#FF6B35' },
  { id: 'sejarah', label: 'Sejarah', color: '#8B5CF6' },
  { id: 'olahraga', label: 'Olahraga', color: '#10B981' },
  { id: 'sains', label: 'Sains & Teknologi', color: '#3B82F6' },
  { id: 'truecrime', label: 'True Crime', color: '#EF4444' },
  { id: 'bisnis', label: 'Bisnis', color: '#F59E0B' },
  { id: 'musik', label: 'Musik', color: '#EC4899' },
  { id: 'horor', label: 'Horor', color: '#6B7280' },
];

export type PodcastShowDetail = PodcastShow & {
  category: string;
  description: string;
  isNew: boolean;
};

const SHOW_NAMES: Record<string, string[]> = {
  komedi: ['Ngobrol Santai', 'Ketawa Pagi', 'Stand Up Cerita', 'Becanda Serius'],
  sejarah: ['Jejak Nusantara', 'Kisah Tempo Dulu', 'Arsip Waktu', 'Perang & Damai'],
  olahraga: ['Arena Kita', 'Bola & Cerita', 'Lari Pagi', 'Ring Side'],
  sains: ['Ruang Antariksa', 'Kode & Kopi', 'Masa Depan', 'Lab Terbuka'],
  truecrime: ['Berkas Gelap', 'Jejak Hilang', 'Kasus Terbuka', 'Malam Sunyi'],
  bisnis: ['Modal Cerita', 'Startup Lokal', 'Uang & Usaha', 'Pasar Pagi'],
  musik: ['Distillation Podcast', 'Panggung Kecil', 'Di Balik Lagu', 'Scene Lokal'],
  horor: ['Cerita Tengah Malam', 'Rumah Kosong', 'Suara dari Jauh', 'Jangan Menoleh'],
};

const SHOWS: PodcastShowDetail[] = Object.entries(SHOW_NAMES).flatMap(([cat, names]) =>
  names.map((title, i) => {
    const id = `ps-${cat}-${i + 1}`;
    const isDistillation = title === 'Distillation Podcast';
    return {
      id,
      title,
      author: isDistillation ? 'Distillation Records' : `${title} Studio`,
      artwork: isDistillation ? DISTILLATION_COVER : ART(`pod-${cat}-${i}`),
      feedUrl: null,
      episodeCount: 3,
      genre: PODCAST_CATEGORIES.find((c) => c.id === cat)?.label ?? cat,
      category: cat,
      description: isDistillation
        ? 'Acara dari Distillation Records, label independen dari Temanggung, Jawa Tengah. Fokus pada hardcore, punk, dan scene lokal.'
        : `Acara ${title} membahas topik ${cat} dengan sudut pandang segar dan mudah dicerna.`,
      isNew: i === 0,
    };
  }),
);

function makeEpisodes(show: PodcastShowDetail): PodcastEpisode[] {
  if (show.title === 'Distillation Podcast') {
    const titles = [
      'Hardcore dari Temanggung',
      'Punk dan Scene Lokal',
      'DIY: Rilis Sendiri',
    ];
    const descs = [
      'Episode pertama membahas akar hardcore di Temanggung dan band-band lokal.',
      'Diskusi scene punk, venue, dan komunitas di Jawa Tengah.',
      'Cara merilis musik sendiri dengan modal minimal.',
    ];
    const videoUrl = 'https://www.w3schools.com/html/mov_bbb.mp4';
    return titles.map((t, i) => ({
      id: `${show.id}-ep${i + 1}`,
      title: `${show.title} — ${t}`,
      description: descs[i],
      audioUrl: AUDIO(i + 1),
      duration: 900 + i * 240,
      publishedAt: Date.now() - i * 86400000,
      artwork: show.artwork,
      showTitle: show.title,
      showId: show.id,
      hasVideo: true,
      videoSources: [{ kind: 'mp4', url: videoUrl, width: 640, height: 360 }],
      downloadSizes: { audio: 12 + i * 3, video: 85 + i * 12 },
    }));
  }
  const days = [0, 1, 3];
  return days.map((d, i) => ({
    id: `${show.id}-ep${i + 1}`,
    title: `${show.title} — Episode ${i + 1}`,
    description: `Ini adalah deskripsi lengkap episode ${i + 1} dari ${show.title}. Membahas topik menarik bersama host dan tamu spesial. Cocok untuk didengarkan kapan saja.`,
    audioUrl: AUDIO(((i + show.id.length) % 17) + 1),
    duration: 900 + i * 180,
    publishedAt: Date.now() - d * 86400000,
    artwork: show.artwork,
    showTitle: show.title,
    showId: show.id,
    hasVideo: false,
    videoSources: [],
  }));
}

const EPISODES: Record<string, PodcastEpisode[]> = {};
for (const s of SHOWS) EPISODES[s.id] = makeEpisodes(s);

export function getPodcastShows(): PodcastShowDetail[] {
  return SHOWS;
}

export function getPodcastShow(id: string): PodcastShowDetail | null {
  return SHOWS.find((s) => s.id === id) ?? null;
}

export function getPodcastEpisodes(showId: string): PodcastEpisode[] {
  return EPISODES[showId] ?? [];
}

export function getPodcastEpisode(id: string): PodcastEpisode | null {
  for (const eps of Object.values(EPISODES)) {
    const found = eps.find((e) => e.id === id);
    if (found) return found;
  }
  return null;
}

export function getAllPodcastEpisodes(): PodcastEpisode[] {
  return Object.values(EPISODES).flat();
}

export function formatPodcastDate(ts: number): string {
  const days = Math.floor((Date.now() - ts) / 86400000);
  if (days <= 0) return 'Hari ini';
  if (days === 1) return 'Kemarin';
  if (days < 30) return `${days} hari lalu`;
  const d = new Date(ts);
  return `${d.getDate()} ${['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'][d.getMonth()]}`;
}

// ---------- storage ----------
const K_FOLLOWED = 'vensic.podcast.followed.v1';
const K_BOOKMARKS = 'vensic.podcast.bookmarks.v1';
const K_DOWNLOADS = 'vensic.podcast.downloads.v1';
const K_PROGRESS = 'vensic.podcast.progress.v1';
const K_COMPLETED = 'vensic.podcast.completed.v1';

async function readSet(key: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return new Set<string>(raw ? JSON.parse(raw) : []);
  } catch {
    return new Set();
  }
}

async function writeSet(key: string, set: Set<string>) {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(Array.from(set)));
  } catch {}
}

async function readMap(key: string): Promise<Record<string, number>> {
  try {
    const raw = await AsyncStorage.getItem(key);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

export async function getFollowedShowsIds(): Promise<string[]> {
  return Array.from(await readSet(K_FOLLOWED));
}

export async function isFollowingShow(id: string): Promise<boolean> {
  return (await readSet(K_FOLLOWED)).has(id);
}

export async function followShow(id: string, followed: boolean): Promise<void> {
  const set = await readSet(K_FOLLOWED);
  if (followed) set.add(id);
  else set.delete(id);
  await writeSet(K_FOLLOWED, set);
}

export async function getBookmarkedEpisodeIds(): Promise<string[]> {
  return Array.from(await readSet(K_BOOKMARKS));
}

export async function isBookmarkedEpisode(id: string): Promise<boolean> {
  return (await readSet(K_BOOKMARKS)).has(id);
}

export async function toggleBookmarkEpisode(id: string): Promise<boolean> {
  const set = await readSet(K_BOOKMARKS);
  if (set.has(id)) {
    set.delete(id);
    await writeSet(K_BOOKMARKS, set);
    return false;
  }
  set.add(id);
  await writeSet(K_BOOKMARKS, set);
  return true;
}

export async function getDownloadedEpisodeIds(): Promise<string[]> {
  return Array.from(await readSet(K_DOWNLOADS));
}

export async function isDownloadedEpisode(id: string): Promise<boolean> {
  return (await readSet(K_DOWNLOADS)).has(id);
}

export async function toggleDownloadEpisode(id: string): Promise<boolean> {
  const set = await readSet(K_DOWNLOADS);
  if (set.has(id)) {
    set.delete(id);
    await writeSet(K_DOWNLOADS, set);
    return false;
  }
  set.add(id);
  await writeSet(K_DOWNLOADS, set);
  return true;
}

export async function getEpisodeProgress(id: string): Promise<number> {
  const m = await readMap(K_PROGRESS);
  return m[id] ?? 0;
}

export async function setEpisodeProgress(id: string, seconds: number): Promise<void> {
  const m = await readMap(K_PROGRESS);
  m[id] = seconds;
  try {
    await AsyncStorage.setItem(K_PROGRESS, JSON.stringify(m));
  } catch {}
}

export async function getCompletedEpisodeIds(): Promise<string[]> {
  return Array.from(await readSet(K_COMPLETED));
}

export async function isCompletedEpisode(id: string): Promise<boolean> {
  return (await readSet(K_COMPLETED)).has(id);
}

export async function markCompletedEpisode(id: string, completed: boolean): Promise<void> {
  const set = await readSet(K_COMPLETED);
  if (completed) set.add(id);
  else set.delete(id);
  await writeSet(K_COMPLETED, set);
}
