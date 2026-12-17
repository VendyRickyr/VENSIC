import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Modal,
  Pressable,
  FlatList,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { usePlayer } from '../state';
import { colors, radius, spacing } from '../theme';
import { Artwork } from './Track';
import { Glass } from './Glass';
import { formatTime } from '../format';

const ROW_H = 62;

/**
 * Reorderable play queue.
 * Long-press a row and drag to move it; the current track is pinned and cannot
 * be removed, so a reorder never kills playback.
 */
export function QueueSheet({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { queue, current, position, duration, play, moveInQueue, removeFromQueue } = usePlayer();
  const [dragging, setDragging] = useState<number | null>(null);

  if (!visible) return null;

  const onRemove = (index: number) => {
    const t = queue[index];
    if (!t) return;
    if (t.id === current?.id) {
      Alert.alert('Now playing', 'Lagu yang sedang diputar tidak bisa dihapus dari antrean.');
      return;
    }
    removeFromQueue(index);
  };

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <GestureHandlerRootView style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={onClose}>
          <Pressable style={styles.sheetWrap} onPress={(e) => e.stopPropagation()}>
            <Glass style={styles.sheet} radius={28}>
              <View style={styles.handle} />

              <View style={styles.head}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.title}>Play queue</Text>
                  <Text style={styles.sub}>
                    {queue.length} lagu · tahan & geser untuk mengatur urutan
                  </Text>
                </View>
                <Pressable onPress={onClose} hitSlop={12}>
                  <Ionicons name="close" size={20} color={colors.textDim} />
                </Pressable>
              </View>

              {queue.length === 0 ? (
                <View style={styles.empty}>
                  <Ionicons name="list-outline" size={26} color={colors.textFaint} />
                  <Text style={styles.emptyText}>Antrean kosong</Text>
                </View>
              ) : (
                <FlatList
                  data={queue}
                  keyExtractor={(t, i) => `${t.id}-${i}`}
                  style={{ maxHeight: 380 }}
                  renderItem={({ item, index }) => (
                    <QueueRow
                      index={index}
                      total={queue.length}
                      isCurrent={item.id === current?.id}
                      artwork={item.artwork}
                      title={item.title}
                      artist={item.artist}
                      duration={item.duration}
                      active={dragging === index}
                      onPlay={() => {
                        play(item, queue);
                        onClose();
                      }}
                      onRemove={() => onRemove(index)}
                      onMove={(to) => moveInQueue(index, to)}
                      onDragChange={(d) => setDragging(d ? index : null)}
                    />
                  )}
                />
              )}

              {current ? (
                <View style={styles.nowRow}>
                  <Ionicons name="volume-low" size={13} color={colors.accent} />
                  <Text style={styles.nowText} numberOfLines={1}>
                    {current.title}
                  </Text>
                  <Text style={styles.nowTime}>
                    {formatTime(position)} / {formatTime(duration)}
                  </Text>
                </View>
              ) : null}
            </Glass>
          </Pressable>
        </Pressable>
      </GestureHandlerRootView>
    </Modal>
  );
}

function QueueRow({
  index,
  total,
  isCurrent,
  artwork,
  title,
  artist,
  duration,
  active,
  onPlay,
  onRemove,
  onMove,
  onDragChange,
}: {
  index: number;
  total: number;
  isCurrent: boolean;
  artwork: string | null;
  title: string;
  artist: string;
  duration: number;
  active: boolean;
  onPlay: () => void;
  onRemove: () => void;
  onMove: (to: number) => void;
  onDragChange: (dragging: boolean) => void;
}) {
  const ty = useSharedValue(0);
  const scale = useSharedValue(1);

  const pan = Gesture.Pan()
    .activateAfterLongPress(220)
    .onStart(() => {
      scale.value = withTiming(1.03, { duration: 120 });
      onDragChange(true);
    })
    .onUpdate((e) => {
      ty.value = e.translationY;
    })
    .onEnd(() => {
      const wanted = Math.round(ty.value / ROW_H);
      if (wanted !== 0) {
        const target = Math.min(Math.max(index + wanted, 0), total - 1);
        if (target !== index) onMove(target);
      }
      ty.value = withTiming(0, { duration: 140 });
      scale.value = withTiming(1, { duration: 140 });
      onDragChange(false);
    })
    .onFinalize(() => {
      ty.value = withTiming(0, { duration: 140 });
      scale.value = withTiming(1, { duration: 140 });
      onDragChange(false);
    });

  const style = useAnimatedStyle(() => ({
    transform: [{ translateY: ty.value }, { scale: scale.value }],
    zIndex: active ? 10 : 0,
    opacity: active ? 0.95 : 1,
  }));

  return (
    <GestureDetector gesture={pan}>
      <Animated.View style={[styles.row, active && styles.rowActive, style]}>
        <Ionicons name="reorder-three" size={18} color={colors.textFaint} />
        <Artwork uri={artwork} size={38} rounded={radius.sm} />
        <Pressable style={{ flex: 1 }} onPress={onPlay}>
          <Text
            style={[styles.rowTitle, isCurrent && { color: colors.accent }]}
            numberOfLines={1}
          >
            {title}
          </Text>
          <Text style={styles.rowArtist} numberOfLines={1}>
            {isCurrent ? 'Now playing' : artist}
          </Text>
        </Pressable>
        <Text style={styles.rowDur}>{formatTime(duration)}</Text>
        <Pressable onPress={onRemove} hitSlop={10}>
          <Ionicons
            name="close-circle-outline"
            size={18}
            color={isCurrent ? colors.textFaint : colors.textDim}
          />
        </Pressable>
      </Animated.View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.65)', justifyContent: 'flex-end' },
  sheetWrap: { padding: spacing.sm },
  sheet: { padding: spacing.lg, paddingBottom: spacing.xl },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  head: { flexDirection: 'row', alignItems: 'center', marginBottom: spacing.md },
  title: { color: colors.text, fontSize: 16, fontWeight: '800' },
  sub: { color: colors.textFaint, fontSize: 10.5, marginTop: 2 },
  row: {
    height: ROW_H,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xs,
  },
  rowActive: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: radius.sm },
  rowTitle: { color: colors.text, fontSize: 13.5, fontWeight: '600' },
  rowArtist: { color: colors.textDim, fontSize: 11, marginTop: 1 },
  rowDur: { color: colors.textFaint, fontSize: 10.5, fontVariant: ['tabular-nums'] },
  empty: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xxl },
  emptyText: { color: colors.textDim, fontSize: 12 },
  nowRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.md,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(255,255,255,0.12)',
  },
  nowText: { color: colors.textDim, fontSize: 11, flex: 1 },
  nowTime: { color: colors.textFaint, fontSize: 10, fontVariant: ['tabular-nums'] },
});
