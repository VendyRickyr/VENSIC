import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  ImageBackground,
  Dimensions,
  Alert,
  ScrollView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import Slider from '@react-native-community/slider';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  interpolate,
} from 'react-native-reanimated';
import { useLibrary, usePlayer } from '../state';
import { colors, radius, spacing } from '../theme';
import { formatCount, formatTime } from '../format';
import { Glass } from './Glass';
import { LyricsView } from './LyricsView';

const { width } = Dimensions.get('window');
const ART = Math.min(width - spacing.xl * 2, 300);

type Pane = 'art' | 'lyrics';

function SpinningArt({ uri }: { uri: string | null }) {
  return (
    <Animated.View entering={FadeIn.duration(420)} style={styles.artShadow}>
      {uri ? (
        <ImageBackground
          source={{ uri }}
          style={styles.art}
          imageStyle={{ borderRadius: radius.lg }}
        />
      ) : (
        <View style={[styles.art, styles.artEmpty]}>
          <Ionicons name="musical-notes" size={72} color={colors.textFaint} />
        </View>
      )}
    </Animated.View>
  );
}

/** Slow breathing halo behind the artwork. */
function Halo({ active }: { active: boolean }) {
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (active) {
      pulse.value = withRepeat(
        withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.quad) }),
        -1,
        true,
      );
    } else {
      pulse.value = withTiming(0, { duration: 400 });
    }
  }, [active, pulse]);

  const style = useAnimatedStyle(() => ({
    opacity: interpolate(pulse.value, [0, 1], [0.25, 0.6]),
    transform: [{ scale: interpolate(pulse.value, [0, 1], [0.92, 1.06]) }],
  }));

  return (
    <Animated.View pointerEvents="none" style={[styles.halo, style]}>
      <LinearGradient
        colors={['rgba(30,215,96,0.45)', 'rgba(30,215,96,0)']}
        style={StyleSheet.absoluteFill}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
      />
    </Animated.View>
  );
}

