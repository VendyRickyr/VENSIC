import React from 'react';
import { View, Text, Image, Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { Track } from '../api/audius';
import { colors, radius, spacing } from '../theme';
import { formatTime } from '../format';

export function Artwork({
  uri,
  size,
  rounded = radius.sm,
}: {
  uri: string | number | null;
  size: number;
  rounded?: number;
}) {
  return uri ? (
    <Image source={typeof uri === 'number' ? uri : { uri }} style={{ width: size, height: size, borderRadius: rounded }} />
  ) : (
    <View
      style={[
        { width: size, height: size, borderRadius: rounded, backgroundColor: colors.surfaceHigh },
        styles.artFallback,
      ]}
    >
      <Ionicons name="musical-note" size={size * 0.35} color={colors.textFaint} />
    </View>
  );
}

export function TrackRow({
  track,
  onPress,
  onLongPress,
  trailing,
  active,
}: {
  track: Track;
  onPress: () => void;
  onLongPress?: () => void;
  trailing?: React.ReactNode;
  active?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <Artwork uri={track.artwork} size={48} />
      <View style={styles.meta}>
        <Text style={[styles.title, active && styles.titleActive]} numberOfLines={1}>
          {track.title}
        </Text>
        <Text style={styles.sub} numberOfLines={1}>
          {track.artist}
          {track.genre ? ` · ${track.genre}` : ''}
        </Text>
      </View>
      {trailing ?? (
        <Text style={styles.duration}>{track.duration ? formatTime(track.duration) : ''}</Text>
      )}
    </Pressable>
  );
}

export function TrackCard({
  track,
  onPress,
  width = 140,
}: {
  track: Track;
  onPress: () => void;
  width?: number;
}) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [{ width }, pressed && styles.pressed]}>
      <Artwork uri={track.artwork} size={width} rounded={radius.md} />
      <Text style={styles.cardTitle} numberOfLines={1}>
        {track.title}
      </Text>
      <Text style={styles.cardSub} numberOfLines={1}>
        {track.artist}
      </Text>
    </Pressable>
  );
}

export function SectionHeader({
  title,
  action,
  onAction,
}: {
  title: string;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text style={styles.sectionAction}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  artFallback: { alignItems: 'center', justifyContent: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.lg,
  },
  pressed: { opacity: 0.6 },
  meta: { flex: 1, gap: 2 },
  title: { color: colors.text, fontSize: 15, fontWeight: '600' },
  titleActive: { color: colors.accent },
  sub: { color: colors.textDim, fontSize: 12.5 },
  duration: { color: colors.textFaint, fontSize: 12, fontVariant: ['tabular-nums'] },
  cardTitle: { color: colors.text, fontSize: 13.5, fontWeight: '600', marginTop: spacing.sm },
  cardSub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    marginTop: spacing.xl,
    marginBottom: spacing.md,
  },
  sectionTitle: { color: colors.text, fontSize: 19, fontWeight: '800', letterSpacing: -0.3 },
  sectionAction: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
});
