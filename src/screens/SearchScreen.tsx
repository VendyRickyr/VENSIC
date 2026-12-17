'use no memo';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  FlatList,
  Pressable,
  ActivityIndicator,
  ScrollView,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Swipeable from 'react-native-gesture-handler/ReanimatedSwipeable';
import { saveOffline } from '../offline';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { usePlayer, useLibrary } from '../state';
import { searchTracks } from '../api/audius';
import { searchYouTubeMusic } from '../api/youtube';
import { searchJioSaavn } from '../api/jiosaavn';
import { searchAddons } from '../api/addons';
import { useSettings } from '../settings';
import { colors, radius, spacing } from '../theme';
import { Glass } from '../components/Glass';
import { TrackRow, Artwork } from '../components/Track';
import {
  CATEGORIES,
  TRENDING_KEYWORDS,
  FILTER_CHIPS,
  type FilterChip,
  suggest,
  highlightMatch,
  searchAlbumsAll as searchAlbums,
  searchArtistsAll as searchArtists,
  searchPlaylistsAll as searchPlaylists,
  searchPodcastsAll as searchPodcasts,
  searchChannelsAll as searchChannels,
  searchMockTracksAll,
  didYouMean,
  MOCK_TRACKS,
} from '../searchService';

const HISTORY_KEY = 'vensic.searchHistory.v1';
const MAX_HISTORY = 10;

type Track = import('../api/audius').Track;

