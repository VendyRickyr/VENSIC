import AsyncStorage from '@react-native-async-storage/async-storage';
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import type { Track } from './api/audius';

export type RepeatMode = 'off' | 'all' | 'one';

type PlayerContextValue = {
  current: Track | null;
  queue: Track[];
  isPlaying: boolean;
  position: number;
  duration: number;
  repeat: RepeatMode;
  shuffle: boolean;
  isLoading: boolean;
  error: string | null;
  play: (track: Track, queue?: Track[]) => void;
  toggle: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  addToQueue: (track: Track) => void;
};

const PlayerContext = createContext<PlayerContextValue | null>(null);

function shuffled(list: Track[], keepFirst?: Track): Track[] {
  const rest = list.filter((t) => t.id !== keepFirst?.id);
  for (let i = rest.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [rest[i], rest[j]] = [rest[j], rest[i]];
  }
  return keepFirst ? [keepFirst, ...rest] : rest;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const player = useAudioPlayer();
  const status = useAudioPlayerStatus(player);

  const [current, setCurrent] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const currentIdRef = useRef<string | null>(null);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      shouldPlayInBackground: true,
      interruptionMode: 'doNotMix',
    }).catch(() => {
      /* older/newer platform mismatch - playback still works in foreground */
    });
  }, []);

  const indexOfCurrent = useMemo(
    () => (current ? queue.findIndex((t) => t.id === current.id) : -1),
    [queue, current],
  );

  const load = useCallback(
    async (track: Track, autoplay: boolean) => {
      setError(null);
      setIsLoading(true);
      currentIdRef.current = track.id;
      setCurrent(track);
      try {
        player.replace({ uri: track.streamUrl });
        player.setActiveForLockScreen(true, {
          title: track.title,
          artist: track.artist,
          albumTitle: 'VENSIC',
          artworkUrl: track.artwork ?? undefined,
        });
        if (autoplay) player.play();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Playback failed');
      } finally {
        setIsLoading(false);
      }
    },
    [player],
  );

  const play = useCallback(
    (track: Track, nextQueue?: Track[]) => {
      if (nextQueue && nextQueue.length > 0) {
        const base = shuffle ? shuffled(nextQueue, track) : nextQueue;
        setQueue(base);
      }
      void load(track, true);
    },
    [load, shuffle],
  );

  const toggle = useCallback(() => {
    if (!current) return;
    if (status.playing) {
      player.pause();
    } else {
      player.play();
    }
  }, [current, player, status.playing]);

  const goToIndex = useCallback(
    (index: number) => {
      const track = queue[index];
      if (track) void load(track, true);
    },
    [queue, load],
  );

  const next = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === 'one' && current) {
      void load(current, true);
      return;
    }
    const isLast = indexOfCurrent === queue.length - 1;
    if (isLast) {
      if (repeat === 'all') goToIndex(0);
      else player.pause();
      return;
    }
    goToIndex(indexOfCurrent + 1);
  }, [queue, repeat, current, indexOfCurrent, goToIndex, load, player]);

  const prev = useCallback(() => {
    if (queue.length === 0) return;
    if (status.currentTime > 3) {
      player.seekTo(0);
      return;
    }
    const isFirst = indexOfCurrent <= 0;
    if (isFirst) {
      if (repeat === 'all') goToIndex(queue.length - 1);
      else player.seekTo(0);
      return;
    }
    goToIndex(indexOfCurrent - 1);
  }, [queue, status.currentTime, indexOfCurrent, repeat, goToIndex, player]);

  const seek = useCallback(
    (seconds: number) => {
      player.seekTo(seconds);
    },
    [player],
  );

  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => {
      const nextVal = !s;
      setQueue((q) => (q.length ? shuffled(q, current ?? undefined) : q));
      return nextVal;
    });
  }, [current]);

  const addToQueue = useCallback((track: Track) => {
    setQueue((q) => (q.some((t) => t.id === track.id) ? q : [...q, track]));
  }, []);

  // Auto-advance when a track ends.
  useEffect(() => {
    if (!status.didJustFinish) return;
    next();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.didJustFinish]);

  const value: PlayerContextValue = {
    current,
    queue,
    isPlaying: status.playing,
    position: status.currentTime ?? 0,
    duration: status.duration ?? current?.duration ?? 0,
    repeat,
    shuffle,
    isLoading,
    error,
    play,
    toggle,
    next,
    prev,
    seek,
    cycleRepeat,
    toggleShuffle,
    addToQueue,
  };

  return <PlayerContext.Provider value={value}>{children}</PlayerContext.Provider>;
}

export function usePlayer(): PlayerContextValue {
  const ctx = useContext(PlayerContext);
  if (!ctx) throw new Error('usePlayer must be used inside PlayerProvider');
  return ctx;
}

/* ------------------------------- Library -------------------------------- */

export type Playlist = {
  id: string;
  name: string;
  trackIds: string[];
  createdAt: number;
};

