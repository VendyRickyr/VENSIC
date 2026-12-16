import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Glass } from './src/components/Glass';

import { LibraryProvider, PlayerProvider, useLibrary, usePlayer } from './src/state';
import { EpisodePlayerProvider, useEpisodePlayer } from './src/state/EpisodePlayer';
import { colors, spacing } from './src/theme';
import { HomeScreen } from './src/screens/HomeScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { LibraryScreen, PlaylistScreen } from './src/screens/LibraryScreen';
import { PodcastsScreen } from './src/screens/PodcastsScreen';
import { DiscoverScreen } from './src/screens/DiscoverScreen';
import { SettingsScreen } from './src/screens/SettingsScreen';
import { SettingsProvider, useSettings } from './src/settings';
import { OnboardingScreen } from './src/screens/OnboardingScreen';
import type { Track } from './src/api/audius';
import { MiniPlayer } from './src/components/MiniPlayer';
import { EpisodeMiniPlayer } from './src/components/EpisodeMiniPlayer';
import { NowPlayingModal } from './src/components/NowPlaying';
import { TrackActionsSheet } from './src/components/TrackActionsSheet';

type TabKey = 'home' | 'search' | 'discover' | 'podcasts' | 'library';

const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'search', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
  { key: 'discover', label: 'Discover', icon: 'compass-outline', activeIcon: 'compass' },
  { key: 'podcasts', label: 'Podcasts', icon: 'mic-outline', activeIcon: 'mic' },
  { key: 'library', label: 'Library', icon: 'library-outline', activeIcon: 'library' },
];

function ShellInner() {
  const { settings } = useSettings();
  const insets = useSafeAreaInsets();
  const [tabBarWidth, setTabBarWidth] = useState(0);
  const [tab, setTab] = useState<TabKey>('home');
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [actionTrack, setActionTrack] = useState<Track | null>(null);

  const episode = useEpisodePlayer();
  const { pushRecent } = useLibrary();
  const music = usePlayer();
  const musicNow = music.current;
  const activeTabIndex = TABS.findIndex((t) => t.key === tab && !playlistId && !settingsOpen);
  const indicatorX = useSharedValue(0);
  React.useEffect(() => {
    if (tabBarWidth > 0) {
      const w = tabBarWidth / TABS.length;
      indicatorX.value = withTiming(activeTabIndex * w, { duration: 250 });
    }
  }, [activeTabIndex, tabBarWidth, indicatorX]);
  const indicatorStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: indicatorX.value }],
  }));

  // Record history when a new music track starts.
  React.useEffect(() => {
    if (musicNow) pushRecent(musicNow);
  }, [musicNow?.id, pushRecent]);

  // Pausing music whenever a podcast starts is handled by EpisodePlayerProvider's
  // onTakeOver prop, which needs a provider-level hook (see AppInner below).

  // Show the mini player for whichever medium is currently loaded.
  const episodeActive = Boolean(episode.current);

  if (!settings.onboardingComplete) {
    return <OnboardingScreen onFinish={() => {}} />;
  }

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      <View style={styles.body}>
        <Animated.View key={playlistId ?? (settingsOpen ? 'settings' : tab)} entering={FadeIn.duration(220)} style={{ flex: 1 }}>
          {settingsOpen ? (
            <SettingsScreen onBack={() => setSettingsOpen(false)} />
          ) : playlistId ? (
            <PlaylistScreen id={playlistId} onBack={() => setPlaylistId(null)} />
          ) : tab === 'home' ? (
            <HomeScreen
              onOpenSettings={() => setSettingsOpen(true)}
              onTrackLongPress={setActionTrack}
            />
          ) : tab === 'search' ? (
            <SearchScreen onTrackLongPress={setActionTrack} />
          ) : tab === 'discover' ? (
            <DiscoverScreen />
          ) : tab === 'podcasts' ? (
            <PodcastsScreen />
          ) : (
            <LibraryScreen onOpenPlaylist={(id) => setPlaylistId(id)} />
          )}
        </Animated.View>
      </View>

      <View style={{ paddingBottom: Math.max(insets.bottom, spacing.sm) }}>
        {episodeActive ? (
          <EpisodeMiniPlayer />
        ) : (
          <MiniPlayer onOpen={() => setNowPlayingOpen(true)} />
        )}
        <Glass style={styles.tabBar} radius={28} intensity={60}>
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
          {TABS.map((t) => {
            const active = tab === t.key && !playlistId && !settingsOpen;
            return (
              <Pressable
                key={t.key}
                style={({ pressed }) => [styles.tabItem, pressed && { transform: [{ scale: 0.92 }] }]}
                onPress={() => {
                  setPlaylistId(null);
                  setSettingsOpen(false);
                  setTab(t.key);
                }}
              >
                <Ionicons
                  name={active ? t.activeIcon : t.icon}
                  size={22}
                  color={active ? colors.text : colors.textFaint}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </Glass>
      </View>

      <NowPlayingModal visible={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
      <TrackActionsSheet track={actionTrack} onClose={() => setActionTrack(null)} />
    </View>
  );
}

export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <SettingsProvider>
      <LibraryProvider>
        <PlayerProvider>
          <PodcastLayer>
            <ShellInner />
          </PodcastLayer>
        </PlayerProvider>
      </LibraryProvider>
      </SettingsProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

/**
 * Sits inside PlayerProvider so a podcast start can pause music.
 * Keeps the music player untouched otherwise.
 */
function PodcastLayer({ children }: { children: React.ReactNode }) {
  const music = usePlayer();
  return (
    <EpisodePlayerProvider onTakeOver={music.pause}>{children}</EpisodePlayerProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1, paddingBottom: 96 },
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
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: spacing.xs },
  tabLabel: { color: colors.textFaint, fontSize: 10.5, fontWeight: '600' },
  tabLabelActive: { color: colors.text, fontWeight: '700' },
});
