import React, { useMemo, useState } from 'react';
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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLibrary, usePlayer, useTrackCache, type Playlist } from '../state';
import { colors, radius, spacing } from '../theme';
import { Artwork, SectionHeader, TrackRow } from '../components/Track';
import { EmptyState } from '../components/States';

type Tab = 'liked' | 'playlists' | 'recent';

export function LibraryScreen({ onOpenPlaylist }: { onOpenPlaylist: (id: string) => void }) {
  const { library, isLiked, toggleLike, createPlaylist } = useLibrary();
  const { play: playTrack, current } = usePlayer();
  const resolve = useTrackCache();
  const [tab, setTab] = useState<Tab>('liked');
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');

  const likedTracks = useMemo(() => Object.values(library.liked), [library.liked]);

  const submitPlaylist = () => {
    const created = createPlaylist(name);
    setName('');
    setCreating(false);
    onOpenPlaylist(created.id);
  };

  return (
    <View style={styles.root}>
      <Text style={styles.heading}>Your Library</Text>

      <View style={styles.tabs}>
        {(['liked', 'playlists', 'recent'] as Tab[]).map((t) => (
          <Pressable
            key={t}
            onPress={() => setTab(t)}
            style={[styles.tab, tab === t && styles.tabActive]}
          >
            <Text style={[styles.tabText, tab === t && styles.tabTextActive]}>
              {t === 'liked' ? 'Liked' : t === 'playlists' ? 'Playlists' : 'Recent'}
            </Text>
          </Pressable>
        ))}
      </View>

      {tab === 'liked' &&
        (likedTracks.length === 0 ? (
          <EmptyState
            icon="heart-outline"
            title="No liked songs yet"
            subtitle="Tap the heart on any track to save it here."
          />
        ) : (
          <FlatList
            data={likedTracks}
            keyExtractor={(t) => t.id}
            contentContainerStyle={{ paddingBottom: spacing.xxl * 2 }}
            renderItem={({ item }) => (
              <TrackRow
                track={item}
                active={current?.id === item.id}
                onPress={() => playTrack(item, likedTracks)}
                trailing={
                  <Pressable onPress={() => toggleLike(item)} hitSlop={10}>
                    <Ionicons name="heart" size={18} color={colors.accent} />
                  </Pressable>
                }
              />
            )}
          />
        ))}

      {tab === 'playlists' && (
        <ScrollView contentContainerStyle={{ paddingBottom: spacing.xxl * 2 }}>
          <Pressable style={styles.newPlaylist} onPress={() => setCreating(true)}>
            <View style={styles.newIcon}>
              <Ionicons name="add" size={22} color={colors.bg} />
            </View>
            <Text style={styles.newText}>New playlist</Text>
          </Pressable>

          {library.playlists.length === 0 ? (
            <EmptyState
              icon="albums-outline"
              title="No playlists"
              subtitle="Create one and add tracks with a long press."
            />
          ) : (
            library.playlists.map((p) => (
              <PlaylistRow
                key={p.id}
                playlist={p}
                onOpen={() => onOpenPlaylist(p.id)}
                cover={resolve(p.trackIds.slice(0, 1))[0]?.artwork ?? null}
              />
            ))
          )}
        </ScrollView>
      )}

      {tab === 'recent' &&
        (library.recent.length === 0 ? (
          <EmptyState
            icon="time-outline"
            title="Nothing played yet"
            subtitle="Tracks you play will show up here."
          />
        ) : (
          <FlatList
            data={library.recent}
            keyExtractor={(t) => t.id}
            contentContainerStyle={{ paddingBottom: spacing.xxl * 2 }}
            renderItem={({ item }) => (
              <TrackRow
                track={item}
                active={current?.id === item.id}
                onPress={() => playTrack(item, library.recent)}
              />
            )}
          />
        ))}

      <Modal visible={creating} transparent animationType="fade" onRequestClose={() => setCreating(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <Text style={styles.modalTitle}>New playlist</Text>
            <TextInput
              style={styles.modalInput}
              placeholder="Playlist name"
              placeholderTextColor={colors.textFaint}
              value={name}
              onChangeText={setName}
              autoFocus
              onSubmitEditing={submitPlaylist}
            />
            <View style={styles.modalActions}>
              <Pressable onPress={() => setCreating(false)}>
                <Text style={styles.modalCancel}>Cancel</Text>
              </Pressable>
              <Pressable onPress={submitPlaylist}>
                <Text style={styles.modalConfirm}>Create</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

function PlaylistRow({
  playlist,
  onOpen,
  cover,
}: {
  playlist: Playlist;
  onOpen: () => void;
  cover: string | null;
}) {
  return (
    <Pressable onPress={onOpen} style={({ pressed }) => [styles.plRow, pressed && { opacity: 0.6 }]}>
      <Artwork uri={cover} size={56} rounded={radius.sm} />
      <View style={{ flex: 1 }}>
        <Text style={styles.plName} numberOfLines={1}>
          {playlist.name}
        </Text>
        <Text style={styles.plSub}>
          {playlist.trackIds.length} {playlist.trackIds.length === 1 ? 'track' : 'tracks'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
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
    [playlist?.trackIds.join(','), library.playlists],
  );

  if (!playlist) {
    return (
      <View style={styles.root}>
        <Header onBack={onBack} title="Playlist" />
        <EmptyState title="Playlist not found" subtitle="It may have been deleted." />
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <Header
        onBack={onBack}
        title={playlist.name}
        onDelete={() =>
          Alert.alert('Delete playlist', `Delete “${playlist.name}”?`, [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Delete',
              style: 'destructive',
              onPress: () => {
                deletePlaylist(playlist.id);
                onBack();
              },
            },
          ])
        }
      />

      <View style={styles.plHeader}>
        <Artwork uri={tracks[0]?.artwork ?? null} size={120} rounded={radius.md} />
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text style={styles.plTitle} numberOfLines={2}>
            {playlist.name}
          </Text>
          <Text style={styles.plSub}>
            {tracks.length} {tracks.length === 1 ? 'track' : 'tracks'}
          </Text>
        </View>
      </View>

      {tracks.length > 0 ? (
        <Pressable style={styles.playAll} onPress={() => play(tracks[0], tracks)}>
          <Ionicons name="play" size={18} color={colors.bg} />
          <Text style={styles.playAllText}>Play all</Text>
        </Pressable>
      ) : null}

      {tracks.length === 0 ? (
        <EmptyState
          icon="musical-notes-outline"
          title="Empty playlist"
          subtitle="Long-press a track anywhere to add it here."
        />
      ) : (
        <FlatList
          data={tracks}
          keyExtractor={(t) => t.id}
          contentContainerStyle={{ paddingBottom: spacing.xxl * 2 }}
          renderItem={({ item }) => (
            <TrackRow
              track={item}
              active={current?.id === item.id}
              onPress={() => play(item, tracks)}
              onLongPress={() =>
                Alert.alert(item.title, 'Remove from this playlist?', [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Remove',
                    style: 'destructive',
                    onPress: () => removeFromPlaylist(playlist.id, item.id),
                  },
                ])
              }
              trailing={
                <Pressable
                  hitSlop={10}
                  onPress={() => removeFromPlaylist(playlist.id, item.id)}
                >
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

function Header({
  onBack,
  title,
  onDelete,
}: {
  onBack: () => void;
  title: string;
  onDelete?: () => void;
}) {
  return (
    <View style={styles.header}>
      <Pressable onPress={onBack} hitSlop={12}>
        <Ionicons name="chevron-back" size={26} color={colors.text} />
      </Pressable>
      <Text style={styles.headerTitle} numberOfLines={1}>
        {title}
      </Text>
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
  heading: {
    color: colors.text,
    fontSize: 26,
    fontWeight: '800',
    letterSpacing: -0.6,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    marginBottom: spacing.lg,
  },
  tabs: { flexDirection: 'row', gap: spacing.sm, paddingHorizontal: spacing.lg, marginBottom: spacing.md },
  tab: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    backgroundColor: colors.surfaceHigh,
  },
  tabActive: { backgroundColor: colors.text },
  tabText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  tabTextActive: { color: colors.bg },
  newPlaylist: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  newIcon: {
    width: 56,
    height: 56,
    borderRadius: radius.sm,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  newText: { color: colors.text, fontSize: 15, fontWeight: '700' },
  plRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  plName: { color: colors.text, fontSize: 15, fontWeight: '600' },
  plSub: { color: colors.textDim, fontSize: 12.5, marginTop: 2 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
  },
  headerTitle: { color: colors.text, fontSize: 17, fontWeight: '700', flex: 1 },
  plHeader: {
    flexDirection: 'row',
    gap: spacing.lg,
    paddingHorizontal: spacing.lg,
    alignItems: 'center',
  },
  plTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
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
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.lg,
    padding: spacing.xl,
    gap: spacing.lg,
  },
  modalTitle: { color: colors.text, fontSize: 18, fontWeight: '800' },
  modalInput: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.md,
    height: 44,
    color: colors.text,
    fontSize: 15,
  },
  modalActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: spacing.xl },
  modalCancel: { color: colors.textDim, fontSize: 14, fontWeight: '600' },
  modalConfirm: { color: colors.accent, fontSize: 14, fontWeight: '800' },
});
