import React, { useEffect } from 'react';
import { View, Text, Pressable, StyleSheet, ActivityIndicator } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Animated, {
  FadeInUp,
  FadeOutDown,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { usePlayer } from '../state';
import { getPodcastEpisode } from '../podcastService';
import { colors, radius, spacing } from '../theme';
import { Artwork } from './Track';
import { Glass } from './Glass';

export function MiniPlayer({ onOpen }: { onOpen: () => void }) {
  const { current, isPlaying, toggle, next, seek, position, duration, isLoading } = usePlayer();
  const isPodcast = Boolean(getPodcastEpisode(current?.id ?? ''));

  const progress = useSharedValue(0);
  useEffect(() => {
    const p = duration > 0 ? Math.min(position / duration, 1) : 0;
    progress.value = withTiming(p, { duration: 220 });
  }, [position, duration, progress]);

  const barStyle = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));

  if (!current) return null;

  return (
    <Animated.View entering={FadeInUp.duration(300)} exiting={FadeOutDown.duration(200)}>
      <Pressable onPress={onOpen}>
        <Glass style={styles.wrap} radius={20}>
          <View style={styles.progressTrack}>
            <Animated.View style={[styles.progressFill, barStyle]} />
          </View>
          <View style={styles.inner}>
            <Artwork uri={current.artwork} size={40} rounded={radius.sm} />
            <View style={styles.meta}>
              <Text style={styles.title} numberOfLines={1}>
                {current.title}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {current.artist}
              </Text>
            </View>
            {isLoading ? (
              <ActivityIndicator color={colors.accent} size="small" />
            ) : (
              <Pressable onPress={toggle} hitSlop={12} style={styles.iconBtn}>
                <Ionicons name={isPlaying ? 'pause' : 'play'} size={22} color={colors.text} />
              </Pressable>
            )}
            {isPodcast ? (
              <Pressable onPress={() => seek(Math.min(duration, position + 30))} hitSlop={12} style={styles.iconBtn}>
                <Ionicons name="play-forward" size={20} color={colors.text} />
              </Pressable>
            ) : (
              <Pressable onPress={next} hitSlop={12} style={styles.iconBtn}>
                <Ionicons name="play-skip-forward" size={20} color={colors.text} />
              </Pressable>
            )}
          </View>
        </Glass>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginHorizontal: spacing.sm, marginBottom: spacing.xs },
  progressTrack: { height: 2, backgroundColor: 'rgba(255,255,255,0.14)' },
  progressFill: { height: 2, backgroundColor: colors.accent },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  meta: { flex: 1, gap: 1 },
  title: { color: colors.text, fontSize: 13.5, fontWeight: '700' },
  sub: { color: colors.textDim, fontSize: 11.5 },
  iconBtn: { padding: 4 },
});