export function SearchScreen({ onTrackLongPress, onOpenArtist }: { onTrackLongPress?: (track: Track) => void; onOpenArtist?: (id: string) => void } = {}) {
  const { play, current, addToQueue, addToQueueNext } = usePlayer();
  const { library, addToPlaylist } = useLibrary();
  const { settings } = useSettings();
  const inputRef = useRef<any>(null);
  const [query, setQuery] = useState('');
  const [submitted, setSubmitted] = useState('');
  const [filter, setFilter] = useState<FilterChip>('Semua');
  const [tracks, setTracks] = useState<Track[]>([]);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [history, setHistory] = useState<string[]>([]);
  const [visibleCount, setVisibleCount] = useState(20);
  const [voiceSupported] = useState(() => {
    const SR = (globalThis as any)?.SpeechRecognition || (globalThis as any)?.webkitSpeechRecognition;
    return Boolean(SR);
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reqId = useRef(0);

  // Load history
  useEffect(() => {
    AsyncStorage.getItem(HISTORY_KEY)
      .then((raw) => {
        if (raw) setHistory(JSON.parse(raw));
      })
      .catch(() => {});
  }, []);

  const persistHistory = (next: string[]) => {
    setHistory(next);
    AsyncStorage.setItem(HISTORY_KEY, JSON.stringify(next)).catch(() => {});
  };

  const addToHistory = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    const next = [trimmed, ...history.filter((h) => h.toLowerCase() !== trimmed.toLowerCase())].slice(0, MAX_HISTORY);
    persistHistory(next);
  };

  const clearHistory = () => persistHistory([]);

  const removeFromHistory = (q: string) => persistHistory(history.filter((h) => h !== q));

  const runSearch = useCallback(
    async (q: string) => {
      if (!q.trim()) {
        setTracks([]);
        setLoading(false);
        return;
      }
      const id = ++reqId.current;
      setLoading(true);
      try {
        const [audius, youtube, jio, addons] = await Promise.allSettled([
          searchTracks(q, 20),
          searchYouTubeMusic(q, 15),
          settings.jiosaavnEnabled ? searchJioSaavn(q, 15) : Promise.resolve([] as Track[]),
          settings.addons.length ? searchAddons(settings.addons, q, 8, settings.audioQuality) : Promise.resolve({ tracks: [] as Track[], errors: [] as string[] }),
        ]);
        if (id !== reqId.current) return;
        const pick = (r: any) => (r.status === 'fulfilled' ? (Array.isArray(r.value) ? r.value : r.value?.tracks ?? []) : []);
        setTracks([...pick(addons), ...pick(jio), ...pick(youtube), ...pick(audius)]);
      } catch {
        if (id === reqId.current) setTracks([]);
      } finally {
        if (id === reqId.current) setLoading(false);
      }
    },
    [settings.addons, settings.jiosaavnEnabled, settings.audioQuality],
  );

  // Debounce suggestions + live results while typing
  useEffect(() => {
    if (timer.current) clearTimeout(timer.current);
    if (!query.trim()) {
      setTimeout(() => {
        setSuggestions([]);
        if (!submitted) setTracks([]);
      }, 0);
      return;
    }
    timer.current = setTimeout(() => {
      setSuggestions(suggest(query, tracks.length ? tracks : []));
      if (!submitted) void runSearch(query);
    }, 200);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [query]);

  const onSubmit = (q: string) => {
    const trimmed = q.trim();
    if (!trimmed) return;
    setVisibleCount(20);
    setSubmitted(trimmed);
    setQuery(trimmed);
    addToHistory(trimmed);
    void runSearch(trimmed);
    inputRef.current?.blur();
  };

  const startVoice = () => {
    const SR = (globalThis as any).SpeechRecognition || (globalThis as any).webkitSpeechRecognition;
    if (!SR) return;
    const rec = new SR();
    rec.lang = 'id-ID';
    rec.onresult = (e: any) => {
      const text = e.results?.[0]?.[0]?.transcript ?? '';
      setQuery(text);
      onSubmit(text);
    };
    rec.start();
  };

  const showContextMenu = (track: Track) => {
    const buttons: any[] = [
      { text: 'Putar', onPress: () => play(track, filteredTracks) },
      { text: 'Putar berikutnya', onPress: () => addToQueueNext(track) },
      { text: 'Tambah ke antrean', onPress: () => addToQueue(track) },
      { text: 'Tambah ke playlist', onPress: () => {
        if (library.playlists.length === 0) { Alert.alert('Playlist', 'Belum ada playlist.'); return; }
        const opts: any[] = library.playlists.map((p) => ({
          text: p.name,
          onPress: () => addToPlaylist(p.id, track),
        }));
        opts.push({ text: 'Batal', style: 'cancel' });
        Alert.alert('Tambah ke playlist', 'Pilih playlist', opts);
      } },
      { text: 'Unduh', onPress: async () => { try { await saveOffline(track); Alert.alert('Offline', 'Lagu diunduh.'); } catch { Alert.alert('Offline', 'Gagal mengunduh.'); } } },
      { text: 'Lihat artis', onPress: () => Alert.alert('Artis', track.artist) },
      { text: 'Lihat album', onPress: () => Alert.alert('Album', 'Informasi album tidak tersedia untuk lagu ini.') },
      { text: 'Batal', style: 'cancel' },
    ];
    Alert.alert(track.title, track.artist, buttons);
  };

  const isLibraryFilter = filter === 'Perpustakaan saya';

  const mockTrackResults = searchMockTracksAll(MOCK_TRACKS, submitted || query);
  const mergedTracks = [...mockTrackResults, ...tracks];
  const filteredTracks = isLibraryFilter
    ? mergedTracks.filter((t) => Boolean(library.liked?.[t.id]))
    : mergedTracks;

  const albums = searchAlbums(submitted || query);
  const artists = searchArtists(submitted || query);
  const playlists = searchPlaylists(submitted || query);
  const podcasts = searchPodcasts(submitted || query);
  const channels = searchChannels(submitted || query);

  // Empty state (no query)
  if (!query.trim() && !submitted) {
    return (
      <View style={styles.root}>
        <Text style={styles.title}>Cari</Text>
        <Glass style={styles.searchBar} radius={radius.full}>
          <Ionicons name="search" size={18} color={colors.textFaint} />
          <TextInput
            ref={inputRef}
            style={styles.input}
            placeholder="Lagu, artis, album, playlist"
            placeholderTextColor={colors.textFaint}
            value={query}
            onChangeText={setQuery}
            autoCorrect={false}
            returnKeyType="search"
            onSubmitEditing={() => onSubmit(query)}
            autoFocus
          />
          {voiceSupported ? (
            <Pressable onPress={startVoice} hitSlop={10}>
              <Ionicons name="mic" size={18} color={colors.textFaint} />
            </Pressable>
          ) : null}
        </Glass>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {history.length > 0 ? (
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Pencarian terakhir</Text>
                <Pressable onPress={clearHistory}>
                  <Text style={styles.clearAll}>Hapus semua</Text>
                </Pressable>
              </View>
              {history.map((h) => (
                <Pressable key={h} style={styles.historyRow} onPress={() => onSubmit(h)}>
                  <Ionicons name="time-outline" size={16} color={colors.textFaint} />
                  <Text style={styles.historyText}>{h}</Text>
                  <Pressable onPress={() => removeFromHistory(h)} hitSlop={10}>
                    <Ionicons name="close" size={16} color={colors.textFaint} />
                  </Pressable>
                </Pressable>
              ))}
            </View>
          ) : null}

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Sedang tren</Text>
            <View style={styles.chipsWrap}>
              {TRENDING_KEYWORDS.map((k) => (
                <Pressable key={k} style={styles.trendChip} onPress={() => onSubmit(k)}>
                  <Text style={styles.trendChipText}>{k}</Text>
                </Pressable>
              ))}
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Jelajahi kategori</Text>
            <View style={styles.catGrid}>
              {CATEGORIES.map((c) => (
                <Pressable key={c.id} style={[styles.catCard, { backgroundColor: c.color }]} onPress={() => onSubmit(c.label)}>
                  <Text style={styles.catLabel}>{c.label}</Text>
                  {c.artwork ? <View style={styles.catArt} /> : null}
                </Pressable>
              ))}
            </View>
          </View>
          <View style={{ height: 130 }} />
        </ScrollView>
      </View>
    );
  }

  const activeQuery = submitted || query;

  // Suggestions while typing (not submitted)
  const showSuggestions = !submitted && query.trim().length > 0;

  return (
    <View style={styles.root}>
      <Text style={styles.title}>Cari</Text>
      <Glass style={styles.searchBar} radius={radius.full}>
        <Ionicons name="search" size={18} color={colors.textFaint} />
        <TextInput
          ref={inputRef}
          style={styles.input}
          placeholder="Lagu, artis, album, playlist"
          placeholderTextColor={colors.textFaint}
          value={query}
          onChangeText={(t) => {
            setQuery(t);
            if (submitted) setSubmitted('');
          }}
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={() => onSubmit(query)}
          autoFocus={false}
        />
        {query.length > 0 ? (
          <Pressable onPress={() => { setQuery(''); setSubmitted(''); setTracks([]); }} hitSlop={10}>
            <Ionicons name="close-circle" size={18} color={colors.textFaint} />
          </Pressable>
        ) : null}
        {voiceSupported ? (
          <Pressable onPress={startVoice} hitSlop={10}>
            <Ionicons name="mic" size={18} color={colors.textFaint} />
          </Pressable>
        ) : null}
      </Glass>

      {showSuggestions ? (
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {suggestions.map((s) => (
            <Pressable key={s} style={styles.suggestionRow} onPress={() => onSubmit(s)}>
              <Ionicons name="search" size={16} color={colors.textFaint} />
              <Text style={styles.suggestionText}>
                {highlightMatch(s, query).map((p, i) => (
                  <Text key={i} style={p.bold ? styles.suggestionBold : undefined}>{p.text}</Text>
                ))}
              </Text>
              <Pressable onPress={() => setQuery(s)} hitSlop={10}>
                <Ionicons name="arrow-up" size={16} color={colors.textFaint} style={{ transform: [{ rotate: '45deg' }] }} />
              </Pressable>
            </Pressable>
          ))}
          {/* Live results small */}
          {filteredTracks.slice(0, 5).map((t) => (
            <SwipeableTrackRow key={t.id} track={t} active={current?.id === t.id} onPress={() => play(t, filteredTracks)} onLongPress={() => showContextMenu(t)} />
          ))}
          <View style={{ height: 130 }} />
        </ScrollView>
      ) : (
        <>
          {/* Filter chips */}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
            {FILTER_CHIPS.map((c) => {
              const active = filter === c;
              if (active) {
                return (
                  <Pressable key={c} onPress={() => { setFilter(c); setVisibleCount(20); }} style={[styles.filterChip, styles.filterChipActive]}>
                    <Text style={[styles.filterChipText, styles.filterChipTextActive]}>{c}</Text>
                  </Pressable>
                );
              }
              return (
                <Glass key={c} style={styles.filterChip} radius={radius.full}>
                  <Pressable onPress={() => { setFilter(c); setVisibleCount(20); }} style={StyleSheet.absoluteFill}>
                    <View style={styles.chipInner}>
                      <Text style={styles.filterChipText}>{c}</Text>
                    </View>
                  </Pressable>
                </Glass>
              );
            })}
          </ScrollView>

          {loading ? (
            <View style={styles.center}>
              <ActivityIndicator color={colors.accent} />
            </View>
          ) : filteredTracks.length === 0 && albums.length === 0 && artists.length === 0 && playlists.length === 0 && podcasts.length === 0 && channels.length === 0 ? (
            <View style={styles.emptyWrap}>
              <Ionicons name="search-outline" size={64} color={colors.textFaint} />
              <Text style={styles.emptyTitle}>{`Tidak ada hasil untuk '${activeQuery}'`}</Text>
              {didYouMean(activeQuery, [...artists.map((a: any) => a.name), ...albums.map((a: any) => a.title), ...filteredTracks.map((t: any) => t.title)]) ? (
                <Text style={styles.emptySub}>{`Maksudmu: ${didYouMean(activeQuery, [...artists.map((a: any) => a.name), ...albums.map((a: any) => a.title), ...filteredTracks.map((t: any) => t.title)])}`}</Text>
              ) : (
                <Text style={styles.emptySub}>Periksa ejaan atau coba kata kunci lain.</Text>
              )}
              <Pressable onPress={() => { setQuery(''); setSubmitted(''); setTracks([]); }} style={styles.clearBtn}>
                <Text style={styles.clearBtnText}>Hapus pencarian</Text>
              </Pressable>
              <Pressable onPress={() => { const url = `https://www.youtube.com/results?search_query=${encodeURIComponent(activeQuery)}`; if (typeof window !== 'undefined') window.open(url, '_blank'); }} style={[styles.clearBtn, { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.textDim }]}>
                <Text style={[styles.clearBtnText, { color: colors.text }]}>Cari di YouTube</Text>
              </Pressable>
            </View>
          ) : filter === 'Semua' ? (
            <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
              {/* Top result */}
              {filteredTracks[0] ? (
                <Pressable style={styles.topResult} onPress={() => play(filteredTracks[0], filteredTracks)}>
                  <Artwork uri={filteredTracks[0].artwork} size={96} rounded={radius.md} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.topLabel}>Lagu teratas</Text>
                    <Text style={styles.topTitle}>{filteredTracks[0].title}</Text>
                    <Text style={styles.topSub}>{filteredTracks[0].artist}</Text>
                  </View>
                  <Ionicons name="play-circle" size={40} color={colors.accent} />
                </Pressable>
              ) : null}
              <Section title="Lagu" items={filteredTracks.slice(0, 5)} onSeeAll={() => { setFilter('Lagu'); setVisibleCount(20); }} renderItem={(t: Track) => (
                <SwipeableTrackRow key={t.id} track={t} active={current?.id === t.id} onPress={() => play(t, filteredTracks)} onLongPress={() => showContextMenu(t)} />
              )} />
              <Section title="Album" items={albums.slice(0, 5)} onSeeAll={() => { setFilter('Album'); setVisibleCount(20); }} renderItem={(a: any) => (
                <AlbumRow key={a.id} album={a} />
              )} horizontal />
              <Section title="Artis" items={artists.slice(0, 5)} onSeeAll={() => { setFilter('Artis'); setVisibleCount(20); }} renderItem={(a: any) => (
                <ArtistRow key={a.id} artist={a} onPress={() => onOpenArtist?.(a.id)} />
              )} horizontal />
              <Section title="Playlist" items={playlists.slice(0, 5)} onSeeAll={() => { setFilter('Playlist'); setVisibleCount(20); }} renderItem={(p: any) => (
                <PlaylistRow key={p.id} playlist={p} />
              )} horizontal />
              {channels.length ? (
                <Section title="Channel" items={channels.slice(0, 5)} onSeeAll={() => {}} renderItem={(c: any) => (
                  <View key={c.id} style={styles.row}>
                    <View style={styles.avatar}>{c.thumbnail ? <Artwork uri={c.thumbnail} size={48} rounded={24} /> : null}</View>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{c.title}</Text>
                      <Text style={styles.rowSub}>Channel • {c.subscriberCount.toLocaleString()} subscriber</Text>
                    </View>
                  </View>
                )} />
              ) : null}
              <View style={{ height: 130 }} />
            </ScrollView>
          ) : filter === 'Lagu' ? (
            <FlatList
              data={filteredTracks.slice(0, visibleCount)}
              keyExtractor={(t, i) => `${t.id}-${i}`}
              contentContainerStyle={{ paddingBottom: 160 }}
              onEndReached={() => setVisibleCount((v) => v + 20)}
              onEndReachedThreshold={0.4}
              ListFooterComponent={visibleCount < filteredTracks.length ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} /> : undefined}
              renderItem={({ item }) => (
                <SwipeableTrackRow track={item} active={current?.id === item.id} onPress={() => play(item, filteredTracks)} onLongPress={() => showContextMenu(item)} />
              )}
            />
          ) : filter === 'Album' ? (
            <FlatList
              data={albums.slice(0, visibleCount)}
              keyExtractor={(a, i) => `${a.id}-${i}`}
              numColumns={2}
              contentContainerStyle={{ paddingBottom: 160, paddingHorizontal: spacing.lg }}
              onEndReached={() => setVisibleCount((v) => v + 20)}
              onEndReachedThreshold={0.4}
              ListFooterComponent={visibleCount < albums.length ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} /> : undefined}
              renderItem={({ item }) => <AlbumCard album={item} />}
            />
          ) : filter === 'Artis' ? (
            <FlatList
              data={artists.slice(0, visibleCount)}
              keyExtractor={(a, i) => `${a.id}-${i}`}
              contentContainerStyle={{ paddingBottom: 160 }}
              onEndReached={() => setVisibleCount((v) => v + 20)}
              onEndReachedThreshold={0.4}
              ListFooterComponent={visibleCount < artists.length ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} /> : undefined}
              renderItem={({ item }) => <ArtistRow artist={item} onPress={() => onOpenArtist?.(item.id)} />}
            />
          ) : filter === 'Playlist' ? (
            <FlatList
              data={playlists.slice(0, visibleCount)}
              keyExtractor={(p, i) => `${p.id}-${i}`}
              contentContainerStyle={{ paddingBottom: 160 }}
              onEndReached={() => setVisibleCount((v) => v + 20)}
              onEndReachedThreshold={0.4}
              ListFooterComponent={visibleCount < playlists.length ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} /> : undefined}
              renderItem={({ item }) => <PlaylistRow playlist={item} />}
            />
          ) : filter === 'Podcast' ? (
            <FlatList
              data={podcasts.slice(0, visibleCount)}
              keyExtractor={(p, i) => `${p.id}-${i}`}
              contentContainerStyle={{ paddingBottom: 160 }}
              onEndReached={() => setVisibleCount((v) => v + 20)}
              onEndReachedThreshold={0.4}
              ListFooterComponent={visibleCount < podcasts.length ? <ActivityIndicator color={colors.accent} style={{ marginVertical: spacing.md }} /> : undefined}
              renderItem={({ item }) => <PodcastRow podcast={item} />}
            />
          ) : (
            <View style={styles.emptyWrap}>
              <Text style={styles.emptySub}>Tidak ada hasil untuk filter ini.</Text>
            </View>
          )}
        </>
      )}
    </View>
  );
}