export function NowPlayingModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const {
    current,
    isPlaying,
    position,
    duration,
    repeat,
    shuffle,
    toggle,
    next,
    prev,
    seek,
    cycleRepeat,
    toggleShuffle,
    isLoading,
    error,
  } = usePlayer();
  const { isLiked, toggleLike } = useLibrary();
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const [pane, setPane] = useState<Pane>('art');

  // Animated progress bar width (driven by playback position).
  const progress = useSharedValue(0);
  useEffect(() => {
    if (duration > 0) {
      progress.value = withTiming(Math.min(position / duration, 1), { duration: 220 });
    }
  }, [position, duration, progress]);

  const barStyle = useAnimatedStyle(() => ({
    width: `${progress.value * 100}%`,
  }));

  if (!current) return null;

  const liked = isLiked(current.id);
  const shownPosition = scrubbing ?? position;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        {current.artwork ? (
          <ImageBackground
            source={{ uri: current.artwork }}
            style={StyleSheet.absoluteFill}
            blurRadius={50}
          >
            <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.74)' }]} />
          </ImageBackground>
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />
        )}

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.topBar}>
            <Pressable onPress={onClose} hitSlop={12}>
              <Ionicons name="chevron-down" size={28} color={colors.text} />
            </Pressable>
            <Text style={styles.topLabel} numberOfLines={1}>
              {current.genre ?? 'Now playing'}
            </Text>
            <Pressable
              hitSlop={12}
              onPress={() =>
                Alert.alert(
                  'Track info',
                  `${current.title}\n${current.artist}\n\nPlays: ${formatCount(
                    current.playCount,
                  )}\nFavorites: ${formatCount(current.favoriteCount)}\n\nAudio: MP3 320 kbps · Audius`,
                )
              }
            >
              <Ionicons name="information-circle-outline" size={24} color={colors.text} />
            </Pressable>
          </View>

          {/* Pane switcher: artwork / lyrics */}
          <View style={styles.paneTabs}>
            <Pressable
              onPress={() => setPane('art')}
              style={[styles.paneTab, pane === 'art' && styles.paneTabActive]}
            >
              <Ionicons
                name="disc-outline"
                size={14}
                color={pane === 'art' ? colors.bg : colors.textDim}
              />
              <Text style={[styles.paneTabText, pane === 'art' && styles.paneTabTextActive]}>
                Artwork
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setPane('lyrics')}
              style={[styles.paneTab, pane === 'lyrics' && styles.paneTabActive]}
            >
              <Ionicons
                name="text-outline"
                size={14}
                color={pane === 'lyrics' ? colors.bg : colors.textDim}
              />
              <Text style={[styles.paneTabText, pane === 'lyrics' && styles.paneTabTextActive]}>
                Lyrics
              </Text>
            </Pressable>
          </View>

          <View style={styles.stage}>
            {pane === 'art' ? (
              <>
                <Halo active={isPlaying} />
                <SpinningArt uri={current.artwork} />
              </>
            ) : (
              <View style={styles.lyricsWrap}>
                <LyricsView
                  title={current.title}
                  artist={current.artist}
                  duration={current.duration}
                  position={shownPosition}
                  onSeekLine={seek}
                />
              </View>
            )}
          </View>

          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={2}>
                {current.title}
              </Text>
              <Text style={styles.artist} numberOfLines={1}>
                {current.artist}
              </Text>
            </View>
            <Pressable onPress={() => toggleLike(current)} hitSlop={12}>
              <Animated.View entering={FadeIn.duration(200)}>
                <Ionicons
                  name={liked ? 'heart' : 'heart-outline'}
                  size={28}
                  color={liked ? colors.accent : colors.text}
                />
              </Animated.View>
            </Pressable>
          </View>

          {error ? <Text style={styles.error}>{error}</Text> : null}

          <Glass style={styles.controlsCard} radius={radius.lg} intensity={30}>
            <Slider
              style={styles.slider}
              minimumValue={0}
              maximumValue={Math.max(duration, 1)}
              value={shownPosition}
              onValueChange={setScrubbing}
              onSlidingComplete={(v) => {
                seek(v);
                setScrubbing(null);
              }}
              minimumTrackTintColor={colors.accent}
              maximumTrackTintColor="rgba(255,255,255,0.22)"
              thumbTintColor={colors.text}
            />
            <View style={styles.timeRow}>
              <Text style={styles.time}>{formatTime(shownPosition)}</Text>
              <Text style={styles.time}>{formatTime(duration)}</Text>
            </View>

            <View style={styles.controls}>
              <Pressable onPress={toggleShuffle} hitSlop={12}>
                <Ionicons name="shuffle" size={22} color={shuffle ? colors.accent : colors.textDim} />
              </Pressable>
              <Pressable onPress={prev} hitSlop={12}>
                <Ionicons name="play-skip-back" size={32} color={colors.text} />
              </Pressable>
              <Pressable onPress={toggle} style={styles.playBtn} disabled={isLoading}>
                {isLoading ? (
                  <Text style={styles.playBtnLoading}>…</Text>
                ) : (
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={32}
                    color={colors.bg}
                    style={isPlaying ? undefined : { marginLeft: 3 }}
                  />
                )}
              </Pressable>
              <Pressable onPress={next} hitSlop={12}>
                <Ionicons name="play-skip-forward" size={32} color={colors.text} />
              </Pressable>
              <Pressable onPress={cycleRepeat} hitSlop={12}>
                <Ionicons
                  name={repeat === 'one' ? 'repeat-outline' : 'repeat'}
                  size={22}
                  color={repeat === 'off' ? colors.textDim : colors.accent}
                />
                {repeat === 'one' ? <Text style={styles.oneBadge}>1</Text> : null}
              </Pressable>
            </View>

            {/* Animated linear progress under controls */}
            <View style={styles.progressTrackBottom}>
              <Animated.View style={[styles.progressFillBottom, barStyle]} />
            </View>
          </Glass>

          <Glass style={styles.infoCard} radius={radius.md} intensity={24}>
            <Text style={styles.infoLabel}>Source</Text>
            <Text style={styles.infoText}>
              Streamed from Audius · MP3 320 kbps · no ads. Lyrics from LRCLIB.
            </Text>
            <Text style={styles.infoStats}>
              {formatCount(current.playCount)} plays · {formatCount(current.favoriteCount)} likes
            </Text>
          </Glass>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: spacing.xl, paddingBottom: spacing.xxl },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  topLabel: {
    color: colors.textDim,
    fontSize: 10.5,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    flex: 1,
    textAlign: 'center',
  },

  paneTabs: {
    flexDirection: 'row',
    alignSelf: 'center',
    gap: spacing.xs,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderRadius: radius.full,
    padding: 3,
    marginBottom: spacing.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  paneTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  paneTabActive: { backgroundColor: colors.text },
  paneTabText: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
  paneTabTextActive: { color: colors.bg },

  stage: { height: 300, alignItems: 'center', justifyContent: 'center' },
  halo: {
    position: 'absolute',
    width: ART * 1.25,
    height: ART * 1.25,
    borderRadius: ART,
    overflow: 'hidden',
  },
  artShadow: {
    borderRadius: radius.lg,
    shadowColor: '#000',
    shadowOpacity: 0.55,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 14 },
    elevation: 18,
  },
  art: {
    width: ART,
    height: ART,
    borderRadius: radius.lg,
    backgroundColor: colors.surfaceHigh,
    overflow: 'hidden',
  },
  artEmpty: { alignItems: 'center', justifyContent: 'center' },
  lyricsWrap: { width: '100%', height: 300 },

  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.lg },
  title: { color: colors.text, fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  artist: { color: colors.textDim, fontSize: 13.5, marginTop: 3 },
  error: { color: colors.danger, fontSize: 12, marginTop: spacing.sm },

  controlsCard: { marginTop: spacing.lg, paddingHorizontal: spacing.md, paddingTop: spacing.xs, paddingBottom: spacing.sm },
  slider: { width: '100%', height: 32 },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: spacing.xs },
  time: { color: colors.textFaint, fontSize: 10.5, fontVariant: ['tabular-nums'] },
  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },
  playBtn: {
    width: 62,
    height: 62,
    borderRadius: radius.full,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnLoading: { color: colors.bg, fontSize: 20, fontWeight: '800' },
  oneBadge: {
    position: 'absolute',
    bottom: -6,
    alignSelf: 'center',
    color: colors.accent,
    fontSize: 9,
    fontWeight: '800',
  },
  progressTrackBottom: {
    height: 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 1,
    overflow: 'hidden',
    marginHorizontal: spacing.xs,
  },
  progressFillBottom: { height: 2, backgroundColor: colors.accent, borderRadius: 1 },

  infoCard: { marginTop: spacing.lg, padding: spacing.lg, gap: spacing.xs },
  infoLabel: {
    color: colors.accent,
    fontSize: 9.5,
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  infoText: { color: colors.text, fontSize: 12.5, lineHeight: 18 },
  infoStats: { color: colors.textFaint, fontSize: 10.5, marginTop: spacing.xs },
});
