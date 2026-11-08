import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../state';
import { searchTracks, GENRES, type Track } from '../api/audius';
import { colors, radius, spacing } from '../theme';
import { TrackRow } from '../components/Track';
import { EmptyState, ErrorState } from '../components/States';

export function SearchScreen() {
  const { play, current } = usePlayer();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  const runSearch = useCallback(async (q: string) => {
    if (!q.trim()) {
      setResults([]);
      setError(null);
      return;
    }
    const id = ++reqId.current;
    setLoading(true);
    setError(null);
    try {
      const found = await searchTracks(q, 30);
      if (id === reqId.current) setResults(found);
    } catch (e) {
      if (id === reqId.current) setError(e instanceof Error ? e.message : 'Search failed');
    } finally {
      if (id === reqId.current) setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => void runSearch(query), 420);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [query, runSearch]);

  return (
    <View style={styles.root}>
      <Text style={styles.heading}>Search</Text>

      <View style={styles.searchBar}>
        <Ionicons name="search" size={18} color={colors.textFaint} />
        <TextInput
          style={styles.input}
          placeholder="Songs, artists, moods…"
          placeholderTextColor={colors.textFaint}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          returnKeyType="search"
        />
        {query.length > 0 ? (
          <Pressable onPress={() => setQuery('')} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.textFaint} />
          </Pressable>
        ) : null}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.accent} />
        </View>
      ) : error ? (
        <ErrorState message={error} onRetry={() => runSearch(query)} />
      ) : query.trim() === '' ? (
        <>
          <Text style={styles.subheading}>Browse genres</Text>
          <View style={styles.genreGrid}>
            {GENRES.map((g, i) => (
              <Pressable
                key={g}
                style={[styles.genreTile, { backgroundColor: tileColor(i) }]}
                onPress={() => setQuery(g)}
              >
                <Text style={styles.genreText}>{g}</Text>
              </Pressable>
            ))}
          </View>
        </>
      ) : results.length === 0 ? (
        <EmptyState
          icon="search-outline"
          title="No results"
          subtitle={`Nothing matched “${query}”. Try an artist name or a genre.`}
        />
      ) : (
        <FlatList
          data={results}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingBottom: spacing.xxl * 2 }}
          ListHeaderComponent={
            <Text style={styles.resultCount}>{results.length} results</Text>
          }
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              active={current?.id === item.id}
              onPress={() => play(item, results)}
            />
          )}
        />
      )}
    </View>
  );
}

const TILE_COLORS = ['#8B2E4A', '#2E5A8B', '#7A4B1E', '#2E7A52', '#5B3E96', '#8B6F1E', '#1E6B7A', '#7A2E7A', '#3E6B8B', '#7A5B2E'];

function tileColor(i: number): string {
  return TILE_COLORS[i % TILE_COLORS.length];
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  heading: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    marginBottom: spacing.lg,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceHigh,
    marginHorizontal: spacing.lg,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 44,
    marginBottom: spacing.lg,
  },
  input: { flex: 1, color: colors.text, fontSize: 15 },
  subheading: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    paddingHorizontal: spacing.lg,
    marginBottom: spacing.md,
  },
  genreGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: spacing.lg - spacing.xs,
    gap: spacing.sm,
  },
  genreTile: {
    width: '48.5%',
    height: 70,
    borderRadius: radius.sm,
    padding: spacing.md,
    justifyContent: 'flex-end',
  },
  genreText: { color: '#fff', fontSize: 14, fontWeight: '800' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  resultCount: {
    color: colors.textDim,
    fontSize: 12,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
  },
});