function SwipeableTrackRow({ track, active, onPress, onLongPress }: { track: Track; active: boolean; onPress: () => void; onLongPress: () => void }) {
  const { addToQueue } = usePlayer();
  const renderLeftActions = () => (
    <View style={styles.swipeAction}>
      <Ionicons name="add-circle" size={22} color={colors.text} />
      <Text style={styles.swipeActionText}>Antrean</Text>
    </View>
  );
  return (
    <Swipeable
      renderLeftActions={renderLeftActions}
      onSwipeableOpen={() => addToQueue(track)}
      overshootLeft={false}
    >
      <TrackRow track={track} active={active} onPress={onPress} onLongPress={onLongPress} />
    </Swipeable>
  );
}

function Section({ title, items, onSeeAll, renderItem, horizontal }: any) {
  if (!items || items.length === 0) return null;
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        <Pressable onPress={onSeeAll}><Text style={styles.seeAll}>Lihat semua</Text></Pressable>
      </View>
      {horizontal ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
          {items.map((it: any) => renderItem(it))}
        </ScrollView>
      ) : (
        items.map((it: any) => renderItem(it))
      )}
    </View>
  );
}

function AlbumRow({ album }: any) {
  return (
    <View style={styles.row}>
      <Artwork uri={album.artwork} size={48} rounded={6} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{album.title}</Text>
        <Text style={styles.rowSub}>Album • {album.artist} • {album.year}</Text>
      </View>
    </View>
  );
}

