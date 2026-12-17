import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';

import pkg from '../package.json';
export const APP_VERSION = (pkg as { version: string }).version;
const VERSION_URL = '/version.json';
const CHECK_INTERVAL = 60 * 60 * 1000;

export type UpdateInfo = {
  version: string;
  changelog: string[];
  wajibUpdate: boolean;
};

type Ctx = {
  update: UpdateInfo | null;
  dismissed: boolean;
  checking: boolean;
  applyUpdate: () => Promise<void>;
  dismiss: () => void;
  checkNow: () => Promise<void>;
  hasUpdate: boolean;
};

const UpdateContext = createContext<Ctx | null>(null);

function compareVersions(a: string, b: string): number {
  const pa = a.split('.').map((n) => Number(n) || 0);
  const pb = b.split('.').map((n) => Number(n) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const x = pa[i] ?? 0;
    const y = pb[i] ?? 0;
    if (x !== y) return x - y;
  }
  return 0;
}

export function UpdateProvider({ children }: { children: React.ReactNode }) {
  const [update, setUpdate] = useState<UpdateInfo | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [checking, setChecking] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const sessionDismissed = useRef(false);

  const checkNow = useCallback(async () => {
    setChecking(true);
    try {
      const res = await fetch(`${VERSION_URL}?t=${Date.now()}`, { cache: 'no-store' });
      if (!res.ok) return;
      const data = (await res.json()) as UpdateInfo;
      if (compareVersions(data.version, APP_VERSION) > 0) {
        setUpdate(data);
        if (!sessionDismissed.current) setDismissed(false);
      } else {
        setUpdate(null);
      }
    } catch {
      /* ignore */
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    // Register service worker.
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    }
    const t = window.setTimeout(() => void checkNow(), 0);
    const interval = window.setInterval(() => void checkNow(), CHECK_INTERVAL);
    const onVis = () => {
      if (document.visibilityState === 'visible') void checkNow();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('focus', onVis);
    return () => {
      window.clearTimeout(t);
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('focus', onVis);
    };
  }, [checkNow]);

  const dismiss = useCallback(() => {
    sessionDismissed.current = true;
    setDismissed(true);
  }, []);

  const applyUpdate = useCallback(async () => {
    // Save important state before reload.
    try {
      const snapshot = {
        music: localStorage.getItem('vensic.player.snapshot'),
        ts: Date.now(),
      };
      localStorage.setItem('vensic.update.snapshot', JSON.stringify(snapshot));
    } catch {}
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg?.waiting) {
        reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      }
    }
    window.location.reload();
  }, []);

  const hasUpdate = Boolean(update);

  return (
    <UpdateContext.Provider value={{ update, dismissed, checking, applyUpdate, dismiss, checkNow, hasUpdate }}>
      {children}
      {toast ? (
        <View style={{ position: 'absolute', bottom: 100, left: 0, right: 0, alignItems: 'center' }}>
          <Text>{toast}</Text>
        </View>
      ) : null}
    </UpdateContext.Provider>
  );
}

export function useUpdate() {
  const ctx = useContext(UpdateContext);
  if (!ctx) throw new Error('useUpdate must be used within UpdateProvider');
  return ctx;
}
