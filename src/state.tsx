/* eslint-disable react-hooks/immutability */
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
import { Platform } from 'react-native';
import { useAudioPlaylist, useAudioPlaylistStatus } from 'expo-audio';
import type { Track } from './api/audius';
import { configureAudioSession } from './audioSession';
import { useSettings } from './settings';

export type RepeatMode = 'off' | 'all' | 'one';

export type SleepTimerOption = 'off' | '5' | '10' | '15' | '30' | '60' | 'end';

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
  playbackSpeed: number;
  volume: number;
  setVolume: (value: number) => void;
  sleepTimer: SleepTimerOption;
  setSleepTimer: (value: SleepTimerOption) => void;
  play: (track: Track, queue?: Track[]) => void;
  toggle: () => void;
  pause: () => void;
  next: () => void;
  prev: () => void;
  seek: (seconds: number) => void;
  cycleRepeat: () => void;
  toggleShuffle: () => void;
  addToQueue: (track: Track) => void;
  addToQueueNext: (track: Track) => void;
  moveInQueue: (from: number, to: number) => void;
  removeFromQueue: (index: number) => void;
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

async function resolveUri(track: Track): Promise<string> {
  let uri = track.streamUrl;
  try {
    const { listOffline } = await import('./offline');
    const offline = await listOffline();
    const local = offline[track.id];
    if (local?.uri) uri = local.uri;
  } catch {
    /* fall back to streaming */
  }
  return uri;
}