function AlbumCard({ album }: any) {
  return (
    <View style={styles.albumCard}>
      <Artwork uri={album.artwork} size={120} rounded={8} />
      <Text style={styles.albumTitle} numberOfLines={1}>{album.title}</Text>
      <Text style={styles.rowSub} numberOfLines={1}>{album.artist} • {album.year}</Text>
    </View>
  );
}

function ArtistRow({ artist, onPress }: any) {
  const [following, setFollowing] = useState(artist.following);
  return (
    <Pressable style={styles.row} onPress={onPress}>
      <View style={styles.avatar}>
        {artist.avatar ? <Artwork uri={artist.avatar} size={48} rounded={24} /> : null}
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{artist.name}</Text>
        <Text style={styles.rowSub}>Artis • {artist.listeners.toLocaleString()} pendengar</Text>
      </View>
      <Pressable onPress={() => setFollowing(!following)} style={[styles.followBtn, following && styles.followingBtn]}>
        <Text style={[styles.followText, following && styles.followingText]}>{following ? 'Following' : 'Ikuti'}</Text>
      </Pressable>
    </Pressable>
  );
}

function PlaylistRow({ playlist }: any) {
  return (
    <View style={styles.row}>
      <Artwork uri={playlist.artwork} size={48} rounded={6} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{playlist.title}</Text>
        <Text style={styles.rowSub}>Playlist • {playlist.owner} • {playlist.trackCount} lagu</Text>
      </View>
    </View>
  );
}

