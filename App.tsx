import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Platform } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn } from 'react-native-reanimated';
import { Glass } from './src/components/Glass';

import { LibraryProvider, PlayerProvider } from './src/state';
import { colors, spacing } from './src/theme';
import { HomeScreen } from './src/screens/HomeScreen';
import { SearchScreen } from './src/screens/SearchScreen';
import { LibraryScreen, PlaylistScreen } from './src/screens/LibraryScreen';
import { MiniPlayer } from './src/components/MiniPlayer';
import { NowPlayingModal } from './src/components/NowPlaying';
import { TrackActionsSheet } from './src/components/TrackActionsSheet';

type TabKey = 'home' | 'search' | 'library';

const TABS: { key: TabKey; label: string; icon: keyof typeof Ionicons.glyphMap; activeIcon: keyof typeof Ionicons.glyphMap }[] = [
  { key: 'home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { key: 'search', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
  { key: 'library', label: 'Library', icon: 'library-outline', activeIcon: 'library' },
];

function Shell() {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<TabKey>('home');
  const [playlistId, setPlaylistId] = useState<string | null>(null);
  const [nowPlayingOpen, setNowPlayingOpen] = useState(false);

  return (
    <View style={styles.root}>
      <StatusBar style="light" />

      <View style={styles.body}>
        <Animated.View key={playlistId ?? tab} entering={FadeIn.duration(220)} style={{ flex: 1 }}>
          {playlistId ? (
            <PlaylistScreen id={playlistId} onBack={() => setPlaylistId(null)} />
          ) : tab === 'home' ? (
            <HomeScreen />
          ) : tab === 'search' ? (
            <SearchScreen />
          ) : (
            <LibraryScreen onOpenPlaylist={(id) => setPlaylistId(id)} />
          )}
        </Animated.View>
      </View>

      <View style={{ paddingBottom: Math.max(insets.bottom, spacing.sm) }}>
        <MiniPlayer onOpen={() => setNowPlayingOpen(true)} />
        <Glass style={styles.tabBar} radius={0} intensity={50}>
          {TABS.map((t) => {
            const active = tab === t.key && !playlistId;
            return (
              <Pressable
                key={t.key}
                style={styles.tabItem}
                onPress={() => {
                  setPlaylistId(null);
                  setTab(t.key);
                }}
              >
                <Ionicons
                  name={active ? t.activeIcon : t.icon}
                  size={23}
                  color={active ? colors.text : colors.textFaint}
                />
                <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
              </Pressable>
            );
          })}
        </Glass>
      </View>

      <NowPlayingModal visible={nowPlayingOpen} onClose={() => setNowPlayingOpen(false)} />
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <LibraryProvider>
        <PlayerProvider>
          <Shell />
        </PlayerProvider>
      </LibraryProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  tabBar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
    paddingTop: spacing.sm,
    ...Platform.select({ android: { paddingBottom: 2 } }),
  },
  tabItem: { flex: 1, alignItems: 'center', gap: 3, paddingVertical: spacing.xs },
  tabLabel: { color: colors.textFaint, fontSize: 10.5, fontWeight: '600' },
  tabLabelActive: { color: colors.text },
});
