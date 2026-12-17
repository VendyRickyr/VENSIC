import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, useSharedValue, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { Glass } from './src/components/Glass';
import { LinearGradient } from 'expo-linear-gradient';

import { LibraryProvider, PlayerProvider, useLibrary, usePlayer } from './src/state';
import { getPodcastEpisode, setEpisodeProgress, markCompletedEpisode } from './src/podcastService';
import { colors, spacing } from './src/theme';
import { HomeScreen } from './src/screens/HomeScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { ArtistScreen } from './src/screens/ArtistScreen';
import { LibraryScreen, PlaylistScreen } from './src/screens/LibraryScreen';
import { PodcastsScreen } from './src/screens/PodcastsScreen';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SettingsProvider, useSettings } from './src/settings';
import { AccountProvider } from './src/account';
import { UpdateProvider } from './src/update';
import { initI18n, applyLanguage } from './src/i18n';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import type { Track } from './src/api/audius';
import { MiniPlayer } from './src/components/MiniPlayer';
import { UpdatePopup } from './src/components/UpdatePopup';
import { NowPlayingModal } from './src/components/NowPlaying';
import { PodcastNowPlayingModal } from './src/components/PodcastNowPlaying';
import { TrackActionsSheet } from './src/components/TrackActionsSheet';

type TabKey = 'home' | 'search' | 'discover' | 'podcasts' | 'library';

const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'home', label: 'nav.home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'search', label: 'nav.search', icon: 'search-outline', activeIcon: 'search' },
  { key: 'discover', label: 'nav.discover', icon: 'compass-outline', activeIcon: 'compass' },
  { key: 'podcasts', label: 'nav.podcasts', icon: 'mic-outline', activeIcon: 'mic' },
  { key: 'library', label: 'nav.library', icon: 'library-outline', activeIcon: 'library' },
];

