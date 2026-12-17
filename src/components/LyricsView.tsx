import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  ActivityIndicator,
  Pressable,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  interpolate,
  Extrapolation,
  Easing,
} from 'react-native-reanimated';
import type { ScrollViewInstance } from 'react-native';
import { activeLineIndex, fetchLyrics, type LyricWord, type Lyrics } from '../lyrics';
import { colors, spacing } from '../theme';

const LINE_HEIGHT = 38;

function Line({
  text,
  words,
  clock,
  index,
  activeIndex,
  fallback,
  onPress,
}: {
  text: string;
  words?: LyricWord[];
  /** Current playback time (+ offset) in seconds, for word highlighting. */
  clock?: number;
  index: number;
  activeIndex: number;
  fallback?: boolean;
  onPress?: () => void;
}) {
  const distance = Math.abs(index - activeIndex);
  const anim = useSharedValue(0);

  useEffect(() => {
    anim.value = withTiming(index === activeIndex ? 1 : 0, {
      duration: 320,
      easing: Easing.out(Easing.cubic),
    });
  }, [activeIndex, index, anim]);

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(
      anim.value,
      [0, 1],
      [fallback ? 0.42 : Math.max(0.16, 0.62 - distance * 0.18), 1],
      Extrapolation.CLAMP,
    ),
    transform: [
      { scale: interpolate(anim.value, [0, 1], [1, 1.06], Extrapolation.CLAMP) },
    ],
  }));

  return (
    <Pressable onPress={onPress} disabled={!onPress}>
      <Animated.Text
        style={[
          styles.line,
          index === activeIndex && styles.lineActive,
          style,
        ]}
        numberOfLines={2}
      >
        {index === activeIndex && !fallback && words?.length ? (
          words.map((w, i) => (
            <Text
              key={i}
              style={clock != null && w.time <= clock + 0.12 ? styles.wordLit : styles.wordDim}
            >
              {w.text}
              {w.space && i < words.length - 1 ? ' ' : ''}
            </Text>
          ))
        ) : (
          text
        )}
      </Animated.Text>
    </Pressable>
  );
}

export function LyricsView({
  title,
  artist,
  duration,
  position,
  offset = 0,
  onSeekLine,
}: {
  title: string;
  artist: string;
  duration: number;
  position: number;
  /** seconds added to the clock so lyrics can be nudged earlier/later */
  offset?: number;
  onSeekLine?: (t: number) => void;
}) {
  const [lyrics, setLyrics] = useState<Lyrics | null | undefined>(undefined);
  const scrollRef = useRef<ScrollViewInstance>(null);
  const [viewportH, setViewportH] = useState(300);

  useEffect(() => {
    let cancelled = false;
    queueMicrotask(() => {
      if (!cancelled) setLyrics(undefined);
    });
    fetchLyrics(title, artist, duration)
      .then((res) => {
        if (!cancelled) setLyrics(res);
      })
      .catch(() => {
        if (!cancelled) setLyrics(null);
      });
    return () => {
      cancelled = true;
    };
  }, [title, artist, duration]);

  const lines = lyrics?.synced ?? [];
  const clock = Math.max(0, position + offset);
  const active = activeLineIndex(lines, clock);

  const scrollTo = useCallback(
    (index: number) => {
      if (index < 0) return;
      const y = index * LINE_HEIGHT + LINE_HEIGHT / 2 - viewportH / 2;
      scrollRef.current?.scrollTo({ y: Math.max(0, y), animated: true });
    },
    [viewportH],
  );

  useEffect(() => {
    if (active >= 0) scrollTo(active);
  }, [active, scrollTo]);

  if (lyrics === undefined) {
    return (
      <View style={styles.state}>
        <ActivityIndicator color={colors.accent} size="small" />
        <Text style={styles.stateText}>Looking for lyrics…</Text>
      </View>
    );
  }

  if (lyrics === null) {
    return (
      <View style={styles.state}>
        <Text style={styles.stateText}>No lyrics found for this track.</Text>
        <Text style={styles.stateHint}>
          The lyric sources (BetterLyrics, LyricsPlus, Unison, LRCLIB) don&apos;t have this track yet.
        </Text>
      </View>
    );
  }

  if (lines.length > 0) {
    return (
      <View style={styles.wrap} onLayout={(e) => setViewportH(e.nativeEvent.layout.height)}>
        <ScrollView
          ref={scrollRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{ paddingVertical: viewportH / 2 - LINE_HEIGHT / 2 }}
          scrollEventThrottle={16}
        >
          {lines.map((l, i) => (
            <Line
              key={`${i}-${l.time}`}
              text={l.text}
              words={l.words}
              clock={clock}
              index={i}
              activeIndex={active}
              onPress={onSeekLine ? () => onSeekLine(l.time) : undefined}
            />
          ))}
        </ScrollView>
        <Text style={styles.credit}>
          Lyrics · {lyrics.source}
          {lyrics.wordSync ? ' · word sync' : ''}
        </Text>
      </View>
    );
  }

  // Plain (unsynced) lyrics fallback.
  return (
    <ScrollView
      style={styles.wrap}
      contentContainerStyle={{ paddingVertical: spacing.lg }}
      showsVerticalScrollIndicator={false}
    >
      <Line text={lyrics.plain ?? ''} index={0} activeIndex={0} fallback />
      <Text style={styles.credit}>Lyrics · {lyrics.source} (not time-synced)</Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1 },
  line: {
    color: colors.text,
    fontSize: 20,
    lineHeight: LINE_HEIGHT,
    fontWeight: '600',
    marginVertical: 0,
    letterSpacing: -0.2,
  },
  lineActive: { color: '#FFFFFF', fontWeight: '800' },
  wordDim: { color: 'rgba(255,255,255,0.45)' },
  wordLit: { color: '#FFFFFF' },
  state: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.md, paddingHorizontal: spacing.xl },
  stateText: { color: colors.textDim, fontSize: 13, textAlign: 'center' },
  stateHint: { color: colors.textFaint, fontSize: 11, textAlign: 'center', lineHeight: 16 },
  credit: {
    position: 'absolute',
    bottom: spacing.xs,
    right: spacing.sm,
    color: colors.textFaint,
    fontSize: 9,
    letterSpacing: 0.5,
  },
});
