/* eslint-disable react-hooks/immutability */
import React, { useCallback, useMemo } from 'react';
import { View, StyleSheet, PanResponder, Dimensions } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { colors } from '../theme';

const { width: SCREEN_W } = Dimensions.get('window');

/**
 * Gesture-scrub progress bar.
 *
 * Tap anywhere to jump, or drag horizontally to scrub. While the finger is down
 * the bar follows the finger and playback time is shown, so the user gets
 * Spotify/Aura style tactile seeking instead of a thin slider.
 */
export function ScrubBar({
  position,
  duration,
  onSeek,
  onScrubStart,
  onScrubEnd,
  tint = colors.accent,
}: {
  position: number;
  duration: number;
  onSeek: (seconds: number) => void;
  onScrubStart?: () => void;
  onScrubEnd?: () => void;
  tint?: string;
}) {
  const width = useSharedValue(0);
  const progress = useSharedValue(0);
  const dragging = useSharedValue(0);

  const safeDuration = duration > 0 ? duration : 1;

  // Keep the bar in sync with playback unless the user is scrubbing.
  React.useEffect(() => {
    if (dragging.value === 1) return;
    const p = Math.min(Math.max(position / safeDuration, 0), 1);
    progress.value = withTiming(p, { duration: 180 });
  }, [position, safeDuration, progress, dragging]);

  const commit = useCallback(
    (x: number) => {
      const w = width.value || SCREEN_W - 48;
      const ratio = Math.min(Math.max(x / w, 0), 1);
      progress.value = withTiming(ratio, { duration: 120 });
      onSeek(ratio * safeDuration);
    },
    [onSeek, safeDuration, width, progress],
  );

  const responder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          dragging.value = 1;
          onScrubStart?.();
          const w = width.value || SCREEN_W - 48;
          const ratio = Math.min(Math.max(e.nativeEvent.locationX / w, 0), 1);
          progress.value = ratio;
        },
        onPanResponderMove: (e, gesture) => {
          const w = width.value || SCREEN_W - 48;
          const startX = e.nativeEvent.locationX - gesture.dx;
          const x = startX + gesture.dx;
          const ratio = Math.min(Math.max(x / w, 0), 1);
          progress.value = ratio;
        },
        onPanResponderRelease: (e) => {
          dragging.value = 0;
          commit(e.nativeEvent.locationX);
          onScrubEnd?.();
        },
        onPanResponderTerminate: () => {
          dragging.value = 0;
          onScrubEnd?.();
        },
      }),
    [commit, dragging, progress, width, onScrubStart, onScrubEnd],
  );

  const fill = useAnimatedStyle(() => ({ width: `${progress.value * 100}%` }));
  const knob = useAnimatedStyle(() => ({
    left: `${progress.value * 100}%`,
    opacity: dragging.value ? 1 : 0.85,
    transform: [{ scale: dragging.value ? 1.35 : 1 }],
  }));

  return (
    <View
      style={styles.hitArea}
      onLayout={(e) => {
        width.value = e.nativeEvent.layout.width;
      }}
      {...responder.panHandlers}
    >
      <View style={styles.track}>
        <Animated.View style={[styles.fill, { backgroundColor: tint }, fill]} />
      </View>
      <Animated.View style={[styles.knob, { backgroundColor: tint }, knob]} />
    </View>
  );
}

const styles = StyleSheet.create({
  hitArea: { height: 34, justifyContent: 'center' },
  track: {
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.18)',
    overflow: 'hidden',
  },
  fill: { height: 4, backgroundColor: colors.accent, borderRadius: 2 },
  knob: {
    position: 'absolute',
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: colors.accent,
    marginLeft: -6,
  },
});