function ShellInner() {
  const { t: tr } = useTranslation();
  const { settings } = useSettings();
  const insets = useSafeAreaInsets();
  React.useEffect(() => {
    void applyLanguage(settings.language);
  }, [settings.language]);
  const [tabBarWidth, setTabBarWidth] = useState(0);
  const [tab, setTab] = useState<TabKey>('home');
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settingsInitial, setSettingsInitial] = useState<string | null>(null);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);
  const [artistId, setArtistId] = useState<string | null>(null);

  const { pushRecent } = useLibrary();
  const music = usePlayer();
  const musicNow = music.current;
  const [glowColor, setGlowColor] = React.useState('rgba(20, 40, 30, 0.18)');
  React.useEffect(() => {
    const url = musicNow?.artwork;
    if (!url) { setGlowColor('rgba(20, 40, 30, 0.18)'); return; }
    if (Platform.OS !== 'web') return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const size = 24;
        const canvas = document.createElement('canvas');
        canvas.width = size; canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, size, size);
        const data = ctx.getImageData(0, 0, size, size).data;
        let r = 0, g = 0, b = 0, n = 0;
        for (let i = 0; i < data.length; i += 4) {
          if (data[i + 3] < 128) continue;
          r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
        }
        if (n > 0) {
          r = Math.round(r / n); g = Math.round(g / n); b = Math.round(b / n);
          setGlowColor(`rgba(${r}, ${g}, ${b}, 0.16)`);
        }
      } catch {
        setGlowColor('rgba(20, 40, 30, 0.18)');
      }
    };
    img.onerror = () => setGlowColor('rgba(20, 40, 30, 0.18)');
    img.src = url;
  }, [musicNow?.artwork]);
  const activeTabIndex = TABS.findIndex((t) => t.key === tab && !playlistId && !settingsOpen);
  const indicatorX = useSharedValue(0);
  React.useEffect(() => {
    if (tabBarWidth > 0) {
      const w = tabBarWidth / TABS.length;
      indicatorX.value = withSpring(activeTabIndex * w, { damping: 18, stiffness: 180, mass: 0.9 });
    }
  }, [activeTabIndex, tabBarWidth, indicatorX]);
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  // Record history when a new music track starts.
  React.useEffect(() => {
    if (musicNow) pushRecent(musicNow);
  }, [musicNow?.id, pushRecent]);

  // Persist podcast episode progress while a podcast is playing.
  React.useEffect(() => {
    const ep = getPodcastEpisode(music.current?.id ?? '');
    if (!ep) return;
    const pos = music.position;
    void setEpisodeProgress(ep.id, pos);
    if (music.duration > 0 && pos / music.duration > 0.95) {
      void markCompletedEpisode(ep.id, true);
    }
  }, [music.current?.id, Math.floor(music.position), music.duration]);

  // Pausing music whenever a podcast starts is handled by EpisodePlayerProvider's
  // onTakeOver prop, which needs a provider-level hook (see AppInner below).

  // Show the mini player for whichever medium is currently loaded.
  const episodeActive = Boolean(getPodcastEpisode(music.current?.id ?? ''));

  if (!settings.onboardingComplete) {
    return <OnboardingScreen onFinish={() => {}} />;
  }

  return (
    <LinearGradient colors={['#0d1512', '#000000']} style={styles.root}>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: glowColor }, Platform.OS === 'web' ? ({ filter: 'blur(96px)', opacity: 0.35 } as any) : { opacity: 0.18 }]} />
      <StatusBar style="light" />

      <View style={styles.body}>
        <Animated.View key={artistId ?? playlistId ?? (settingsOpen ? 'settings' : tab)} entering={FadeIn.duration(220)} style={{ flex: 1 }}>
          {artistId ? (
            <ArtistScreen artistId={artistId} onBack={() => setArtistId(null)} />
          ) : settingsOpen ? (
            <SettingsScreen onBack={() => setSettingsOpen(false)} initialScreen={settingsInitial as any} />
          ) : playlistId ? (
            <PlaylistScreen id={playlistId} onBack={() => setPlaylistId(null)} />
          ) : tab === 'home' ? (
            <HomeScreen
              onOpenSettings={() => { setSettingsInitial(null); setSettingsOpen(true); }}
              onOpenAccount={() => { setSettingsInitial('account'); setSettingsOpen(true); }}
              onTrackLongPress={setActionTrack}
            />
          ) : tab === 'search' ? (
            <SearchScreen onTrackLongPress={setActionTrack} onOpenArtist={(id) => setArtistId(id)} />
          ) : tab === 'discover' ? (
            <DiscoverScreen />
          ) : tab === 'podcasts' ? (
            <PodcastsScreen onOpenSettings={() => { setSettingsInitial(null); setSettingsOpen(true); }} />
          ) : (
            <LibraryScreen onOpenPlaylist={(id) => setPlaylistId(id)} />
          )}
        </Animated.View>
      </View>

      <View style={[styles.bottomOverlay, { paddingBottom: Math.max(insets.bottom, spacing.sm) }]}>
        <MiniPlayer onOpen={() => setNowPlayingOpen(true)} />
        <Glass style={styles.tabBar} radius={28}>
          <View
            style={StyleSheet.absoluteFill}
            onLayout={(e) => setTabBarWidth(e.nativeEvent.layout.width)}
            pointerEvents="none"
          >
            {tabBarWidth > 0 ? (
              <Animated.View
                style={[
                  styles.activeCapsule,
                  { width: tabBarWidth / TABS.length - 12 },
                  indicatorStyle,
                ]}
              />
            ) : null}
          </View>
          {TABS.map((tb) => {
            const active = tab === tb.key && !playlistId && !settingsOpen;
            return (
              <Pressable
                key={tb.key}
                style={({ pressed }) => [styles.tabItem, pressed && { transform: [{ scale: 0.92 }] }]}
                onPress={() => {
                  setPlaylistId(null);
                  setSettingsOpen(false);
                  setTab(tb.key);
                }}
              >
                <Ionicons
                  name={active ? tb.activeIcon : tb.icon}
                  size={22}
                  color={active ? (tb.key === 'discover' ? colors.accent : colors.text) : colors.textFaint}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive, active && tb.key === 'discover' && { color: colors.accent }]}>{tr(tb.label)}</Text>
              </Pressable>
            );
          })}
        </Glass>
      </View>

      {episodeActive ? (
        <PodcastNowPlayingModal visible={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
      ) : (
        <NowPlayingModal visible={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
      )}
      <TrackActionsSheet track={actionTrack} onClose={() => setActionTrack(null)} />
      <UpdatePopup />
    </LinearGradient>
  );
}

initI18n();

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
        <SafeAreaProvider>
      <SettingsProvider>
        <AccountProvider>
          <UpdateProvider>
            <LibraryProvider>
            <PlayerProvider>
              <ShellInner />
            </PlayerProvider>
          </LibraryProvider>
          </UpdateProvider>
        </AccountProvider>
      </SettingsProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  body: { flex: 1 },
  bottomOverlay: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  tabBar: {
    flexDirection: 'row',
    marginHorizontal: 12,
    marginBottom: 8,
    paddingVertical: 6,
    paddingHorizontal: 6,
  },
  activeCapsule: {
    position: 'absolute',
    top: 6,
    bottom: 6,
    left: 6,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: spacing.xs },
  tabLabel: { color: colors.textFaint, fontSize: 10.5, fontWeight: '600' },
  tabLabelActive: { color: colors.text, fontWeight: '700' },
});
