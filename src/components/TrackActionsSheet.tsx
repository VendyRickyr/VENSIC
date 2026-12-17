import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, Modal, ScrollView, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Track } from '../api/audius';
import { useLibrary, usePlayer } from '../state';
import { colors, radius, spacing } from '../theme';
import { Glass } from './Glass';
import { Artwork } from './Track';
import { saveOffline, removeOffline, listOffline } from '../offline';

export function TrackActionsSheet({
  track,
  onClose,
}: {
  track: Track | null;
  onClose: () => void;
}) {
  const { isLiked, toggleLike, playlists, addToPlaylist, createPlaylist } = useLibrary();
  const { addToQueue } = usePlayer();
  const [newName, setNewName] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  React.useEffect(() => {
    let alive = true;
    listOffline().then((idx) => {
      if (alive) setSaved(Boolean(idx[track?.id ?? '']));
    });
    return () => {
      alive = false;
    };
  }, [track?.id]);

  if (!track) return null;
  const liked = isLiked(track.id);

  return (
    <Modal visible={Boolean(track)} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Glass style={styles.sheet} radius={28}>
          <Pressable onPress={(e) => e.stopPropagation()} style={{ flex: 1 }}>
            <View style={styles.handle} />
          <View style={styles.head}>
            <Artwork uri={track.artwork} size={52} />
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={1}>
                {track.title}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {track.artist}
              </Text>
            </View>
          </View>

          <ScrollView style={{ maxHeight: 320 }}>
            <Action
              icon={liked ? 'heart' : 'heart-outline'}
              label={liked ? 'Remove from Liked' : 'Add to Liked'}
              onPress={() => {
                toggleLike(track);
                onClose();
              }}
            />
            <Action
              icon="list-outline"
              label="Add to queue"
              onPress={() => {
                addToQueue(track);
                onClose();
              }}
            />
            <Action
              icon={saved ? 'trash-outline' : 'download-outline'}
              label={saved ? 'Remove download' : 'Save for offline'}
              onPress={async () => {
                try {
                  if (saved) await removeOffline(track.id);
                  else await saveOffline(track);
                  setSaved(!saved);
                } catch (e) {
                  Alert.alert('Offline', e instanceof Error ? e.message : 'Gagal mengunduh');
                }
                onClose();
              }}
            />

            <Text style={styles.groupLabel}>Add to playlist</Text>
            <Action
              icon="add-circle-outline"
              label="New playlist…"
              onPress={() => setNewName('')}
            />
            {playlists.length === 0 ? (
              <Text style={styles.hint}>No playlists yet.</Text>
            ) : (
              playlists.map((p) => (
                <Action
                  key={p.id}
                  icon="albums-outline"
                  label={`${p.name}  ·  ${p.trackIds.length}`}
                  onPress={() => {
                    addToPlaylist(p.id, track);
                    onClose();
                  }}
                />
              ))
            )}
          </ScrollView>

          {newName !== null ? (
            <View style={styles.inlineCreate}>
              <Pressable
                style={styles.inlineBtn}
                onPress={() => {
                  const created = createPlaylist(`Playlist ${playlists.length + 1}`);
                  addToPlaylist(created.id, track);
                  setNewName(null);
                  onClose();
                }}
              >
                <Text style={styles.inlineBtnText}>Create “Playlist {playlists.length + 1}”</Text>
              </Pressable>
            </View>
          ) : null}
        </Pressable>
        </Glass>
      </Pressable>
    </Modal>
  );
}

function Action({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
}) {
  return (
    <Pressable style={({ pressed }) => [styles.action, pressed && { opacity: 0.6 }]} onPress={onPress}>
      <Ionicons name={icon} size={20} color={colors.text} />
      <Text style={styles.actionText} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  sheet: {
    paddingBottom: spacing.xxl,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
  },
  title: { color: colors.text, fontSize: 15, fontWeight: '700' },
  sub: { color: colors.textDim, fontSize: 12.5, marginTop: 2 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
  },
  actionText: { color: colors.text, fontSize: 14.5, flex: 1 },
  groupLabel: {
    color: colors.textFaint,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.md,
    marginBottom: spacing.xs,
  },
  hint: { color: colors.textFaint, fontSize: 12, paddingHorizontal: spacing.lg },
  inlineCreate: { paddingHorizontal: spacing.lg, paddingTop: spacing.md },
  inlineBtn: {
    backgroundColor: colors.accent,
    borderRadius: radius.full,
    paddingVertical: spacing.md,
    alignItems: 'center',
  },
  inlineBtnText: { color: colors.bg, fontSize: 14, fontWeight: '800' },
});
