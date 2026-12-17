import React from 'react';
import { View, Text, StyleSheet, Modal, Pressable, ScrollView } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import type { PodcastEpisode } from '../api/podcast';
import { formatPublished } from '../api/podcast';
import { colors, radius, spacing } from '../theme';
import { formatTime } from '../format';
import { Artwork } from './Track';
import { Glass } from './Glass';

export function hasPlayableVideo(ep: PodcastEpisode | null): boolean {
  return Boolean(ep && ep.videoSources.length > 0);
}

/**
 * Episode detail sheet with the Audio / Video chooser.
 * The Video option only appears when the feed really exposes a video rendition,
 * so we never offer a button that cannot play.
 */
export function EpisodeSheet({
  episode,
  onClose,
  onPlay,
  onPlayVideo,
}: {
  episode: PodcastEpisode | null;
  onClose: () => void;
  onPlay: (ep: PodcastEpisode) => void;
  onPlayVideo?: (ep: PodcastEpisode, url: string) => void;
}) {
  if (!episode) return null;

  const video = episode.videoSources[0];

  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheetWrap} onPress={(e) => e.stopPropagation()}>
          <Glass style={styles.sheet} radius={28}>
            <View style={styles.handle} />

            <View style={styles.head}>
              <Artwork uri={episode.artwork} size={56} rounded={radius.sm} />
              <View style={{ flex: 1 }}>
                <Text style={styles.title} numberOfLines={2}>
                  {episode.title}
                </Text>
                <Text style={styles.sub} numberOfLines={1}>
                  {episode.showTitle}
                </Text>
                <Text style={styles.meta}>
                  {formatPublished(episode.publishedAt)}
                  {episode.duration > 0 ? ` · ${formatTime(episode.duration)}` : ''}
                </Text>
              </View>
            </View>

            <View style={styles.playRow}>
              <Pressable style={styles.audioBtn} onPress={() => onPlay(episode)}>
                <Ionicons name="headset" size={17} color={colors.bg} />
                <Text style={styles.audioBtnText}>Play audio</Text>
              </Pressable>

              {video ? (
                <Pressable
                  style={styles.videoBtn}
                  onPress={() => onPlayVideo?.(episode, video.url)}
                >
                  <Ionicons name="videocam" size={17} color={colors.text} />
                  <Text style={styles.videoBtnText}>
                    {video.kind === 'hls' ? 'Watch video' : 'Watch MP4'}
                  </Text>
                </Pressable>
              ) : null}
            </View>

            {!video ? (
              <View style={styles.noVideoHint}>
                <Ionicons name="information-circle-outline" size={13} color={colors.textFaint} />
                <Text style={styles.noVideoText}>
                  This episode is audio-only — its RSS feed has no video rendition.
                </Text>
              </View>
            ) : (
              <View style={styles.videoInfo}>
                <Ionicons name="film-outline" size={13} color={colors.accent} />
                <Text style={styles.videoInfoText}>
                  Video available{video.height ? ` at ${video.height}p` : ''} · {video.kind.toUpperCase()}
                </Text>
              </View>
            )}

            {episode.description ? (
              <ScrollView style={styles.descScroll}>
                <Text style={styles.desc}>{episode.description}</Text>
              </ScrollView>
            ) : null}
          </Glass>
        </Pressable>
      </Pressable>
    </Modal>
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
  head: { flexDirection: 'row', gap: spacing.md, alignItems: 'flex-start' },
  title: { color: colors.text, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  sub: { color: colors.textDim, fontSize: 12, marginTop: 2 },
  meta: { color: colors.textFaint, fontSize: 11, marginTop: 3 },

  playRow: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.lg },
  audioBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.accent,
    borderRadius: radius.full,
    paddingVertical: spacing.md,
  },
  audioBtnText: { color: colors.bg, fontSize: 13.5, fontWeight: '800' },
  videoBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.full,
    paddingVertical: spacing.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.3)',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  videoBtnText: { color: colors.text, fontSize: 13.5, fontWeight: '800' },

  noVideoHint: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, alignItems: 'center' },
  noVideoText: { color: colors.textFaint, fontSize: 10.5, flex: 1, lineHeight: 15 },
  videoInfo: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.md, alignItems: 'center' },
  videoInfoText: { color: colors.accent, fontSize: 10.5, fontWeight: '700' },

  descScroll: { maxHeight: 150, marginTop: spacing.md },
  desc: { color: colors.textDim, fontSize: 12, lineHeight: 18 },
});