export function PlayerProvider({ children }: { children: React.ReactNode }) {
  const playlist = useAudioPlaylist({ sources: [], updateInterval: 500, loop: 'none' });
  const status = useAudioPlaylistStatus(playlist);
  const { settings } = useSettings();
  const crossfadeSeconds = settings.crossfadeSeconds ?? 0;

  const [current, setCurrent] = useState<Track | null>(null);
  const [queue, setQueue] = useState<Track[]>([]);
  const [repeat, setRepeat] = useState<RepeatMode>('off');
  const [shuffle, setShuffle] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [sleepTimer, setSleepTimer] = useState<SleepTimerOption>('off');
  const [volume, setVolumeState] = useState<number>(1);
  const [playerReady, setPlayerReady] = useState(false);

  const queueRef = useRef<Track[]>([]);
  useEffect(() => {
    queueRef.current = queue;
  }, [queue]);

  useEffect(() => {
    void configureAudioSession();
  }, []);

  // Playback speed.
  useEffect(() => {
    playlist.playbackRate = settings.playbackSpeed;
  }, [playlist, settings.playbackSpeed]);

  // Repeat mode -> playlist loop.
  useEffect(() => {
    playlist.loop = repeat === 'one' ? 'single' : repeat === 'all' ? 'all' : 'none';
  }, [playlist, repeat]);

  // Sleep timer.
  useEffect(() => {
    if (sleepTimer === 'off' || sleepTimer === 'end') return;
    const ms = Number(sleepTimer) * 60_000;
    const timer = setTimeout(() => {
      playlist.pause();
      setSleepTimer('off');
    }, ms);
    return () => clearTimeout(timer);
  }, [sleepTimer, playlist]);

  // Volume.
  useEffect(() => {
    try {
      playlist.volume = volume;
    } catch {
      /* ignore */
    }
  }, [playlist, volume]);

  // Persist/restore player state.
  const PLAYER_KEY = 'vensic.player.v1';
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(PLAYER_KEY);
        if (raw && alive) {
          const saved = JSON.parse(raw);
          if (Array.isArray(saved.queue)) setQueue(saved.queue);
          if (saved.current) setCurrent(saved.current);
          if (saved.repeat) setRepeat(saved.repeat);
          if (typeof saved.shuffle === 'boolean') setShuffle(saved.shuffle);
          if (typeof saved.volume === 'number') setVolumeState(saved.volume);
        }
      } catch {
        /* ignore */
      } finally {
        if (alive) setPlayerReady(true);
      }
    })();
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!playerReady) return;
    const payload = { current, queue, repeat, shuffle, volume };
    AsyncStorage.setItem(PLAYER_KEY, JSON.stringify(payload)).catch(() => {});
  }, [playerReady, current, queue, repeat, shuffle, volume]);

  // Simple fade.
  useEffect(() => {
    if (crossfadeSeconds <= 0) {
      playlist.volume = 1;
      return;
    }
    const position = status.currentTime ?? 0;
    const duration = status.duration ?? current?.duration ?? 0;
    if (!current || !status.playing || duration <= 0) return;
    const remaining = duration - position;
    if (remaining <= crossfadeSeconds) {
      playlist.volume = Math.max(0, remaining / crossfadeSeconds);
    } else if (position < crossfadeSeconds) {
      playlist.volume = Math.min(1, position / crossfadeSeconds);
    } else {
      playlist.volume = 1;
    }
  }, [current, status.currentTime, status.duration, status.playing, crossfadeSeconds, playlist]);

  // Keep current in sync with playlist index.
  useEffect(() => {
    const idx = status.currentIndex ?? 0;
    const q = queueRef.current;
    if (q.length > 0 && idx >= 0 && idx < q.length) {
      const t = q[idx];
      setCurrent((prev) => (prev?.id === t.id ? prev : t));
    }
  }, [status.currentIndex, queue]);

  // Lock screen metadata for current track.
  useEffect(() => {
    if (!current) return;
    try {
      playlist.updateLockScreenMetadata({
        title: current.title,
        artist: current.artist,
        albumTitle: 'VENSIC',
        artworkUrl: current.artwork ?? undefined,
      });
    } catch {
      /* ignore */
    }
  }, [current, playlist]);

  const activateLockScreen = useCallback(() => {
    try {
      playlist.setActiveForLockScreen(true);
    } catch {
      /* ignore */
    }
  }, [playlist]);

  useEffect(() => {
    activateLockScreen();
  }, [activateLockScreen]);

  const setVolume = useCallback((v: number) => {
    setVolumeState(Math.min(Math.max(v, 0), 1));
  }, []);

  // Media Session API (web) for lock-screen / media keys.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const ms = (navigator as any)?.mediaSession;
    if (!ms || !current) return;
    try {
      ms.metadata = new (window as any).MediaMetadata({
        title: current.title,
        artist: current.artist,
        album: 'VENSIC',
        artwork: current.artwork ? [{ src: current.artwork, sizes: '512x512', type: 'image/jpeg' }] : [],
      });
    } catch {
      /* ignore */
    }
    try {
      ms.playbackState = status.playing ? 'playing' : 'paused';
    } catch {
      /* ignore */
    }
    const handlers: [string, () => void][] = [
      ['play', () => playlist.play()],
      ['pause', () => playlist.pause()],
      ['previoustrack', () => prev()],
      ['nexttrack', () => next()],
    ];
    handlers.forEach(([action, fn]) => {
      try {
        ms.setActionHandler(action, fn);
      } catch {
        /* ignore */
      }
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id, status.playing]);

  const syncPlaylist = useCallback(
    async (tracks: Track[], startIndex: number, autoplay: boolean) => {
      setError(null);
      setIsLoading(true);
      try {
        // Resolve URIs (offline + quality).
        const resolved = await Promise.all(
          tracks.map(async (t) => {
            let uri = await resolveUri(t);
            const viaBackend =
              t.id.startsWith('yt:') ||
              t.id.startsWith('js:') ||
              (t.id.startsWith('addon:') && uri.includes('/api/addon/stream'));
            if (!uri.includes('offline/') && viaBackend) {
              const sep = uri.includes('?') ? '&' : '?';
              uri = `${uri}${sep}q=${settings.audioQuality}`;
            }
            return { track: t, uri };
          }),
        );

        playlist.clear();
        for (const r of resolved) {
          playlist.add({ uri: r.uri, name: r.track.title });
        }
        if (startIndex >= 0 && startIndex < resolved.length) {
          playlist.skipTo(startIndex);
        }
        if (autoplay) playlist.play();
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Playback failed');
      } finally {
        setIsLoading(false);
      }
    },
    [playlist, settings.audioQuality],
  );

  const play = useCallback(
    (track: Track, nextQueue?: Track[]) => {
      if (nextQueue && nextQueue.length > 0) {
        const base = shuffle ? shuffled(nextQueue, track) : nextQueue;
        setQueue(base);
        const idx = base.findIndex((t) => t.id === track.id);
        void syncPlaylist(base, idx >= 0 ? idx : 0, true);
      } else {
        const q = queueRef.current.length ? queueRef.current : [track];
        if (!queueRef.current.length) setQueue(q);
        const idx = q.findIndex((t) => t.id === track.id);
        void syncPlaylist(q, idx >= 0 ? idx : 0, true);
      }
    },
    [shuffle, syncPlaylist],
  );

  const toggle = useCallback(() => {
    if (!current) return;
    if (status.playing) playlist.pause();
    else playlist.play();
  }, [current, playlist, status.playing]);

  const pause = useCallback(() => {
    if (status.playing) playlist.pause();
  }, [playlist, status.playing]);

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const next = useCallback(() => {
    if (queue.length === 0) return;
    if (repeat === 'one' && current) {
      playlist.seekTo(0);
      playlist.play();
      return;
    }
    const isLast = (status.currentIndex ?? 0) === queue.length - 1;
    if (isLast) {
      if (repeat === 'all') playlist.skipTo(0);
      else playlist.pause();
      return;
    }
    playlist.next();
  }, [queue, repeat, current, status.currentIndex, playlist]);

  // eslint-disable-next-line react-hooks/preserve-manual-memoization
  const prev = useCallback(() => {
    if (queue.length === 0) return;
    if (status.currentTime > 3) {
      playlist.seekTo(0);
      return;
    }
    const isFirst = (status.currentIndex ?? 0) <= 0;
    if (isFirst) {
      if (repeat === 'all') playlist.skipTo(queue.length - 1);
      else playlist.seekTo(0);
      return;
    }
    playlist.previous();
  }, [queue, status.currentTime, status.currentIndex, repeat, playlist]);

  const seek = useCallback(
    (seconds: number) => {
      playlist.seekTo(seconds);
    },
    [playlist],
  );

  const cycleRepeat = useCallback(() => {
    setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off'));
  }, []);

  const toggleShuffle = useCallback(() => {
    setShuffle((s) => {
      const nextVal = !s;
      setQueue((q) => {
        const base = nextVal ? shuffled(q, current ?? undefined) : q;
        const idx = current ? base.findIndex((t) => t.id === current.id) : 0;
        void syncPlaylist(base, idx >= 0 ? idx : 0, status.playing);
        return base;
      });
      return nextVal;
    });
  }, [current, syncPlaylist, status.playing]);

  const addToQueue = useCallback(
    async (track: Track) => {
      setQueue((q) => {
        if (q.some((t) => t.id === track.id)) return q;
        const next = [...q, track];
        void (async () => {
          const uri = await resolveUri(track);
          let finalUri = uri;
          const viaBackend =
            track.id.startsWith('yt:') ||
            track.id.startsWith('js:') ||
            (track.id.startsWith('addon:') && uri.includes('/api/addon/stream'));
          if (!uri.includes('offline/') && viaBackend) {
            const sep = uri.includes('?') ? '&' : '?';
            finalUri = `${uri}${sep}q=${settings.audioQuality}`;
          }
          playlist.add({ uri: finalUri, name: track.title });
        })();
        return next;
      });
    },
    [playlist, settings.audioQuality],
  );

  const addToQueueNext = useCallback(
    (track: Track) => {
      setQueue((q) => {
        const currentIdx = current ? q.findIndex((t) => t.id === current.id) : -1;
        const insertAt = currentIdx >= 0 ? currentIdx + 1 : 0;
        const filtered = q.filter((t) => t.id !== track.id);
        const newIdx = currentIdx >= 0 ? Math.min(insertAt, filtered.length) : 0;
        const newQ = [...filtered];
        newQ.splice(newIdx, 0, track);
        const ci = current ? newQ.findIndex((t) => t.id === current.id) : 0;
        void syncPlaylist(newQ, ci >= 0 ? ci : 0, status.playing);
        return newQ;
      });
    },
    [current, status.playing, syncPlaylist],
  );

  const moveInQueue = useCallback(
    (from: number, to: number) => {
      setQueue((q) => {
        if (from < 0 || to < 0 || from >= q.length || to >= q.length) return q;
        const next = [...q];
        const [item] = next.splice(from, 1);
        next.splice(to, 0, item);
        const idx = current ? next.findIndex((t) => t.id === current.id) : 0;
        void syncPlaylist(next, idx >= 0 ? idx : 0, status.playing);
        return next;
      });
    },
    [current, syncPlaylist, status.playing],
  );

  const removeFromQueue = useCallback(
    (index: number) => {
      setQueue((q) => {
        if (index < 0 || index >= q.length) return q;
        const next = q.filter((_, i) => i !== index);
        const idx = current ? next.findIndex((t) => t.id === current.id) : 0;
        void syncPlaylist(next, idx >= 0 ? idx : 0, status.playing);
        return next;
      });
    },
    [current, syncPlaylist, status.playing],
  );

  // Auto-advance handling for repeat/sleep.
  useEffect(() => {
    if (!status.didJustFinish) return;
    if (sleepTimer === 'end') {
      playlist.pause();
      const timer = setTimeout(() => setSleepTimer('off'), 0);
      return () => clearTimeout(timer);
    }
    // playlist auto-advances; handle repeat-all wrap and repeat-one already in next().
    // For repeat off at end, pause.
    const idx = status.currentIndex ?? 0;
    if (repeat === 'off' && idx === queue.length - 1) {
      playlist.pause();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status.didJustFinish, sleepTimer, repeat, queue.length, playlist]);

  const value = useMemo<PlayerContextValue>(
    () => ({
      current,
      queue,
      isPlaying: status.playing ?? false,
      position: status.currentTime ?? 0,
      duration: status.duration ?? current?.duration ?? 0,
      repeat,
      shuffle,
      isLoading,
      error,
      playbackSpeed: settings.playbackSpeed,
      volume,
      setVolume,
      sleepTimer,
      setSleepTimer,
      play,
      toggle,
      pause,
      next,
      prev,
      seek,
      cycleRepeat,
      toggleShuffle,
      addToQueue,
      addToQueueNext,
      moveInQueue,
      removeFromQueue,
    }),
    [
      current,
      queue,
      status.playing,
      status.currentTime,
      status.duration,
      repeat,
      shuffle,
      isLoading,
      error,
      settings.playbackSpeed,
      volume,
      setVolume,
      sleepTimer,
      play,
      toggle,
      pause,
      next,
      prev,
      seek,
      cycleRepeat,
      toggleShuffle,
      addToQueue,
      addToQueueNext,
      moveInQueue,
      removeFromQueue,
    ],
  );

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
  const [, setCache] = useState<Record<string, Track>>({});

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
      setLibrary((prev) => {
        const recent = [track, ...prev.recent.filter((t) => t.id !== track.id)].slice(0, 30);
        const next = { ...prev, recent };
        AsyncStorage.setItem(LIBRARY_KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    [cacheTracks],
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
