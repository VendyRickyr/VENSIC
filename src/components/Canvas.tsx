import React, { useEffect, useMemo } from 'react';
import { View, StyleSheet, Image, Dimensions, Platform } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  Easing,
  cancelAnimation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { colors, radius } from '../theme';

const { width } = Dimensions.get('window');
const SIZE = Math.min(width - 48, 320);

export type CanvasIntensity = 'calm' | 'normal' | 'energetic';

/** Derive a motion intensity from the track's BPM so faster songs feel livelier. */
export function intensityFromBpm(bpm: number | null, mood: string | null): CanvasIntensity {
  const m = (mood ?? '').toLowerCase();
  if (/peaceful|calm|chill|sleepy|mellow|dreamy/.test(m)) return 'calm';
  if (/aggressive|energetic|hype|fiery|intense/.test(m)) return 'energetic';
  if (bpm && bpm >= 130) return 'energetic';
  if (bpm && bpm <= 90) return 'calm';
  return 'normal';
}

const PRESETS: Record<CanvasIntensity, { zoom: number; drift: number; breathe: number }> = {
  calm: { zoom: 1.06, drift: 7000, breathe: 6200 },
  normal: { zoom: 1.1, drift: 5200, breathe: 4600 },
  energetic: { zoom: 1.16, drift: 3600, breathe: 3200 },
};

/**
 * Canvas: a living, moving rendition of the artwork.
 *
 * Spotify's Canvas is proprietary label-uploaded video that no open catalog
 * exposes, so this generates motion from the artwork itself: a slow Ken Burns
 * zoom/pan plus a breathing halo. Motion speed follows the track's BPM/mood.
 */
export function Canvas({
  artwork,
  playing,
  intensity = 'normal',
  height: h = SIZE,
  width: w = SIZE,
}: {
  artwork: string | null;
  playing: boolean;
  intensity?: CanvasIntensity;
  height?: number;
  width?: number;
}) {
  const preset = PRESETS[intensity];

  const drift = useSharedValue(0);
  const breathe = useSharedValue(0);
  const tilt = useSharedValue(0);

  useEffect(() => {
    if (playing) {
      drift.value = withRepeat(
        withTiming(1, { duration: preset.drift, easing: Easing.inOut(Easing.sin) }),
        -1,
        true,
      );
      breathe.value = withRepeat(
        withTiming(1, { duration: preset.breathe, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
      tilt.value = withRepeat(
        withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.cubic) }),
        -1,
        true,
      );
    } else {
      cancelAnimation(drift);
      cancelAnimation(breathe);
      cancelAnimation(tilt);
      drift.value = withTiming(0.35, { duration: 700 });
      breathe.value = withTiming(0.15, { duration: 700 });
      tilt.value = withTiming(0, { duration: 700 });
    }
  }, [playing, preset.drift, preset.breathe, drift, breathe, tilt]);

  // Slow zoom + lateral pan across the artwork (Ken Burns).
  const artStyle = useAnimatedStyle(() => {
    const scale = interpolate(drift.value, [0, 1], [1, preset.zoom]);
    const translateX = interpolate(drift.value, [0, 1], [w * 0.02, -w * 0.02]);
    const translateY = interpolate(drift.value, [0, 1], [-h * 0.015, h * 0.015]);
    const rotate = interpolate(tilt.value, [0, 1], [-1.2, 1.2]);
    return {
      transform: [
        { scale },
        { translateX },
        { translateY },
        { rotate: `${rotate}deg` },
      ],
    };
  });

  // Glow that pulses with the music.
  const glowStyle = useAnimatedStyle(() => ({
    opacity: interpolate(breathe.value, [0, 1], [0.18, 0.5]),
    transform: [{ scale: interpolate(breathe.value, [0, 1], [1.02, 1.18]) }],
  }));

  // Bar equaliser: 5 bars bouncing at slightly different phases.
  const bars = useMemo(() => [0, 1, 2, 3, 4], []);
  return (
    <View style={[styles.stage, { width: w, height: h }]}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          { width: w * 1.12, height: h * 1.12, borderRadius: w },
          glowStyle,
        ]}
      >
        <LinearGradient
          colors={['rgba(30,215,96,0.55)', 'rgba(30,215,96,0)']}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
        />
      </Animated.View>

      <View style={[styles.frame, { width: w, height: h }]}>
        <Animated.View style={[StyleSheet.absoluteFill, artStyle, { transformOrigin: 'center' }]}>
          {artwork ? (
            <Image source={{ uri: artwork }} style={[StyleSheet.absoluteFill]} resizeMode="cover" />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.surfaceHigh }]} />
          )}
        </Animated.View>

        {/* Subtle vignette so the motion reads as depth, not distortion */}
        <LinearGradient
          colors={['rgba(0,0,0,0.00)', 'rgba(0,0,0,0.35)']}
          style={StyleSheet.absoluteFill}
          start={{ x: 0.5, y: 0.55 }}
          end={{ x: 0.5, y: 1 }}
        />

        {playing ? <Equaliser bars={bars} /> : null}
      </View>
    </View>
  );
}

function Equaliser({ bars }: { bars: number[] }) {
  return (
    <View style={styles.eq} pointerEvents="none">
      {bars.map((i) => (
        <Bar key={i} index={i} />
      ))}
    </View>
  );
}

function Bar({ index }: { index: number }) {
  const v = useSharedValue(0);

  useEffect(() => {
    v.value = withRepeat(
      withTiming(1, {
        duration: 520 + index * 130,
        easing: Easing.inOut(Easing.quad),
      }),
      -1,
      true,
    );
  }, [index, v]);

  const style = useAnimatedStyle(() => ({
    height: interpolate(v.value, [0, 1], [4, 16 + (index % 3) * 8]),
    opacity: interpolate(v.value, [0, 1], [0.35, 0.95]),
  }));

  return <Animated.View style={[styles.bar, style]} />;
}

const styles = StyleSheet.create({
  stage: { alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute' },
  frame: {
    borderRadius: radius.lg,
    overflow: 'hidden',
    backgroundColor: colors.surfaceHigh,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.5,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 12 },
      },
      android: { elevation: 14 },
    }),
  },
  eq: {
    position: 'absolute',
    bottom: 10,
    right: 12,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
  },
  bar: { width: 3, borderRadius: 2, backgroundColor: colors.accent },
});
