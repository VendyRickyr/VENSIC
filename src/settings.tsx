import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';

export type LanguageCode =
  | 'id' | 'en' | 'ms' | 'es' | 'pt' | 'fr' | 'de' | 'it' | 'nl' | 'ru'
  | 'uk' | 'pl' | 'tr' | 'ar' | 'fa' | 'hi' | 'bn' | 'th' | 'vi' | 'fil'
  | 'ja' | 'ko' | 'zh-Hans' | 'zh-Hant';
export type Language = 'auto' | LanguageCode;

export type AudioQuality = 'low' | 'medium' | 'high' | 'lossless';

export type AddonSource = { id: string; name: string; url: string };

export type Settings = {
  language: Language;
  canvasEnabled: boolean;
  autoplay: boolean;
  automix: boolean;
  audioQuality: AudioQuality;
  playbackSpeed: number;
  showStats: boolean;
  reduceAnimations: boolean;
  jiosaavnEnabled: boolean;
  addons: AddonSource[];
  crossfadeSeconds: number;
  normalizeVolume: boolean;
  monoAudio: boolean;
  equalizerEnabled: boolean;
  onboardingComplete: boolean;
  userName: string;
  podcastVideoDisabled: boolean;
};

export const defaultSettings: Settings = {
  language: 'auto',
  canvasEnabled: true,
  autoplay: true,
  automix: false,
  audioQuality: 'high',
  playbackSpeed: 1,
  showStats: false,
  reduceAnimations: false,
  jiosaavnEnabled: true,
  addons: [],
  crossfadeSeconds: 0,
  normalizeVolume: false,
  monoAudio: false,
  equalizerEnabled: false,
  onboardingComplete: false,
  userName: '',
  podcastVideoDisabled: false,
};

export const QUALITY_LABELS: Record<AudioQuality, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  lossless: 'Lossless',
};

const KEY = 'vensic.settings.v1';

/** Older builds stored 'auto' / 'saver'; map them to the new BitChord-style levels. */
function migrateQuality(value: unknown): AudioQuality {
  if (value === 'low' || value === 'medium' || value === 'high' || value === 'lossless') {
    return value;
  }
  if (value === 'saver') return 'low';
  return 'high';
}

type SettingsContextValue = {
  settings: Settings;
  ready: boolean;
  setSetting: <K extends keyof Settings>(key: K, value: Settings[K]) => void;
  resetSettings: () => void;
};

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: React.ReactNode }) {
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (!raw) return;
        const saved = JSON.parse(raw) as Record<string, unknown>;
        setSettings({
          ...defaultSettings,
          ...saved,
          language: typeof saved.language === 'string' ? (saved.language as Language) : 'auto',
          audioQuality: migrateQuality(saved.audioQuality),
          addons: Array.isArray(saved.addons) ? (saved.addons as AddonSource[]) : [],
          crossfadeSeconds:
            typeof saved.crossfadeSeconds === 'number' ? saved.crossfadeSeconds : 0,
          normalizeVolume: saved.normalizeVolume === true,
          monoAudio: saved.monoAudio === true,
          equalizerEnabled: saved.equalizerEnabled === true,
          onboardingComplete:
            saved.onboardingComplete === undefined
              ? true // existing install: skip onboarding
              : saved.onboardingComplete === true,
          userName: typeof saved.userName === 'string' ? saved.userName : '',
          podcastVideoDisabled: saved.podcastVideoDisabled === true,
        });
      })
      .catch(() => {})
      .finally(() => setReady(true));
  }, []);

  const persist = useCallback((next: Settings) => {
    setSettings(next);
    AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const setSetting = useCallback(
    <K extends keyof Settings>(key: K, value: Settings[K]) => {
      setSettings((prev) => {
        const next = { ...prev, [key]: value };
        AsyncStorage.setItem(KEY, JSON.stringify(next)).catch(() => {});
        return next;
      });
    },
    [],
  );

  const resetSettings = useCallback(() => persist(defaultSettings), [persist]);

  return (
    <SettingsContext.Provider value={{ settings, ready, setSetting, resetSettings }}>
      {children}
    </SettingsContext.Provider>
  );
}

export function useSettings(): SettingsContextValue {
  const ctx = useContext(SettingsContext);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