function PodcastRow({ podcast }: any) {
  return (
    <View style={styles.row}>
      <Artwork uri={podcast.artwork} size={48} rounded={6} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle}>{podcast.title}</Text>
        <Text style={styles.rowSub}>Podcast • {podcast.author}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  title: { color: colors.text, fontSize: 32, fontWeight: '800', paddingHorizontal: spacing.lg, paddingTop: spacing.xxl + spacing.lg, marginBottom: spacing.lg },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    height: 44,
    marginBottom: spacing.lg,
    overflow: 'hidden',
  },
  input: { flex: 1, color: colors.text, fontSize: 15 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  section: { marginBottom: spacing.lg },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  seeAll: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  clearAll: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  historyRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  historyText: { color: colors.text, fontSize: 14, flex: 1 },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  trendChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.10)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)' },
  trendChipText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catCard: { width: '48.5%', height: 80, borderRadius: radius.md, padding: spacing.md, justifyContent: 'flex-end', overflow: 'hidden' },
  catLabel: { color: '#fff', fontSize: 15, fontWeight: '800' },
  catArt: { position: 'absolute', right: -10, top: -10, width: 60, height: 60, opacity: 0.4 },
  suggestionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.08)' },
  suggestionText: { color: colors.text, fontSize: 14, flex: 1 },
  suggestionBold: { fontWeight: '800' },
  chipsRow: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.md },
  filterChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, overflow: 'hidden' },
  chipInner: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  filterChipActive: { backgroundColor: colors.text },
  filterChipText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  filterChipTextActive: { color: colors.bg },
  topResult: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: radius.md, backgroundColor: 'rgba(255,255,255,0.06)', marginBottom: spacing.lg },
  topLabel: { color: colors.textFaint, fontSize: 11, fontWeight: '700', textTransform: 'uppercase' },
  topTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  topSub: { color: colors.textDim, fontSize: 13 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '600' },
  rowSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  avatar: { width: 48, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: colors.surfaceHigh },
  followBtn: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, borderWidth: 1, borderColor: colors.accent },
  followingBtn: { backgroundColor: colors.accent },
  followText: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  followingText: { color: colors.text },
  albumCard: { width: 140, marginRight: spacing.md },
  albumTitle: { color: colors.text, fontSize: 13, fontWeight: '700', marginTop: spacing.xs },
  emptyWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.xl },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700', textAlign: 'center' },
  emptySub: { color: colors.textDim, fontSize: 13, textAlign: 'center' },
  clearBtn: { paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.accent },
  clearBtnText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  swipeAction: { position: 'absolute', left: 0, top: 0, bottom: 0, width: 120, backgroundColor: colors.accent, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, borderRadius: radius.sm },
  swipeActionText: { color: colors.text, fontSize: 12, fontWeight: '700' },
});
