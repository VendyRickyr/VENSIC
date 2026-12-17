import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  FlatList,
  Alert,
  Modal,
  TextInput,
  Platform,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLibrary, usePlayer, useTrackCache, type Playlist } from '../state';
import { colors, radius, spacing } from '../theme';
import { Artwork, TrackRow } from '../components/Track';
import { EmptyState } from '../components/States';
import { Glass } from '../components/Glass';
import { Avatar } from '../components/Avatar';
import { AccountPopup } from '../components/AccountPopup';
import { getPodcastShow, getFollowedShowsIds } from '../podcastService';
import type { PodcastShowDetail } from '../podcastService';
import { listOffline, removeOffline, type OfflineEntry } from '../offline';
import type { Track } from '../api/audius';
import AsyncStorage from '@react-native-async-storage/async-storage';

type Tab = 'liked' | 'playlists' | 'recent' | 'offline' | 'podcasts';
type FilterChip = 'Semua' | 'Playlist' | 'Album' | 'Artis' | 'Lagu' | 'Podcast';
type SortMode = 'recent' | 'az' | 'za' | 'played';

export function LibraryScreen({ onOpenPlaylist }: { onOpenPlaylist: (id: string) => void }) {
  const { library, toggleLike, createPlaylist, deletePlaylist } = useLibrary();
  const { play: playTrack, current } = usePlayer();
  const resolve = useTrackCache();
  const [tab, setTab] = useState<Tab>('liked');
  const [filter, setFilter] = useState<FilterChip>('Semua');
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState<SortMode>('recent');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [coverColor, setCoverColor] = useState('#E91E63');
  const [offlineEntries, setOfflineEntries] = useState<OfflineEntry[]>([]);
  const [podcastShows, setPodcastShows] = useState<PodcastShowDetail[]>([]);
  const [accountOpen, setAccountOpen] = useState(false);
  const [statsOpen, setStatsOpen] = useState(false);
  const [localFiles, setLocalFiles] = useState<{ name: string; uri: string }[]>([]);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadOffline = useCallback(async () => {
    const index = await listOffline();
    setOfflineEntries(Object.values(index));
  }, []);

  const loadPodcasts = useCallback(async () => {
    const ids = await getFollowedShowsIds();
    const shows = ids.map((id) => getPodcastShow(id)).filter(Boolean) as PodcastShowDetail[];
    setPodcastShows(shows);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void loadOffline();
    void loadPodcasts();
  }, [loadOffline, loadPodcasts]);

  const likedTracks = useMemo(() => Object.values(library.liked), [library.liked]);
  const recentTracks = useMemo(() => library.recent, [library.recent]);
  const playlists = useMemo(() => library.playlists, [library.playlists]);

  const offlineTracks: Track[] = useMemo(
    () =>
      offlineEntries.map((e) => ({
        id: e.id,
        title: e.title,
        artist: e.artist,
        artistHandle: '',
        artwork: e.artwork,
        duration: e.duration,
        genre: null,
        playCount: 0,
        favoriteCount: 0,
        permalink: '',
        streamUrl: e.uri,
        bpm: null,
        mood: null,
        gated: false,
      })),
    [offlineEntries],
  );

  const filteredPlaylists = useMemo(() => {
    const q = query.trim().toLowerCase();
    let list = [...playlists];
    if (q) list = list.filter((p) => p.name.toLowerCase().includes(q));
    if (sort === 'az') list.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'za') list.sort((a, b) => b.name.localeCompare(a.name));
    if (sort === 'recent') list.sort((a, b) => b.createdAt - a.createdAt);
    return list;
  }, [playlists, query, sort]);

  const filteredLiked = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return likedTracks;
    return likedTracks.filter((t) => t.title.toLowerCase().includes(q) || t.artist.toLowerCase().includes(q));
  }, [likedTracks, query]);

  const totalMinutes = useMemo(() => {
    const secs = [...recentTracks, ...likedTracks].reduce((acc, t) => acc + (t.duration || 0), 0);
    return Math.round(secs / 60);
  }, [recentTracks, likedTracks]);

  const topTracks = useMemo(() => [...likedTracks].slice(0, 5), [likedTracks]);
  const topArtists = useMemo(() => {
    const map = new Map<string, number>();
    for (const t of likedTracks) map.set(t.artist, (map.get(t.artist) || 0) + 1);
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 5);
  }, [likedTracks]);

  const submitPlaylist = () => {
    const created = createPlaylist(newName);
    setNewName('');
    setNewDesc('');
    setCreating(false);
    onOpenPlaylist(created.id);
  };

  const handleLocalPick = (e: any) => {
    const files = e?.target?.files;
    if (!files) return;
    const next: { name: string; uri: string }[] = [];
    for (const f of Array.from(files)) {
      const file = f as File;
      const uri = URL.createObjectURL(file);
      next.push({ name: file.name, uri });
    }
    setLocalFiles((prev) => [...prev, ...next]);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const playLocal = (f: { name: string; uri: string }) => {
    const track: Track = {
      id: `local:${f.name}`,
      title: f.name.replace(/\.[^.]+$/, ''),
      artist: 'Lokal',
      artistHandle: '',
      artwork: null,
      duration: 0,
      genre: null,
      playCount: 0,
      favoriteCount: 0,
      permalink: '',
      streamUrl: f.uri,
      bpm: null,
      mood: null,
      gated: false,
    } as any;
    playTrack(track, [track]);
  };

  const shortcutCards = [
    { key: 'liked', label: 'Lagu Disukai', icon: 'heart', count: likedTracks.length, color: '#E91E63' },
    { key: 'downloads', label: 'Unduhan', icon: 'download', count: offlineTracks.length, color: '#3B82F6' },
    { key: 'recent', label: 'Riwayat', icon: 'time', count: recentTracks.length, color: '#F59E0B' },
    { key: 'local', label: 'Musik Lokal', icon: 'folder', count: localFiles.length, color: '#10B981' },
  ];

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Text style={styles.heading}>Perpustakaan</Text>
        <Pressable onPress={() => setAccountOpen(true)} hitSlop={12} accessibilityLabel="Profil akun">
          <Avatar size={36} />
        </Pressable>
      </View>

      <AccountPopup
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
        onOpenSettings={() => setAccountOpen(false)}
        onOpenAccount={() => setAccountOpen(false)}
        onAddAccount={() => {}}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Shortcut cards */}
        <View style={styles.cardGrid}>
          {shortcutCards.map((c) => (
            <Pressable
              key={c.key}
              style={styles.shortcutCard}
              onPress={() => {
                if (c.key === 'liked') setFilter('Lagu');
                if (c.key === 'downloads') setFilter('Semua');
                if (c.key === 'recent') setFilter('Semua');
              }}
            >
              <View style={[styles.shortcutIcon, { backgroundColor: c.color }]}>
                <Ionicons name={c.icon as any} size={20} color="#fff" />
              </View>
              <Text style={styles.shortcutLabel}>{c.label}</Text>
              <Text style={styles.shortcutCount}>{c.count}</Text>
            </Pressable>
          ))}
        </View>

        {/* Filter chips */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {(['Semua', 'Playlist', 'Album', 'Artis', 'Lagu', 'Podcast'] as FilterChip[]).map((c) => (
            <Pressable
              key={c}
              onPress={() => setFilter(c)}
              style={[styles.chip, filter === c && styles.chipActive]}
            >
              <Text style={[styles.chipText, filter === c && styles.chipTextActive]}>{c}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Search */}
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color={colors.textDim} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder="Cari di perpustakaan"
            placeholderTextColor={colors.textDim}
            style={styles.searchInput}
          />
        </View>

        {/* Sort */}
        <View style={styles.sortRow}>
          <Pressable
            onPress={() => {
              const order: SortMode[] = ['recent', 'az', 'za', 'played'];
              const idx = order.indexOf(sort);
              setSort(order[(idx + 1) % order.length]);
            }}
            style={styles.sortBtn}
          >
            <Ionicons name="swap-vertical" size={14} color={colors.textDim} />
            <Text style={styles.sortText}>
              {sort === 'recent' ? 'Terakhir ditambahkan' : sort === 'az' ? 'A–Z' : sort === 'za' ? 'Z–A' : 'Terakhir diputar'}
            </Text>
          </Pressable>
        </View>

        {/* Replay card */}
        <Pressable style={styles.replayCard} onPress={() => setStatsOpen(true)}>
          <Text style={styles.replayTitle}>Replay</Text>
          <Text style={styles.replaySub}>{totalMinutes} menit mendengarkan</Text>
          <Text style={styles.replayHint}>Lihat peringkat lagu, artis, album</Text>
        </Pressable>

        {/* Create playlist row */}
        {filter === 'Playlist' || filter === 'Semua' ? (
          <Pressable style={styles.newPlaylistRow} onPress={() => setCreating(true)}>
            <Glass style={styles.newPlaylistIcon} radius={radius.full}>
              <View style={styles.fill}>
                <Ionicons name="add" size={22} color={colors.text} />
              </View>
            </Glass>
            <Text style={styles.newPlaylistText}>Playlist baru</Text>
          </Pressable>
        ) : null}

        {/* Collection list */}
        {filter === 'Playlist' || filter === 'Semua' ? (
          filteredPlaylists.length === 0 ? (
            <EmptyState icon="musical-notes-outline" title="Belum ada playlist" subtitle="Buat playlist pertamamu." />
          ) : (
            filteredPlaylists.map((p) => (
              <Pressable key={p.id} style={styles.row} onPress={() => onOpenPlaylist(p.id)}>
                <Artwork uri={null} size={56} rounded={8} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{p.name}</Text>
                  <Text style={styles.rowSub}>Playlist • {p.trackIds.length} lagu</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
              </Pressable>
            ))
          )
        ) : null}

        {filter === 'Lagu' || filter === 'Semua' ? (
          filteredLiked.length === 0 ? (
            <EmptyState icon="heart-outline" title="Belum ada lagu disukai" subtitle="Tekan hati pada lagu untuk menyimpannya." />
          ) : (
            filteredLiked.map((t) => (
              <Pressable key={t.id} style={styles.row} onPress={() => playTrack(t, filteredLiked)}>
                <Artwork uri={t.artwork} size={56} rounded={8} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{t.title}</Text>
                  <Text style={styles.rowSub}>{t.artist} • {Math.round(t.duration / 60)}:{String(t.duration % 60).padStart(2, '0')}</Text>
                </View>
                <Pressable onPress={() => toggleLike(t)} hitSlop={8}>
                  <Ionicons name="heart" size={18} color={colors.accent} />
                </Pressable>
              </Pressable>
            ))
          )
        ) : null}

        {filter === 'Podcast' || filter === 'Semua' ? (
          podcastShows.length === 0 ? (
            <EmptyState icon="mic-outline" title="Belum ada podcast yang diikuti" />
          ) : (
            podcastShows.map((s) => (
              <Pressable key={s.id} style={styles.row} onPress={() => {}}>
                <Artwork uri={s.artwork} size={56} rounded={8} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{s.title}</Text>
                  <Text style={styles.rowSub}>Podcast • {s.episodeCount} episode</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
              </Pressable>
            ))
          )
        ) : null}

        {(filter === 'Album' || filter === 'Artis') && (
          <EmptyState
            icon="search-outline"
            title={filter === 'Album' ? 'Belum ada album tersimpan' : 'Belum ada artis yang diikuti'}
            subtitle="Jelajahi musik untuk menambahkan."
          />
        )}

        {/* Local music */}
        {filter === 'Semua' && (
          <View style={styles.localBlock}>
            <Text style={styles.sectionTitle}>Musik Lokal</Text>
            <Pressable style={styles.localAdd} onPress={() => fileInputRef.current?.click()}>
              <Ionicons name="add-circle" size={20} color={colors.accent} />
              <Text style={styles.localAddText}>Tambah file</Text>
            </Pressable>
            {Platform.OS === 'web' ? (
              <input
                ref={fileInputRef as any}
                type="file"
                accept="audio/*"
                multiple
                style={{ display: 'none' }}
                onChange={handleLocalPick}
              />
            ) : null}
            {localFiles.map((f, i) => (
              <Pressable key={i} style={styles.row} onPress={() => playLocal(f)}>
                <View style={[styles.localIcon]}>
                  <Ionicons name="musical-note" size={20} color={colors.text} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{f.name}</Text>
                  <Text style={styles.rowSub}>Lokal</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* Recent tracks */}
        {filter === 'Semua' && recentTracks.length > 0 && (
          <View style={styles.localBlock}>
            <Text style={styles.sectionTitle}>Riwayat</Text>
            {recentTracks.slice(0, 10).map((t) => (
              <Pressable key={t.id} style={styles.row} onPress={() => playTrack(t, recentTracks)}>
                <Artwork uri={t.artwork} size={56} rounded={8} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.rowTitle} numberOfLines={1}>{t.title}</Text>
                  <Text style={styles.rowSub}>{t.artist}</Text>
                </View>
              </Pressable>
            ))}
          </View>
        )}

        {/* Downloads list */}
        {filter === 'Semua' && offlineTracks.length > 0 && (
          <View style={styles.localBlock}>
            <Text style={styles.sectionTitle}>Unduhan</Text>
            {offlineTracks.map((t) => (
              <TrackRow key={t.id} track={t} active={current?.id === t.id} onPress={() => playTrack(t, offlineTracks)} />
            ))}
          </View>
        )}
      </ScrollView>

      {/* Create playlist modal */}
      <Modal visible={creating} transparent animationType="fade" onRequestClose={() => setCreating(false)}>
        <View style={styles.modalBackdrop}>
          <Glass style={styles.modalCardGlass} radius={28}>
            <Text style={styles.modalTitle}>Playlist baru</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Nama playlist"
              placeholderTextColor={colors.textFaint}
              value={newName}
              onChangeText={setNewName}
              autoFocus
            />
            <TextInput
              style={styles.modalInput}
              placeholder="Deskripsi (opsional)"
              placeholderTextColor={colors.textFaint}
              value={newDesc}
              onChangeText={setNewDesc}
            />
            <View style={styles.colorRow}>
              {['#E91E63', '#3B82F6', '#10B981', '#F59E0B', '#8B5CF6', '#EC4899'].map((c) => (
                <Pressable
                  key={c}
                  onPress={() => setCoverColor(c)}
                  style={[styles.colorDot, { backgroundColor: c }, coverColor === c && styles.colorDotActive]}
                />
              ))}
            </View>
            <View style={styles.modalActions}>
              <Pressable onPress={() => setCreating(false)}>
                <Text style={styles.modalCancel}>Batal</Text>
              </Pressable>
              <Pressable onPress={submitPlaylist}>
                <Text style={styles.modalConfirm}>Buat</Text>
              </Pressable>
            </View>
          </Glass>
        </View>
      </Modal>

      {/* Stats modal */}
      <Modal visible={statsOpen} transparent animationType="fade" onRequestClose={() => setStatsOpen(false)}>
        <View style={styles.modalBackdrop}>
          <Glass style={styles.modalCardGlass} radius={28}>
            <Text style={styles.modalTitle}>Replay</Text>
            <Text style={styles.modalSub}>Total {totalMinutes} menit</Text>
            <Text style={styles.modalSub}>Top lagu:</Text>
            {topTracks.map((t) => (
              <Text key={t.id} style={styles.modalLine}>{t.title} — {t.artist}</Text>
            ))}
            <Text style={styles.modalSub}>Top artis:</Text>
            {topArtists.map(([name, n]) => (
              <Text key={name} style={styles.modalLine}>{name} ({n})</Text>
            ))}
            <Pressable onPress={() => setStatsOpen(false)}>
              <Text style={styles.modalConfirm}>Tutup</Text>
            </Pressable>
          </Glass>
        </View>
      </Modal>
    </View>
  );
}

export function PlaylistScreen({ id, onBack }: { id: string; onBack: () => void }) {
  const { library, deletePlaylist, removeFromPlaylist } = useLibrary();
  const { play, current } = usePlayer();
  const resolve = useTrackCache();

  const playlist = library.playlists.find((p) => p.id === id);
  const tracks = useMemo(
    () => (playlist ? resolve(playlist.trackIds) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [playlist?.trackIds, library.playlists],
  );

  if (!playlist) {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable onPress={onBack} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>Playlist</Text>
          <View style={{ width: 26 }} />
        </View>
        <EmptyState title="Playlist not found" subtitle="It may have been deleted." />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle} numberOfLines={1}>{playlist.name}</Text>
        <Pressable
          onPress={() =>
            Alert.alert('Hapus playlist', `Hapus “${playlist.name}”?`, [
              { text: 'Batal', style: 'cancel' },
              { text: 'Hapus', style: 'destructive', onPress: () => { deletePlaylist(playlist.id); onBack(); } },
            ])
          }
          hitSlop={12}
        >
          <Ionicons name="trash-outline" size={22} color={colors.textDim} />
        </Pressable>
      </View>

      <View style={styles.plHeader}>
        <Artwork uri={tracks[0]?.artwork ?? null} size={120} rounded={radius.md} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={styles.plTitle} numberOfLines={2}>{playlist.name}</Text>
          <Text style={styles.plSub}>{tracks.length} lagu</Text>
        </View>
      </View>

      <View style={styles.actionRow}>
        <Pressable style={styles.playAll} onPress={() => tracks.length && play(tracks[0], tracks)}>
          <Ionicons name="play" size={16} color={colors.bg} />
          <Text style={styles.playAllText}>Putar</Text>
        </Pressable>
        <Pressable style={styles.playAll} onPress={() => tracks.length && play(tracks[Math.floor(Math.random() * tracks.length)], tracks)}>
          <Ionicons name="shuffle" size={16} color={colors.bg} />
          <Text style={styles.playAllText}>Acak</Text>
        </Pressable>
      </View>

      {tracks.length === 0 ? (
        <EmptyState icon="musical-notes-outline" title="Playlist kosong" subtitle="Tambahkan lagu dari halaman lain." />
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingBottom: 160 }}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              active={current?.id === item.id}
              onPress={() => play(item, tracks)}
              trailing={
                <Pressable hitSlop={10} onPress={() => removeFromPlaylist(playlist.id, item.id)}>
                  <Ionicons name="remove-circle-outline" size={20} color={colors.textFaint} />
                </Pressable>
              }
            />
          )}
        />
      )}
    </View>
  );
}

