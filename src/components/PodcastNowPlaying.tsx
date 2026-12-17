/* eslint-disable react-hooks/immutability, react-hooks/refs, react-hooks/set-state-in-effect */
import React, { useEffect, useState, useRef, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  Image,
  Platform,
  ScrollView,
  Alert,
  Animated,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import { VideoView, useVideoPlayer } from 'expo-video';
import { usePlayer } from '../state';
import { getPodcastEpisode } from '../podcastService';
import { colors, radius, spacing } from '../theme';
import { formatTime } from '../format';
import { Artwork } from './Track';
import { Glass } from './Glass';
import { isBookmarkedEpisode, toggleBookmarkEpisode, toggleDownloadEpisode, isDownloadedEpisode } from '../podcastService';
import { useSettings } from '../settings';
import AsyncStorage from '@react-native-async-storage/async-storage';

const MODE_KEY = 'vensic.podcast.mode.v1';

export function PodcastNowPlayingModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const player = usePlayer();
  const current = player.current;
  const episode = getPodcastEpisode(current?.id ?? '');
  const settings = useSettings();
  const [pane, setPane] = useState<'art' | 'detail'>('art');
  const [bookmarked, setBookmarked] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [sleep, setSleep] = useState<'off' | '15' | '30' | '45' | '60' | 'end'>('off');
  const [mode, setMode] = useState<'audio' | 'video'>('audio');
  const [showControls, setShowControls] = useState(true);
  const videoRef = useRef<any>(null);
  const fade = useMemo(() => new Animated.Value(1), []);
  const scale = useMemo(() => new Animated.Value(1), []);

  const videoUrl = episode?.hasVideo ? (episode.videoSources?.[0]?.url ?? '') : '';
  const videoPlayer = useVideoPlayer(videoUrl, (p) => {
    p.loop = false;
    p.muted = true;
  });

  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    void isBookmarkedEpisode(current.id).then((v) => {
      if (!cancelled) setBookmarked(v);
    });
    void isDownloadedEpisode(current.id).then((v) => {
      if (!cancelled) setDownloaded(v);
    });
    return () => {
      cancelled = true;
    };
  }, [current?.id]);

  // Load saved mode preference.
  useEffect(() => {
    if (!current) return;
    if (settings.settings.podcastVideoDisabled || !episode?.hasVideo) {
      setMode('audio');
      return;
    }
    AsyncStorage.getItem(MODE_KEY).then((raw) => {
      if (raw === 'video' || raw === 'audio') setMode(raw);
    }).catch(() => {});
  }, [current?.id, settings.settings.podcastVideoDisabled]);

  // Persist mode preference.
  useEffect(() => {
    AsyncStorage.setItem(MODE_KEY, mode).catch(() => {});
  }, [mode]);

  // Force audio when setting enabled.
  useEffect(() => {
    if (settings.settings.podcastVideoDisabled && mode !== 'audio') {
      setMode('audio');
    }
  }, [settings.settings.podcastVideoDisabled, mode]);

  // Sync video player with audio position/play state when entering video mode.
  useEffect(() => {
    if (mode !== 'video') {
      try { videoPlayer.pause(); } catch {}
      return;
    }
    try {
              if (Math.abs(videoPlayer.currentTime - player.position) > 1.5) {
          videoPlayer.seekBy(player.position - videoPlayer.currentTime);
        }
      videoPlayer.playbackRate = speed;
      if (player.isPlaying) videoPlayer.play();
      else videoPlayer.pause();
    } catch {}
  }, [mode, player.position, player.isPlaying, speed, videoPlayer]);

  // Keep video roughly in sync while playing.
  useEffect(() => {
    if (mode !== 'video') return;
    const id = setInterval(() => {
      try {
        if (Math.abs(videoPlayer.currentTime - player.position) > 2.5) {
          videoPlayer.seekBy(player.position - videoPlayer.currentTime);
        }
        if (player.isPlaying && !videoPlayer.playing) videoPlayer.play();
        if (!player.isPlaying && videoPlayer.playing) videoPlayer.pause();
      } catch {}
    }, 1000);
    return () => clearInterval(id);
  }, [mode, player.position, player.isPlaying, videoPlayer]);

  // Transition animation on mode change.
  useEffect(() => {
    Animated.sequence([
      Animated.parallel([
        Animated.timing(fade, { toValue: 0.4, duration: 125, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0.96, duration: 125, useNativeDriver: true }),
      ]),
      Animated.parallel([
        Animated.timing(fade, { toValue: 1, duration: 125, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 125, useNativeDriver: true }),
      ]),
    ]).start();
  }, [mode, fade, scale]);

  if (!current || !episode || !visible) return null;

  const duration = player.duration || current?.duration || 0;
  const position = player.position || 0;
  const speeds = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];

  const cycleSpeed = () => {
    const idx = speeds.indexOf(speed);
    const next = speeds[(idx + 1) % speeds.length];
    setSpeed(next);
    try { videoPlayer.playbackRate = next; } catch {}
  };

  const cycleSleep = () => {
    const order: Array<'off' | '15' | '30' | '45' | '60' | 'end'> = ['off', '15', '30', '45', '60', 'end'];
    const idx = order.indexOf(sleep);
    setSleep(order[(idx + 1) % order.length]);
  };

  const switchMode = (next: 'audio' | 'video') => {
    if (next === mode) return;
    if (next === 'video' && (settings.settings.podcastVideoDisabled || !episode?.hasVideo)) return;
    setMode(next);
  };

  const handleDownload = async (kind: 'audio' | 'video') => {
    const v = await toggleDownloadEpisode(current.id);
    setDownloaded(v);
    Alert.alert('Unduhan', v ? `Episode diunduh (${kind}).` : 'Unduhan dibatalkan.');
  };

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.root}>
        {current.artwork ? (
          <Image source={typeof current.artwork === 'number' ? current.artwork : { uri: current.artwork }} style={[StyleSheet.absoluteFill, styles.backdrop]} resizeMode="cover" />
        ) : (
          <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />
        )}
        {current.artwork ? (
          <BlurView intensity={60} tint="dark" blurMethod="none" style={StyleSheet.absoluteFill} />
        ) : null}
        <LinearGradient colors={['rgba(0,0,0,0.15)', 'rgba(0,0,0,0.95)']} style={StyleSheet.absoluteFill} pointerEvents="none" />

        <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
          <View style={styles.handleWrap}>
            <View style={styles.handle} />
            <Text style={styles.source}>Podcast</Text>
          </View>

          <View style={styles.topBar}>
            <Glass style={styles.circleBtn} radius={radius.full} variant="clear">
              <Pressable onPress={onClose} hitSlop={10} style={styles.fill}>
                <View style={styles.circleInner}>
                  <Ionicons name="chevron-down" size={22} color={colors.text} />
                </View>
              </Pressable>
            </Glass>
            <View style={{ flex: 1 }} />
            {episode.hasVideo && !settings.settings.podcastVideoDisabled ? (
              <Glass style={styles.modeCapsule} radius={radius.full} variant="clear">
                <Pressable onPress={() => switchMode('audio')} style={[styles.modeBtn, mode === 'audio' && styles.modeBtnActive]} accessibilityLabel="Mode Audio">
                  <Text style={[styles.modeText, mode === 'audio' && styles.modeTextActive]}>Audio</Text>
                </Pressable>
                <Pressable onPress={() => switchMode('video')} style={[styles.modeBtn, mode === 'video' && styles.modeBtnActive]} accessibilityLabel="Mode Video">
                  <Text style={[styles.modeText, mode === 'video' && styles.modeTextActive]}>Video</Text>
                </Pressable>
              </Glass>
            ) : null}
          </View>

          <Animated.View style={{ opacity: fade, transform: [{ scale }] }}>
            {mode === 'video' ? (
              <Pressable onPress={() => setShowControls((v) => !v)} style={styles.videoWrap}>
                <VideoView
                  ref={videoRef}
                  player={videoPlayer}
                  style={styles.video}
                  contentFit="contain"
                  nativeControls={false}
                />
                {showControls ? (
                  <View style={styles.videoControls}>
                    <Pressable
                      onPress={() => {
                        try { videoRef.current?.enterFullscreen(); } catch {}
                      }}
                      style={styles.fullscreenBtn}
                      hitSlop={10}
                    >
                      <Ionicons name="expand" size={18} color="#fff" />
                    </Pressable>
                  </View>
                ) : null}
              </Pressable>
            ) : (
              <View style={styles.artWrap}>
                <View style={styles.artGlow} />
                <Artwork uri={current.artwork} size={260} rounded={20} />
                <View style={styles.audioBadge}>
                  <Text style={styles.audioBadgeText}>Audio saja</Text>
                </View>
              </View>
            )}
          </Animated.View>

          <View style={styles.titleRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.title} numberOfLines={2}>{current.title}</Text>
              <Text style={styles.artist} numberOfLines={1}>{episode.showTitle}</Text>
              {mode === 'audio' ? (
                <Text style={styles.audioHint}>Hanya audio yang diputar</Text>
              ) : null}
            </View>
            <Pressable hitSlop={12} onPress={async () => {
              const v = await toggleBookmarkEpisode(current.id);
              setBookmarked(v);
            }}>
              <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={24} color={bookmarked ? colors.accent : colors.text} />
            </Pressable>
          </View>

          <View style={styles.paneTabs}>
            <Pressable onPress={() => setPane('art')} style={[styles.paneTab, pane === 'art' && styles.paneTabActive]}>
              <Text style={[styles.paneText, pane === 'art' && styles.paneTextActive]}>Artwork</Text>
            </Pressable>
            <Pressable onPress={() => setPane('detail')} style={[styles.paneTab, pane === 'detail' && styles.paneTabActive]}>
              <Text style={[styles.paneText, pane === 'detail' && styles.paneTextActive]}>Detail</Text>
            </Pressable>
          </View>

          {pane === 'detail' ? (
            <View style={styles.detailWrap}>
              <Text style={styles.detailTitle}>Deskripsi episode</Text>
              <Text style={styles.detailText}>{episode.description}</Text>
              <Pressable style={styles.bookmarkBtn} onPress={async () => {
                const v = await toggleBookmarkEpisode(current.id);
                setBookmarked(v);
              }}>
                <Ionicons name={bookmarked ? 'bookmark' : 'bookmark-outline'} size={16} color={colors.text} />
                <Text style={styles.bookmarkText}>{bookmarked ? 'Tersimpan' : 'Simpan untuk nanti'}</Text>
              </Pressable>
              {episode.downloadSizes ? (
                <View style={styles.downloadRow}>
                  <Pressable style={styles.downloadBtn} onPress={() => handleDownload('audio')}>
                    <Ionicons name="download-outline" size={16} color={colors.text} />
                    <Text style={styles.downloadText}>Unduh audio saja ({episode.downloadSizes?.audio} MB)</Text>
                  </Pressable>
                  <Pressable style={styles.downloadBtn} onPress={() => handleDownload('video')}>
                    <Ionicons name="download-outline" size={16} color={colors.text} />
                    <Text style={styles.downloadText}>Unduh video ({episode.downloadSizes?.video} MB)</Text>
                  </Pressable>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* scrub */}
          <View style={styles.scrubWrap}>
            <View style={styles.timeRow}>
              <Text style={styles.time}>{formatTime(position)}</Text>
              <Text style={styles.time}>-{formatTime(Math.max(0, duration - position))}</Text>
            </View>
          </View>

          {/* transport */}
          <View style={styles.controls}>
            <Pressable onPress={() => player.seek(Math.max(0, position - 10))} style={styles.sideBtn} hitSlop={14}>
              <Ionicons name="play-back" size={20} color={colors.text} />
              <Text style={styles.sideLabel}>10</Text>
            </Pressable>
            <Pressable onPress={player.toggle} style={styles.playBtn}>
              <Ionicons name={player.isPlaying ? 'pause' : 'play'} size={34} color={colors.bg} style={player.isPlaying ? undefined : { marginLeft: 4 }} />
            </Pressable>
            <Pressable onPress={() => player.seek(Math.min(duration, position + 30))} style={styles.sideBtn} hitSlop={14}>
              <Ionicons name="play-forward" size={20} color={colors.text} />
              <Text style={styles.sideLabel}>30</Text>
            </Pressable>
          </View>

          {/* extra controls */}
          <View style={styles.extraRow}>
            <Pressable onPress={cycleSpeed} style={styles.extraBtn}>
              <Ionicons name="speedometer-outline" size={18} color={colors.text} />
              <Text style={styles.extraText}>{speed}x</Text>
            </Pressable>
            <Pressable onPress={cycleSleep} style={styles.extraBtn}>
              <Ionicons name="moon-outline" size={18} color={colors.text} />
              <Text style={styles.extraText}>{sleep === 'off' ? 'Timer' : sleep === 'end' ? 'Akhir' : `${sleep}m`}</Text>
            </Pressable>
          </View>

          <Text style={styles.device}>Ponsel ini</Text>
        </ScrollView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  backdrop: { transform: [{ scale: 1.25 }] },
  scroll: { paddingHorizontal: spacing.xl, paddingTop: spacing.xxl, paddingBottom: spacing.xxl },
  handleWrap: { alignItems: 'center', marginBottom: spacing.sm },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.30)', marginBottom: spacing.xs },
  source: { color: colors.textDim, fontSize: 11, fontWeight: '600' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginBottom: spacing.lg },
  circleBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill },
  circleInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  modeCapsule: { flexDirection: 'row', overflow: 'hidden', padding: 3, gap: 2, backgroundColor: 'rgba(255,255,255,0.10)' },
  modeBtn: { paddingHorizontal: spacing.md, paddingVertical: 6, borderRadius: radius.full },
  modeBtnActive: { backgroundColor: '#ffffff' },
  modeText: { color: colors.textDim, fontSize: 11.5, fontWeight: '700' },
  modeTextActive: { color: '#000000' },
  videoWrap: { width: '100%', aspectRatio: 16 / 9, borderRadius: 16, overflow: 'hidden', backgroundColor: '#000', marginBottom: spacing.lg },
  video: { width: '100%', height: '100%' },
  videoControls: { ...StyleSheet.absoluteFill, justifyContent: 'flex-end', alignItems: 'flex-end', padding: spacing.sm },
  fullscreenBtn: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' },
  artWrap: { alignItems: 'center', marginVertical: spacing.lg, position: 'relative' },
  artGlow: { position: 'absolute', width: 280, height: 280, borderRadius: 140, backgroundColor: 'rgba(233,30,99,0.25)', top: -10 },
  audioBadge: { marginTop: spacing.sm, paddingHorizontal: spacing.md, paddingVertical: 4, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.10)' },
  audioBadgeText: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
  audioHint: { color: colors.textFaint, fontSize: 11, marginTop: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.lg, marginTop: spacing.md },
  title: { color: colors.text, fontSize: 20, fontWeight: '800', letterSpacing: -0.4 },
  artist: { color: colors.textDim, fontSize: 15, marginTop: 2 },
  paneTabs: { flexDirection: 'row', alignSelf: 'center', gap: 2, borderRadius: radius.full, padding: 3, marginVertical: spacing.md, backgroundColor: 'rgba(255,255,255,0.08)' },
  paneTab: { paddingHorizontal: spacing.lg, paddingVertical: 6, borderRadius: radius.full },
  paneTabActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  paneText: { color: colors.textDim, fontSize: 11.5, fontWeight: '700' },
  paneTextActive: { color: colors.text },
  detailWrap: { gap: spacing.sm, marginBottom: spacing.md },
  detailTitle: { color: colors.text, fontSize: 14, fontWeight: '800' },
  detailText: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  bookmarkBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, marginTop: spacing.sm },
  bookmarkText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  downloadRow: { gap: spacing.sm, marginTop: spacing.sm },
  downloadBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.sm },
  downloadText: { color: colors.text, fontSize: 13, fontWeight: '600' },
  scrubWrap: { marginTop: spacing.lg },
  timeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  time: { color: colors.textDim, fontSize: 11, fontVariant: ['tabular-nums'] },
  controls: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: spacing.xs, marginTop: spacing.lg },
  sideBtn: { width: 44, alignItems: 'center', justifyContent: 'center', gap: 2 },
  sideLabel: { color: colors.text, fontSize: 10, fontWeight: '700' },
  playBtn: { width: 72, height: 72, borderRadius: 36, backgroundColor: colors.text, alignItems: 'center', justifyContent: 'center' },
  extraRow: { flexDirection: 'row', justifyContent: 'center', gap: spacing.lg, marginTop: spacing.lg },
  extraBtn: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.08)' },
  extraText: { color: colors.text, fontSize: 12, fontWeight: '700' },
  device: { color: colors.textFaint, fontSize: 11, textAlign: 'center', marginTop: spacing.lg },
});
