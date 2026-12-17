import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Pressable,
  Modal,
  Image,
  Platform,
  Alert,
  ScrollView,
  useWindowDimensions,
  Share,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { BlurView } from 'expo-blur';
import Slider from '@react-native-community/slider';
import { LinearGradient } from 'expo-linear-gradient';
import { ScrubBar } from './ScrubBar';
import { QueueSheet } from './QueueSheet';
import Animated, {
  Easing,
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { useLibrary, usePlayer } from '../state';
import { fetchLyrics, activeLineIndex } from '../lyrics';
import { saveOffline, removeOffline, listOffline } from '../offline';
import { QUALITY_LABELS, useSettings } from '../settings';
import { colors, radius, spacing } from '../theme';
import { formatCount, formatTime } from '../format';
import { LyricsView } from './LyricsView';
import { Glass } from './Glass';

type Pane = 'art' | 'lyrics';

function MenuRow({ icon, label, value, onPress }: { icon: keyof typeof Ionicons.glyphMap; label: string; value?: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.menuRow}>
      <Ionicons name={icon} size={18} color={colors.textDim} />
      <Text style={styles.menuLabel}>{label}</Text>
      {value ? <Text style={styles.menuValue}>{value}</Text> : null}
      <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
    </Pressable>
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
    volume,
    setVolume,
    sleepTimer,
    setSleepTimer,
  } = usePlayer();
  const { isLiked, toggleLike, library, addToPlaylist } = useLibrary();
  const { settings, setSetting } = useSettings();
  const { width, height } = useWindowDimensions();
  const [scrubbing, setScrubbing] = useState<number | null>(null);
  const [lyricOffset, setLyricOffset] = useState(0);
  const [queueOpen, setQueueOpen] = useState(false);
  const [pane, setPane] = useState<Pane>('art');
  const [offlineSaved, setOfflineSaved] = useState(false);
  const [offlineBusy, setOfflineBusy] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [lyricLines, setLyricLines] = useState<any[]>([]);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [sleepOpen, setSleepOpen] = useState(false);
  const [playlistOpen, setPlaylistOpen] = useState(false);

  // Pause -> artwork shrinks to 0.92; play -> full size (smooth).
  const artScale = useSharedValue(1);
  useEffect(() => {
    artScale.value = withTiming(isPlaying ? 1 : 0.92, { duration: 250, easing: Easing.out(Easing.cubic) });
  }, [isPlaying, artScale]);
  const artStyle = useAnimatedStyle(() => ({
    transform: [{ scale: artScale.value }],
  }));

  useEffect(() => {
    let cancelled = false;
    void listOffline().then((index) => {
      if (!cancelled) setOfflineSaved(Boolean(index[current?.id ?? '']));
    });
    return () => {
      cancelled = true;
    };
  }, [current?.id]);

  useEffect(() => {
    if (!current) return;
    let cancelled = false;
    fetchLyrics(current.title, current.artist, current.duration)
      .then((res) => {
        if (cancelled) return;
        setLyricLines(res?.synced ?? []);
      })
      .catch(() => {
        if (!cancelled) setLyricLines([]);
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [current?.id]);

  const runningLyric =
    lyricLines.length > 0
      ? lyricLines[Math.max(0, activeLineIndex(lyricLines, position + lyricOffset))]?.text ?? ''
      : '';

  if (!current) return null;

  const liked = isLiked(current.id);
  const shownPosition = scrubbing ?? position;
  const artSize = Math.min(width - 72, height * 0.42, 360);

  const showInfo = () =>
    Alert.alert(
      'Track info',
      `${current.title}\n${current.artist}\n\nPlays: ${formatCount(
        current.playCount,
      )}\nFavorites: ${formatCount(current.favoriteCount)}\n\nAudio: MP3 320 kbps · Audius`,
    );

  return (
    <>
      <Modal visible={visible} animationType="slide" onRequestClose={onClose} statusBarTranslucent>
        <View style={styles.root}>
          {/* Artwork-driven backdrop: blurred, slightly scaled up to hide edges */}
          {current.artwork ? (
            <Image
              source={{ uri: current.artwork }}
              style={[StyleSheet.absoluteFill, styles.backdropImage]}
              resizeMode="cover"
            />
          ) : (
            <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.bg }]} />
          )}
          {current.artwork ? (
            <BlurView
              intensity={Platform.OS === 'android' ? 55 : 70}
              tint="dark"
              blurMethod="none"
              style={StyleSheet.absoluteFill}
            />
          ) : null}
          <LinearGradient
            colors={['rgba(0,0,0,0.10)', 'rgba(0,0,0,0.55)', 'rgba(0,0,0,0.94)']}
            locations={[0, 0.55, 1]}
            style={StyleSheet.absoluteFill}
            pointerEvents="none"
          />

          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {/* Handle + source */}
            <View style={styles.handleWrap}>
              <View style={styles.handle} />
              <Text style={styles.sourceText}>Diputar dari VENSIC</Text>
            </View>

            {/* Top bar — Laya style */}
            <View style={styles.topBar}>
              <Glass style={styles.circleBtn} radius={radius.full} variant="clear">
                <Pressable onPress={onClose} hitSlop={10} style={StyleSheet.absoluteFill}>
                  <View style={styles.circleBtnInner}>
                    <Ionicons name="chevron-back" size={22} color={colors.text} />
                  </View>
                </Pressable>
              </Glass>
              {current.artwork ? (
                <Image source={{ uri: current.artwork }} style={styles.topArt} resizeMode="cover" />
              ) : (
                <View style={[styles.topArt, { backgroundColor: colors.surfaceHigh }]} />
              )}
              <View style={styles.topMeta}>
                <Text style={styles.topTitle} numberOfLines={1}>
                  {current.title}
                </Text>
                <Text style={styles.topArtist} numberOfLines={1}>
                  {current.artist}
                </Text>
              </View>
              <Glass style={styles.circleBtn} radius={radius.full} variant="clear">
                <Pressable onPress={() => toggleLike(current)} hitSlop={10} style={StyleSheet.absoluteFill}>
                  <View style={styles.circleBtnInner}>
                    <Ionicons
                      name={liked ? 'heart' : 'heart-outline'}
                      size={18}
                      color={liked ? colors.accent : colors.text}
                    />
                  </View>
                </Pressable>
              </Glass>
              <Glass style={styles.circleBtn} radius={radius.full} variant="clear">
                <Pressable hitSlop={10} onPress={() => setQueueOpen(true)} style={StyleSheet.absoluteFill}>
                  <View style={styles.circleBtnInner}>
                    <Ionicons name="ellipsis-horizontal" size={18} color={colors.text} />
                  </View>
                </Pressable>
              </Glass>
            </View>

            {/* Pane switcher: artwork / lyrics */}
            <Glass style={styles.paneTabs} radius={radius.full} variant="clear">
              <Pressable
                onPress={() => setPane('art')}
                style={[styles.paneTab, pane === 'art' && styles.paneTabActive]}
              >
                <Text style={[styles.paneTabText, pane === 'art' && styles.paneTabTextActive]}>
                  Artwork
                </Text>
              </Pressable>
              <Pressable
                onPress={() => setPane('lyrics')}
                style={[styles.paneTab, pane === 'lyrics' && styles.paneTabActive]}
              >
                <Text style={[styles.paneTabText, pane === 'lyrics' && styles.paneTabTextActive]}>
                  Lyrics
                </Text>
              </Pressable>
            </Glass>

            <View style={[styles.stage, pane === 'art' && { height: artSize + spacing.lg }]}>
              {pane === 'art' ? (
                <Animated.View
                  key={current.id}
                  entering={FadeIn.duration(260)}
                  style={[styles.artShadow, { width: artSize, height: artSize }, artStyle]}
                >
                  {current.artwork ? (
                    <Image
                      source={{ uri: current.artwork }}
                      style={styles.art}
                      resizeMode="cover"
                    />
                  ) : (
                    <View style={[styles.art, { backgroundColor: colors.surfaceHigh }]} />
                  )}
                </Animated.View>
              ) : (
                <View style={[styles.lyricsWrap, { height: artSize + spacing.lg }]}>
                  <LyricsView
                    title={current.title}
                    artist={current.artist}
                    duration={current.duration}
                    position={shownPosition}
                    offset={lyricOffset}
                    onSeekLine={seek}
                  />
                  <View style={styles.offsetRow}>
                    <Pressable
                      onPress={() => setLyricOffset((v) => Math.round((v - 0.5) * 10) / 10)}
                      hitSlop={10}
                      style={styles.offsetBtn}
                    >
                      <Ionicons name="remove" size={15} color={colors.text} />
                    </Pressable>
                    <Text style={styles.offsetText}>
                      {lyricOffset > 0 ? '+' : ''}
                      {lyricOffset.toFixed(1)}s
                    </Text>
                    <Pressable
                      onPress={() => setLyricOffset((v) => Math.round((v + 0.5) * 10) / 10)}
                      hitSlop={10}
                      style={styles.offsetBtn}
                    >
                      <Ionicons name="add" size={15} color={colors.text} />
                    </Pressable>
                    {lyricOffset !== 0 ? (
                      <Pressable onPress={() => setLyricOffset(0)} hitSlop={10}>
                        <Text style={styles.offsetReset}>reset</Text>
                      </Pressable>
                    ) : null}
                  </View>
                </View>
              )}
            </View>

            {/* Title + artist + like */}
            <View style={styles.titleRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={1}>
                  {current.title}
                </Text>
                <Text style={styles.artist} numberOfLines={1}>
                  {current.artist}
                </Text>
              </View>
              <Pressable
                onPress={async () => {
                  if (offlineBusy) return;
                  setOfflineBusy(true);
                  try {
                    if (offlineSaved) {
                      await removeOffline(current.id);
                      setOfflineSaved(false);
                    } else {
                      await saveOffline(current);
                      setOfflineSaved(true);
                    }
                  } catch {
                    Alert.alert('Offline', 'Gagal mengunduh lagu.');
                  } finally {
                    setOfflineBusy(false);
                  }
                }}
                hitSlop={12}
                style={{ marginRight: spacing.sm }}
              >
                <Ionicons
                  name={offlineSaved ? 'cloud-done' : 'cloud-download-outline'}
                  size={24}
                  color={offlineSaved ? colors.accent : colors.text}
                />
              </Pressable>
              <Pressable onPress={() => toggleLike(current)} hitSlop={12}>
                <Animated.View entering={FadeIn.duration(200)}>
                  <Ionicons
                    name={liked ? 'heart' : 'heart-outline'}
                    size={26}
                    color={liked ? colors.danger : colors.text}
                  />
                </Animated.View>
              </Pressable>
              <Pressable onPress={() => setMenuOpen(true)} hitSlop={12} style={{ marginLeft: spacing.sm }}>
                <Ionicons name="ellipsis-horizontal" size={24} color={colors.text} />
              </Pressable>
            </View>

            {/* Running lyric row */}
            <Pressable
              onPress={() => setPane('lyrics')}
              style={styles.runningLyricRow}
            >
              <Ionicons name="musical-notes" size={14} color={colors.textDim} />
              <Text style={styles.runningLyricText} numberOfLines={1}>
                {runningLyric || 'Lirik'}
              </Text>
              <Ionicons name="chevron-forward" size={14} color={colors.textFaint} />
            </Pressable>

            {error ? <Text style={styles.error}>{error}</Text> : null}

            {current.gated ? (
              <View style={styles.gatedNote}>
                <Ionicons name="information-circle-outline" size={13} color={colors.textDim} />
                <Text style={styles.gatedText}>
                  Preview only: the artist limits full streaming on Audius
                </Text>
              </View>
            ) : null}

            {/* Scrub bar with plain times, Apple Music style */}
            <View style={styles.scrubWrap}>
              <ScrubBar
                position={shownPosition}
                duration={duration}
                tint={colors.text}
                onSeek={(v) => {
                  seek(v);
                  setScrubbing(null);
                }}
                onScrubStart={() => setScrubbing(position)}
                onScrubEnd={() => setScrubbing(null)}
              />
              <View style={styles.timeRow}>
                <Text style={styles.time}>{formatTime(shownPosition)}</Text>
                <View style={styles.hiresBadge}>
                  <Ionicons name="sparkles" size={11} color={colors.accent} />
                  <Text style={styles.hiresText}>
                    {QUALITY_LABELS[settings.audioQuality] === 'Lossless'
                      ? 'Hi-Res Lossless'
                      : QUALITY_LABELS[settings.audioQuality]}
                  </Text>
                </View>
                <Text style={styles.time}>-{formatTime(Math.max(0, duration - shownPosition))}</Text>
              </View>
            </View>

            {/* Transport controls */}
            <View style={styles.controls}>
              <Pressable onPress={toggleShuffle} hitSlop={14} style={styles.sideBtn}>
                <Ionicons
                  name="shuffle"
                  size={20}
                  color={shuffle ? colors.text : colors.textFaint}
                />
              </Pressable>
              <Pressable
                onPress={prev}
                onLongPress={() => seek(Math.max(0, position - 10))}
                hitSlop={14}
              >
                <Ionicons name="play-skip-back" size={34} color={colors.text} />
              </Pressable>
              <Pressable onPress={toggle} style={styles.playBtn} disabled={isLoading}>
                {isLoading ? (
                  <Text style={styles.playBtnLoading}>…</Text>
                ) : (
                  <Ionicons
                    name={isPlaying ? 'pause' : 'play'}
                    size={34}
                    color={colors.bg}
                    style={isPlaying ? undefined : { marginLeft: 4 }}
                  />
                )}
              </Pressable>
              <Pressable
                onPress={next}
                onLongPress={() => seek(Math.min(duration, position + 10))}
                hitSlop={14}
              >
                <Ionicons name="play-skip-forward" size={34} color={colors.text} />
              </Pressable>
              <Pressable onPress={cycleRepeat} hitSlop={14} style={styles.sideBtn}>
                <Ionicons
                  name="repeat"
                  size={20}
                  color={repeat === 'off' ? colors.textFaint : colors.text}
                />
                {repeat === 'one' ? <Text style={styles.oneBadge}>1</Text> : null}
              </Pressable>
            </View>

            {/* Volume slider */}
            <View style={styles.volumeRow}>
              <Ionicons name="volume-low" size={16} color={colors.textDim} />
              <Slider
                style={{ flex: 1 }}
                minimumValue={0}
                maximumValue={1}
                value={volume}
                onValueChange={setVolume}
                minimumTrackTintColor={colors.text}
                maximumTrackTintColor="rgba(255,255,255,0.18)"
                thumbTintColor={colors.text}
              />
              <Ionicons name="volume-high" size={20} color={colors.textDim} />
            </View>

            {/* Bottom row */}
            <View style={styles.bottomRow}>
              <Pressable onPress={() => setPane('lyrics')} hitSlop={10} style={styles.bottomIcon}>
                <Ionicons name="text-outline" size={20} color={colors.textDim} />
              </Pressable>
              <Glass style={styles.capsule} radius={radius.full} variant="clear">
                <Pressable onPress={() => setMenuOpen(true)} hitSlop={10} style={styles.capsuleBtn}>
                  <Ionicons name="headset" size={18} color={colors.text} />
                </Pressable>
                <Pressable onPress={() => Alert.alert('Dengar bersama', 'Segera hadir.')} hitSlop={10} style={styles.capsuleBtn}>
                  <Ionicons name="people" size={18} color={colors.text} />
                </Pressable>
              </Glass>
              <Pressable onPress={() => setQueueOpen(true)} hitSlop={10} style={styles.bottomIcon}>
                <Ionicons name="list" size={20} color={colors.textDim} />
              </Pressable>
            </View>
            <Text style={styles.deviceText}>Ponsel ini</Text>

            {/* Subtle footer: stats + track info */}
            <Pressable onPress={showInfo} hitSlop={8} style={styles.footer}>
              <Ionicons name="play-circle-outline" size={13} color={colors.textFaint} />
              <Text style={styles.footerText}>{formatCount(current.playCount)} plays</Text>
              <Ionicons name="heart-outline" size={13} color={colors.textFaint} />
              <Text style={styles.footerText}>{formatCount(current.favoriteCount)} likes</Text>
              <Ionicons name="ellipsis-horizontal-circle-outline" size={13} color={colors.textFaint} />
              <Text style={styles.footerText}>Info</Text>
            </Pressable>

            {settings.showStats ? (
              <Text style={styles.statsText}>
                {current.id.startsWith('yt:')
                  ? `YouTube Music · ${QUALITY_LABELS[settings.audioQuality]} · AAC ${
                      settings.audioQuality === 'low' ? '~48' : '~128'
                    } kbps`
                  : `Audius / Internet Archive · ${QUALITY_LABELS[settings.audioQuality]} · stream sumber`}
              </Text>
            ) : null}
          </ScrollView>
        </View>
      </Modal>
      {/* Menu sheet */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={(e) => e.stopPropagation()}>
            <Glass style={styles.menuGlass} radius={28} variant="clear">
              <View style={styles.menuHandle} />
              <Text style={styles.menuTitle}>Opsi pemutar</Text>
              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                <MenuRow icon="add" label="Tambah ke playlist" onPress={() => { setMenuOpen(false); setPlaylistOpen(true); }} />
                <MenuRow icon="cloud-download-outline" label="Unduh untuk offline" onPress={async () => {
                  setMenuOpen(false);
                  if (offlineBusy) return;
                  setOfflineBusy(true);
                  try {
                    if (offlineSaved) { await removeOffline(current.id); setOfflineSaved(false); }
                    else { await saveOffline(current); setOfflineSaved(true); }
                  } catch { Alert.alert('Offline', 'Gagal mengunduh lagu.'); }
                  finally { setOfflineBusy(false); }
                }} />
                <MenuRow icon="share-outline" label="Bagikan" onPress={() => { setMenuOpen(false); Share.share({ message: `${current.title} - ${current.artist}` }).catch(() => {}); }} />
                <MenuRow icon="albums-outline" label="Lihat album" onPress={() => { setMenuOpen(false); Alert.alert('Album', current.title); }} />
                <MenuRow icon="person-outline" label="Lihat artis" onPress={() => { setMenuOpen(false); Alert.alert('Artis', current.artist); }} />
                <MenuRow icon="speedometer-outline" label="Kecepatan putar" value={`${settings.playbackSpeed}x`} onPress={() => { setMenuOpen(false); setSpeedOpen(true); }} />
                <MenuRow icon="moon-outline" label="Sleep timer" value={sleepTimer === 'off' ? 'Nonaktif' : sleepTimer === 'end' ? 'Akhir lagu' : `${sleepTimer} menit`} onPress={() => { setMenuOpen(false); setSleepOpen(true); }} />
                <MenuRow icon="bar-chart-outline" label="Equalizer" value={settings.equalizerEnabled ? 'Aktif' : 'Nonaktif'} onPress={() => { setSetting('equalizerEnabled', !settings.equalizerEnabled); }} />
                <MenuRow icon="mic-outline" label="Karaoke (hilangkan vokal)" value="Toggle" onPress={() => Alert.alert('Karaoke', 'Efek karaoke (center-channel reduction) akan ditambahkan pada tahap berikutnya.') } />
                <MenuRow icon="water-outline" label="Reverb" value="Room" onPress={() => Alert.alert('Reverb', 'Pilihan Room/Hall/Plate/Cathedral akan ditambahkan pada tahap berikutnya.') } />
                <MenuRow icon="information-circle-outline" label="Statistik audio" value="Info" onPress={() => Alert.alert('Statistik audio', `Codec: MP3/AAC\nBit depth: 16-bit\nSample rate: 44.1 kHz\nKualitas: ${QUALITY_LABELS[settings.audioQuality]}`) } />
                <MenuRow icon="wifi-outline" label="Kualitas audio per jaringan" value="Wi-Fi / Data" onPress={() => Alert.alert('Kualitas audio', 'Atur di Pengaturan > Pemutaran.') } />
              </ScrollView>
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Speed picker */}
      <Modal visible={speedOpen} transparent animationType="fade" onRequestClose={() => setSpeedOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setSpeedOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={(e) => e.stopPropagation()}>
            <Glass style={styles.menuGlass} radius={28} variant="clear">
              <Text style={styles.menuTitle}>Kecepatan putar</Text>
              {[0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => (
                <Pressable key={v} style={styles.menuRow} onPress={() => { setSetting('playbackSpeed', v); setSpeedOpen(false); }}>
                  <Text style={styles.menuLabel}>{v}x</Text>
                  {settings.playbackSpeed === v ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
                </Pressable>
              ))}
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Sleep timer picker */}
      <Modal visible={sleepOpen} transparent animationType="fade" onRequestClose={() => setSleepOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setSleepOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={(e) => e.stopPropagation()}>
            <Glass style={styles.menuGlass} radius={28} variant="clear">
              <Text style={styles.menuTitle}>Sleep timer</Text>
              {[
                { key: 'off', label: 'Nonaktif' },
                { key: '15', label: '15 menit' },
                { key: '30', label: '30 menit' },
                { key: '45', label: '45 menit' },
                { key: '60', label: '60 menit' },
                { key: 'end', label: 'Akhir lagu ini' },
              ].map((o) => (
                <Pressable key={o.key} style={styles.menuRow} onPress={() => { setSleepTimer(o.key as any); setSleepOpen(false); }}>
                  <Text style={styles.menuLabel}>{o.label}</Text>
                  {sleepTimer === o.key ? <Ionicons name="checkmark" size={18} color={colors.accent} /> : null}
                </Pressable>
              ))}
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Playlist picker */}
      <Modal visible={playlistOpen} transparent animationType="fade" onRequestClose={() => setPlaylistOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setPlaylistOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={(e) => e.stopPropagation()}>
            <Glass style={styles.menuGlass} radius={28} variant="clear">
              <Text style={styles.menuTitle}>Tambah ke playlist</Text>
              {library.playlists.length === 0 ? (
                <Text style={styles.menuLabel}>Belum ada playlist.</Text>
              ) : (
                library.playlists.map((p) => (
                  <Pressable key={p.id} style={styles.menuRow} onPress={() => { addToPlaylist(p.id, current); setPlaylistOpen(false); Alert.alert('Playlist', `Ditambahkan ke ${p.name}`); }}>
                    <Text style={styles.menuLabel}>{p.name}</Text>
                  </Pressable>
                ))
              )}
            </Glass>
          </Pressable>
        </Pressable>
      </Modal>

      <QueueSheet visible={queueOpen} onClose={() => setQueueOpen(false)} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  backdropImage: { transform: [{ scale: 1.25 }] },
  scroll: {
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.xxl + spacing.xl,
    paddingBottom: spacing.xxl,
  },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  circleBtn: {
    width: 44,
    height: 44,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  circleBtnInner: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topArt: {
    width: 40,
    height: 40,
    borderRadius: 10,
    backgroundColor: colors.surfaceHigh,
  },
  topMeta: { flex: 1, paddingHorizontal: spacing.xs },
  topTitle: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
  },
  topArtist: {
    color: colors.textDim,
    fontSize: 12,
    marginTop: 1,
  },
  hiresBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.14)',
  },
  hiresText: {
    color: colors.textDim,
    fontSize: 10.5,
    fontWeight: '700',
  },

  paneTabs: {
    flexDirection: 'row',
    alignSelf: 'center',
    gap: 2,
    borderRadius: radius.full,
    padding: 3,
    marginBottom: spacing.md,
    overflow: 'hidden',
  },
  paneTab: {
    paddingHorizontal: spacing.lg,
    paddingVertical: 6,
    borderRadius: radius.full,
  },
  paneTabActive: { backgroundColor: 'rgba(255,255,255,0.22)' },
  paneTabText: { color: colors.textDim, fontSize: 11.5, fontWeight: '700' },
  paneTabTextActive: { color: colors.text },

  stage: { width: '100%', alignItems: 'center', justifyContent: 'center' },
  artShadow: {
    borderRadius: 22,
    backgroundColor: colors.surfaceHigh,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOpacity: 0.55,
        shadowRadius: 26,
        shadowOffset: { width: 0, height: 14 },
      },
      android: { elevation: 18 },
    }),
  },
  art: { width: '100%', height: '100%', borderRadius: 22 },

  lyricsWrap: { width: '100%' },
  offsetRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    marginTop: spacing.sm,
  },
  offsetBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  offsetText: {
    color: colors.textDim,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    minWidth: 42,
    textAlign: 'center',
  },
  offsetReset: { color: colors.text, fontSize: 10.5, fontWeight: '700' },

  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.lg,
    marginTop: spacing.lg,
  },
  title: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.5 },
  artist: { color: colors.textDim, fontSize: 17, fontWeight: '500', marginTop: 2 },
  error: { color: colors.danger, fontSize: 12, marginTop: spacing.sm },

  gatedNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.md,
  },
  gatedText: { color: colors.textDim, fontSize: 11.5, flexShrink: 1 },

  scrubWrap: { marginTop: spacing.lg },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 2,
    marginTop: -2,
  },
  time: {
    color: colors.textDim,
    fontSize: 11,
    fontVariant: ['tabular-nums'],
    fontWeight: '500',
  },

  controls: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.xs,
    marginTop: spacing.lg,
  },
  sideBtn: { width: 34, alignItems: 'center', justifyContent: 'center' },
  playBtn: {
    width: 72,
    height: 72,
    borderRadius: radius.full,
    backgroundColor: colors.text,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playBtnLoading: { color: colors.bg, fontSize: 20, fontWeight: '800' },
  oneBadge: {
    position: 'absolute',
    bottom: -8,
    alignSelf: 'center',
    color: colors.text,
    fontSize: 9,
    fontWeight: '800',
  },

  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.xl,
  },
  footerText: { color: colors.textFaint, fontSize: 11, marginRight: spacing.xs },
  statsText: {
    color: colors.textFaint,
    fontSize: 10,
    textAlign: 'center',
    marginTop: spacing.sm,
    letterSpacing: 0.2,
  },
  handleWrap: { alignItems: 'center', marginBottom: spacing.sm },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.30)',
    marginBottom: spacing.xs,
  },
  sourceText: { color: colors.textDim, fontSize: 11, fontWeight: '600' },
  runningLyricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    borderRadius: radius.full,
    backgroundColor: 'rgba(255,255,255,0.06)',
    marginTop: spacing.sm,
  },
  runningLyricText: { color: colors.text, fontSize: 13, flex: 1 },
  volumeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.lg,
  },
  bottomRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.sm,
  },
  bottomIcon: { padding: 6 },
  capsule: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
  capsuleBtn: { padding: 4 },
  deviceText: {
    color: colors.textFaint,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.sm,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },
  menuSheet: { padding: spacing.sm },
  menuGlass: { padding: spacing.lg, paddingBottom: spacing.xl },
  menuHandle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(255,255,255,0.25)',
    alignSelf: 'center',
    marginBottom: spacing.lg,
  },
  menuTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: spacing.md },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  menuLabel: { color: colors.text, fontSize: 14, flex: 1 },
  menuValue: { color: colors.textDim, fontSize: 12 },
});