function Header({ onBack, title, onDelete }: { onBack: () => void; title: string; onDelete?: () => void }) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={12}>
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>
      <Text style={styles.headerTitle} numberOfLines={1}>{title}</Text>
      {onDelete ? (
        <Pressable onPress={onDelete} hitSlop={12}>
          <Ionicons name="trash-outline" size={22} color={colors.textDim} />
        </Pressable>
      ) : (
        <View style={{ width: 26 }} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  heading: { color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.8, flex: 1, minWidth: 0 },
  avatarBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill },
  circleInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontSize: 14, fontWeight: '700' },

  content: { paddingHorizontal: spacing.lg, paddingBottom: 160, gap: spacing.lg },
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  shortcutCard: {
    width: '48%',
    backgroundColor: colors.surfaceHigh,
    borderRadius: 16,
    padding: spacing.md,
    gap: spacing.xs,
  },
  shortcutIcon: { width: 36, height: 36, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  shortcutLabel: { color: colors.text, fontSize: 13, fontWeight: '700' },
  shortcutCount: { color: colors.textDim, fontSize: 12 },

  chipRow: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: { paddingHorizontal: spacing.lg, paddingVertical: 7, borderRadius: radius.full, backgroundColor: colors.surfaceHigh },
  chipActive: { backgroundColor: colors.text },
  chipText: { color: colors.textDim, fontSize: 12.5, fontWeight: '700' },
  chipTextActive: { color: colors.bg },

  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.full,
    paddingHorizontal: spacing.md,
    height: 40,
  },
  searchInput: { flex: 1, color: colors.text, fontSize: 14, paddingVertical: 0 },

  sortRow: { flexDirection: 'row', justifyContent: 'flex-end' },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sortText: { color: colors.textDim, fontSize: 12, fontWeight: '600' },

  replayCard: {
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  replayTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  replaySub: { color: colors.textDim, fontSize: 12 },
  replayHint: { color: colors.textFaint, fontSize: 11 },

  newPlaylistRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  newPlaylistIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  newPlaylistText: { color: colors.text, fontSize: 15, fontWeight: '700' },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowTitle: { color: colors.text, fontSize: 14.5, fontWeight: '700' },
  rowSub: { color: colors.textDim, fontSize: 12 },

  localBlock: { gap: spacing.sm },
  sectionTitle: { color: colors.text, fontSize: 16, fontWeight: '800' },
  localAdd: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  localAddText: { color: colors.accent, fontSize: 13, fontWeight: '700' },
  localIcon: { width: 56, height: 56, borderRadius: 8, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },

  modalBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.75)', alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
  modalCardGlass: { width: '100%', padding: spacing.xl, gap: spacing.md },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  modalSub: { color: colors.textDim, fontSize: 13 },
  modalLine: { color: colors.text, fontSize: 13 },
  modalInput: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 44,
    color: colors.text,
  },
  colorRow: { flexDirection: 'row', gap: spacing.sm },
  colorDot: { width: 28, height: 28, borderRadius: 14 },
  colorDotActive: { borderWidth: 2, borderColor: '#fff' },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.lg },
  modalCancel: { color: colors.textDim, fontSize: 14, fontWeight: '700' },
  modalConfirm: { color: colors.accent, fontSize: 14, fontWeight: '800' },

  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
  },
  headerTitle: { color: colors.text, fontSize: 17, fontWeight: '700', flex: 1 },
  plHeader: { flexDirection: 'row', gap: spacing.lg, paddingHorizontal: spacing.lg, alignItems: 'center' },
  plTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  plSub: { color: colors.textDim, fontSize: 12.5, marginTop: 2 },
  playAll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    alignSelf: 'flex-start',
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
    marginHorizontal: spacing.lg,
    marginVertical: spacing.lg,
  },
  playAllText: { color: colors.bg, fontSize: 14, fontWeight: '800' },
  actionRow: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
});
