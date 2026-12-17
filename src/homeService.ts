import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Track } from './api/audius';

export type HomeProfile = {
  accountId: string;
  playCounts: Record<string, number>;
  likeCounts: Record<string, number>;
  skipCounts: Record<string, number>;
  recentTrackIds: string[];
  artistScores: Record<string, number>;
  genreScores: Record<string, number>;
};

const KEY = (accountId: string) => `vensic.home.profile.${accountId}.v1`;

export function emptyProfile(accountId: string): HomeProfile {
  return {
    accountId,
    playCounts: {},
    likeCounts: {},
    skipCounts: {},
    recentTrackIds: [],
    artistScores: {},
    genreScores: {},
  };
}

export async function loadProfile(accountId: string): Promise<HomeProfile> {
  try {
    const raw = await AsyncStorage.getItem(KEY(accountId));
    if (raw) return { ...emptyProfile(accountId), ...JSON.parse(raw) };
  } catch {}
  return emptyProfile(accountId);
}

export async function saveProfile(profile: HomeProfile): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY(profile.accountId), JSON.stringify(profile));
  } catch {}
}

export function recordPlay(profile: HomeProfile, track: Track): HomeProfile {
  const next = { ...profile };
  next.playCounts[track.id] = (next.playCounts[track.id] || 0) + 1;
  next.recentTrackIds = [track.id, ...next.recentTrackIds.filter((id) => id !== track.id)].slice(0, 30);
  if (track.artist) next.artistScores[track.artist] = (next.artistScores[track.artist] || 0) + 3;
  if (track.genre) next.genreScores[track.genre] = (next.genreScores[track.genre] || 0) + 2;
  return next;
}

export function recordLike(profile: HomeProfile, track: Track, liked: boolean): HomeProfile {
  const next = { ...profile };
  if (liked) {
    next.likeCounts[track.id] = (next.likeCounts[track.id] || 0) + 1;
    if (track.artist) next.artistScores[track.artist] = (next.artistScores[track.artist] || 0) + 8;
    if (track.genre) next.genreScores[track.genre] = (next.genreScores[track.genre] || 0) + 6;
  } else {
    delete next.likeCounts[track.id];
  }
  return next;
}

export function recordSkip(profile: HomeProfile, track: Track): HomeProfile {
  const next = { ...profile };
  next.skipCounts[track.id] = (next.skipCounts[track.id] || 0) + 1;
  if (track.artist) next.artistScores[track.artist] = (next.artistScores[track.artist] || 0) - 5;
  if (track.genre) next.genreScores[track.genre] = (next.genreScores[track.genre] || 0) - 3;
  return next;
}

export function topEntries(map: Record<string, number>, n = 5): [string, number][] {
  return Object.entries(map).sort((a, b) => b[1] - a[1]).slice(0, n);
}

export function scoreTrack(profile: HomeProfile, track: Track): number {
  let score = 0;
  score += (profile.playCounts[track.id] || 0) * 2;
  score += (profile.likeCounts[track.id] || 0) * 10;
  score -= (profile.skipCounts[track.id] || 0) * 6;
  if (track.artist) score += (profile.artistScores[track.artist] || 0) * 0.5;
  if (track.genre) score += (profile.genreScores[track.genre] || 0) * 0.5;
  const recentIdx = profile.recentTrackIds.indexOf(track.id);
  if (recentIdx >= 0) score += Math.max(0, 10 - recentIdx);
  return score;
}
