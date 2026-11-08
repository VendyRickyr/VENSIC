import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
  FlatList,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../state';
import { fetchTrending, GENRES, type Track } from '../api/audius';
import { colors, radius, spacing } from '../theme';
import { SectionHeader, TrackCard, TrackRow, Artwork } from '../components/Track';
import { ErrorState, Loading } from '../components/States';

function greeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

export function HomeScreen() {
  const { play, current } = usePlayer();
  const [tracks, setTracks] = useState<Track[]>([]);
  const [byGenre, setByGenre] = useState<Record<string, Track[]>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      const trending = await fetchTrending(20);
      setTracks(trending);
      setLoading(false);

      const picks = GENRES.slice(0, 4);
      const results = await Promise.allSettled(picks.map((g) => fetchTrending(12, g)));
      const map: Record<string, Track[]> = {};
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') map[picks[i]] = r.value;
      });
      setByGenre(map);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Network error');
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  if (loading) return <Loading label="Loading music from Audius…" />;
  if (error && tracks.length === 0) return <ErrorState message={error} onRetry={load} />;

  const quickPicks = tracks.slice(0, 6);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />
      }
    >
      <Text style={styles.greeting}>{greeting()}</Text>

      <View style={styles.quickGrid}>
        {quickPicks.map((t) => (
          <Pressable
            key={t.id}
            style={styles.quickItem}
            onPress={() => play(t, quickPicks)}
          >
            <Artwork uri={t.artwork} size={48} rounded={radius.sm} />
            <Text style={styles.quickText} numberOfLines={2}>
              {t.title}
            </Text>
          </Pressable>
        ))}
      </View>

      <SectionHeader title="Trending now" />
      <FlatList
        data={tracks}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyExtractor={(t) => t.id}
        contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
        renderItem={({ item }) => (
          <TrackCard
            track={item}
            onPress={() => play(item, tracks)}
            width={144}
          />
        )}
      />

      {Object.entries(byGenre).map(([genre, list]) =>
        list.length === 0 ? null : (
          <View key={genre}>
            <SectionHeader title={genre} />
            <FlatList
              data={list}
              horizontal
              showsHorizontalScrollIndicator={false}
              keyExtractor={(t) => t.id}
              contentContainerStyle={{ paddingHorizontal: spacing.lg, gap: spacing.md }}
              renderItem={({ item }) => (
                <TrackCard track={item} onPress={() => play(item, list)} width={124} />
              )}
            />
          </View>
        ),
      )}

      <SectionHeader title="Up next in rotation" />
      {tracks.slice(6, 16).map((t) => (
        <TrackRow
          key={t.id}
          track={t}
          active={current?.id === t.id}
          onPress={() => play(t, tracks)}
        />
      ))}

      <View style={styles.footer}>
        <Ionicons name="information-circle-outline" size={16} color={colors.textFaint} />
        <Text style={styles.footerText}>
          Audio streamed from Audius · MP3 320 kbps · no ads
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingTop: spacing.xxl + spacing.lg, paddingBottom: spacing.xxl * 2 },
  greeting: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.lg,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg - spacing.xs,
    gap: spacing.sm,
  },
  quickItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.sm,
    width: '48.5%',
    paddingRight: spacing.sm,
    overflow: 'hidden',
  },
  quickText: { color: colors.text, fontSize: 12.5, fontWeight: '600', flex: 1 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xxl,
  },
  footerText: { color: colors.textFaint, fontSize: 11, flex: 1 },
});
