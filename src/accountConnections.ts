import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const KEY = 'vensic.accountConnections.v1';

export type ConnectionStatus = { connected: boolean; username: string | null };

export const EXAMPLE_USERNAMES: Record<string, string> = {
  'google-ytm': 'vendy1666',
  spotify: 'vendy_spotify',
  tidal: 'vendy_tidal',
  qobuz: 'vendy_qobuz',
  discord: 'vendy#1234',
  lastfm: 'vendy_lastfm',
  listenbrainz: 'vendy_lb',
};

export async function loadConnections(): Promise<Record<string, ConnectionStatus>> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') return parsed as Record<string, ConnectionStatus>;
    return {};
  } catch {
    return {};
  }
}

export async function saveConnections(conns: Record<string, ConnectionStatus>): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(conns));
  } catch {
    /* ignore */
  }
}

export async function mockConnect(id: string): Promise<string> {
  await new Promise((resolve) => setTimeout(resolve, 1000));
  return EXAMPLE_USERNAMES[id] ?? 'user';
}

export async function mockDisconnect(_id: string): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve, 200));
}

export function useAccountConnections() {
  const [connections, setConnections] = useState<Record<string, ConnectionStatus>>({});
  const [ready, setReady] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    loadConnections()
      .then((c) => {
        if (alive) {
          setConnections(c);
          setReady(true);
        }
      })
      .catch(() => {
        if (alive) setReady(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const connect = useCallback(async (id: string) => {
    setBusyId(id);
    try {
      const username = await mockConnect(id);
      setConnections((prev) => {
        const next = { ...prev, [id]: { connected: true, username } };
        void saveConnections(next);
        return next;
      });
      return username;
    } finally {
      setBusyId(null);
    }
  }, []);

  const disconnect = useCallback(async (id: string) => {
    setBusyId(id);
    try {
      await mockDisconnect(id);
      setConnections((prev) => {
        const next = { ...prev, [id]: { connected: false, username: null } };
        void saveConnections(next);
        return next;
      });
    } finally {
      setBusyId(null);
    }
  }, []);

  const isConnected = useCallback(
    (id: string) => Boolean(connections[id]?.connected),
    [connections],
  );

  const usernameOf = useCallback(
    (id: string) => connections[id]?.username ?? null,
    [connections],
  );

  return { connections, ready, busyId, connect, disconnect, isConnected, usernameOf };
}