export type Library = {
  liked: Record<string, Track>;
  playlists: Playlist[];
  recent: Track[];
};

const LIBRARY_KEY = 'vensic.library.v1';
const emptyLibrary: Library = { liked: {}, playlists: [], recent: [] };

type LibraryContextValue = {
  library: Library;
  playlists: Playlist[];
  ready: boolean;
  isLiked: (id: string) => boolean;
  toggleLike: (track: Track) => void;
  createPlaylist: (name: string) => Playlist;
  deletePlaylist: (id: string) => void;
  addToPlaylist: (playlistId: string, track: Track) => void;
  removeFromPlaylist: (playlistId: string, trackId: string) => void;
  pushRecent: (track: Track) => void;
};

const LibraryContext = createContext<LibraryContextValue | null>(null);

// Keep full track objects for playlist entries so they can play offline of API state.
const trackCacheKey = 'vensic.trackcache.v1';

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const [library, setLibrary] = useState<Library>(emptyLibrary);
  const [ready, setReady] = useState(false);
  const [cache, setCache] = useState<Record<string, Track>>({});

  useEffect(() => {
    (async () => {
      try {
        const [raw, rawCache] = await Promise.all([
          AsyncStorage.getItem(LIBRARY_KEY),
          AsyncStorage.getItem(trackCacheKey),
        ]);
        if (raw) setLibrary({ ...emptyLibrary, ...JSON.parse(raw) });
        if (rawCache) setCache(JSON.parse(rawCache));
      } catch {
        /* corrupted storage - start fresh */
      } finally {
        setReady(true);
      }
    })();
  }, []);

  const persist = useCallback((next: Library) => {
    setLibrary(next);
    AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const cacheTracks = useCallback((tracks: Track[]) => {
    setCache((prev) => {
      const merged = { ...prev };
      for (const t of tracks) merged[t.id] = t;
      AsyncStorage.setItem(trackCacheKey, JSON.stringify(merged)).catch(() => {});
      return merged;
    });
  }, []);

  const isLiked = useCallback((id: string) => Boolean(library.liked[id]), [library.liked]);

  const toggleLike = useCallback(
    (track: Track) => {
      cacheTracks([track]);
      const liked = { ...library.liked };
      if (liked[track.id]) delete liked[track.id];
      else liked[track.id] = track;
      persist({ ...library, liked });
    },
    [library, persist, cacheTracks],
  );

  const createPlaylist = useCallback(
    (name: string) => {
      const playlist: Playlist = {
        id: `pl_${Date.now()}`,
        name: name.trim() || 'New playlist',
        trackIds: [],
        createdAt: Date.now(),
      };
      persist({ ...library, playlists: [playlist, ...library.playlists] });
      return playlist;
    },
    [library, persist],
  );

  const deletePlaylist = useCallback(
    (id: string) => {
      persist({ ...library, playlists: library.playlists.filter((p) => p.id !== id) });
    },
    [library, persist],
  );

  const addToPlaylist = useCallback(
    (playlistId: string, track: Track) => {
      cacheTracks([track]);
      persist({
        ...library,
        playlists: library.playlists.map((p) =>
          p.id === playlistId && !p.trackIds.includes(track.id)
            ? { ...p, trackIds: [...p.trackIds, track.id] }
            : p,
        ),
      });
    },
    [library, persist, cacheTracks],
  );

  const removeFromPlaylist = useCallback(
    (playlistId: string, trackId: string) => {
      persist({
        ...library,
        playlists: library.playlists.map((p) =>
          p.id === playlistId
            ? { ...p, trackIds: p.trackIds.filter((t) => t !== trackId) }
            : p,
        ),
      });
    },
    [library, persist],
  );

  const pushRecent = useCallback(
    (track: Track) => {
      cacheTracks([track]);
      const recent = [track, ...library.recent.filter((t) => t.id !== track.id)].slice(0, 30);
      persist({ ...library, recent });
    },
    [library, persist, cacheTracks],
  );

  const value: LibraryContextValue = {
    library,
    playlists: library.playlists,
    ready,
    isLiked,
    toggleLike,
    createPlaylist,
    deletePlaylist,
    addToPlaylist,
    removeFromPlaylist,
    pushRecent,
  };

  return <LibraryContext.Provider value={value}>{children}</LibraryContext.Provider>;
}

export function useLibrary(): LibraryContextValue {
  const ctx = useContext(LibraryContext);
  if (!ctx) throw new Error('useLibrary must be used inside LibraryProvider');
  return ctx;
}

/** Resolve a list of track ids from the persisted cache. */
export function useTrackCache() {
  const [cache, setCache] = useState<Record<string, Track>>({});
  useEffect(() => {
    AsyncStorage.getItem(trackCacheKey)
      .then((raw) => {
        if (raw) setCache(JSON.parse(raw));
      })
      .catch(() => {});
  }, []);
  return (ids: string[]) => ids.map((id) => cache[id]).filter(Boolean) as Track[];
}
