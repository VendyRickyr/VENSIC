import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';
import type { Track } from './api/audius';

const INDEX_KEY = 'vensic.offline.v1';

export type OfflineEntry = {
  id: string;
  uri: string;
  title: string;
  artist: string;
  artwork: string | null;
  duration: number;
  bytes: number;
  savedAt: number;
};

const dir = () => new Directory(Paths.document, 'offline');

function ensureDir() {
  const d = dir();
  if (!d.exists) d.create({ intermediates: true });
  return d;
}

function safeName(id: string): string {
  return id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 60) || `track_${Date.now()}`;
}

export async function listOffline(): Promise<Record<string, OfflineEntry>> {
  try {
    const raw = await AsyncStorage.getItem(INDEX_KEY);
    return raw ? (JSON.parse(raw) as Record<string, OfflineEntry>) : {};
  } catch {
    return {};
  }
}

async function writeIndex(index: Record<string, OfflineEntry>) {
  await AsyncStorage.setItem(INDEX_KEY, JSON.stringify(index));
}

/**
 * Download a track for offline playback.
 * Audius explicitly allows downloads for tracks that expose a download URL, so
 * this stays within the source's terms.
 */
export async function saveOffline(track: Track): Promise<OfflineEntry> {
  const folder = ensureDir();
  const name = `${safeName(track.id)}.mp3`;
  const target = new File(folder, name);

  if (!target.exists) {
    await File.downloadFileAsync(track.streamUrl, target);
  }

  const entry: OfflineEntry = {
    id: track.id,
    uri: target.uri,
    title: track.title,
    artist: track.artist,
    artwork: track.artwork,
    duration: track.duration,
    bytes: target.size ?? 0,
    savedAt: Date.now(),
  };

  const index = await listOffline();
  index[track.id] = entry;
  await writeIndex(index);
  return entry;
}

export async function removeOffline(id: string): Promise<void> {
  const index = await listOffline();
  const entry = index[id];
  if (entry) {
    try {
      const f = new File(entry.uri);
      if (f.exists) f.delete();
    } catch {
      /* file already gone */
    }
    delete index[id];
    await writeIndex(index);
  }
}

export async function clearOffline(): Promise<void> {
  try {
    const d = dir();
    if (d.exists) d.delete();
  } catch {
    /* ignore */
  }
  await AsyncStorage.removeItem(INDEX_KEY);
}

/** Total bytes used by downloaded tracks. */
export function totalBytes(index: Record<string, OfflineEntry>): number {
  return Object.values(index).reduce((sum, e) => sum + (e.bytes || 0), 0);
}

export function formatBytes(n: number): string {
  if (n <= 0) return '0 MB';
  const mb = n / (1024 * 1024);
  if (mb < 1) return `${Math.round(n / 1024)} KB`;
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}
