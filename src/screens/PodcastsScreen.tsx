import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  FlatList,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { usePlayer } from '../state';
import type { Track } from '../api/audius';
import {
  getPodcastShows,
  getPodcastShow,
  getPodcastEpisodes,
  getAllPodcastEpisodes,
  formatPodcastDate,
  PODCAST_CATEGORIES,
  type PodcastShowDetail,
  isFollowingShow,
  followShow,
  isBookmarkedEpisode,
  toggleBookmarkEpisode,
  isCompletedEpisode,
  getEpisodeProgress,
  getFollowedShowsIds,
  getBookmarkedEpisodeIds,
  getCompletedEpisodeIds,
} from '../podcastService';
import { colors, radius, spacing } from '../theme';
import { Artwork } from '../components/Track';
import { Glass } from '../components/Glass';
import { Avatar } from '../components/Avatar';
import { EmptyState } from '../components/States';
import { AccountPopup } from '../components/AccountPopup';
import { formatTime } from '../format';
import type { PodcastEpisode } from '../api/podcast';

export function PodcastsScreen({ onOpenSettings }: { onOpenSettings?: () => void } = {}) {
  const music = usePlayer();
  const shows = getPodcastShows();
  const allEpisodes = useMemo(() => getAllPodcastEpisodes(), []);

  const [accountOpen, setAccountOpen] = useState(false);
  const [followed, setFollowed] = useState<string[]>([]);
  const [bookmarks, setBookmarks] = useState<string[]>([]);
  const [completed, setCompleted] = useState<string[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [selectedShow, setSelectedShow] = useState<PodcastShowDetail | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [sortNewest, setSortNewest] = useState(true);
  const [loading] = useState(false);

  const refreshStorage = useCallback(async () => {
    const [f, b, c] = await Promise.all([
      getFollowedShowsIds(),
      getBookmarkedEpisodeIds(),
      getCompletedEpisodeIds(),
    ]);
    setFollowed(f);
    setBookmarks(b);
    setCompleted(c);
    const prog: Record<string, number> = {};
    for (const ep of allEpisodes) {
      prog[ep.id] = await getEpisodeProgress(ep.id);
    }
    setProgress(prog);
  }, [allEpisodes]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void refreshStorage();
  }, [refreshStorage]);

  const followedShows = useMemo(
    () => shows.filter((s) => followed.includes(s.id)),
    [shows, followed],
  );

  const newEpisodes = useMemo(() => {
    const followedSet = new Set(followed);
    return allEpisodes
      .filter((e) => followedSet.has(e.showId))
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .slice(0, 20);
  }, [allEpisodes, followed]);

  const recommended = useMemo(() => allEpisodes.slice(0, 8), [allEpisodes]);

  const continueEpisodes = useMemo(() => {
    return allEpisodes
      .filter((e) => (progress[e.id] ?? 0) > 0 && !completed.includes(e.id))
      .sort((a, b) => (progress[b.id] ?? 0) - (progress[a.id] ?? 0))
      .slice(0, 10);
  }, [allEpisodes, progress, completed]);

  const handleFollow = async (id: string) => {
    const now = !followed.includes(id);
    await followShow(id, now);
    setFollowed((prev) => (now ? [...prev, id] : prev.filter((x) => x !== id)));
  };

  const handleBookmark = async (id: string) => {
    const now = await toggleBookmarkEpisode(id);
    setBookmarks((prev) => (now ? [...prev, id] : prev.filter((x) => x !== id)));
  };

  const episodeToTrack = (ep: PodcastEpisode): Track => ({
    id: ep.id,
    title: ep.title,
    artist: ep.showTitle,
    artistHandle: '',
    artwork: ep.artwork,
    duration: ep.duration,
    genre: null,
    playCount: 0,
    favoriteCount: 0,
    permalink: '',
    streamUrl: ep.audioUrl,
    bpm: null,
    mood: null,
    gated: false,
  } as Track);

  const playEpisode = (ep: PodcastEpisode) => {
    music.play(episodeToTrack(ep), allEpisodes.map(episodeToTrack));
  };

  // ---------- Show detail ----------
  if (selectedShow) {
    const show = selectedShow;
    const eps = getPodcastEpisodes(show.id);
    const sorted = [...eps].sort((a, b) =>
      sortNewest ? b.publishedAt - a.publishedAt : a.publishedAt - b.publishedAt,
    );
    const isFollowing = followed.includes(show.id);
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable onPress={() => setSelectedShow(null)} hitSlop={12}>
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {show.title}
          </Text>
          <View style={{ width: 26 }} />
        </View>

        <ScrollView contentContainerStyle={styles.showScroll} showsVerticalScrollIndicator={false}>
          <View style={styles.showHead}>
            <Artwork uri={show.artwork} size={120} rounded={radius.md} />
            <View style={{ flex: 1, gap: spacing.xs }}>
              <Text style={styles.showTitle}>{show.title}</Text>
              <Text style={styles.showAuthor}>{show.author}</Text>
              <Text style={styles.showMeta}>
                {PODCAST_CATEGORIES.find((c) => c.id === show.category)?.label ?? show.genre} · {eps.length} episode
              </Text>
            </View>
          </View>

          <Text style={styles.desc} numberOfLines={3}>
            {show.description}
          </Text>
          <Pressable onPress={() => Alert.alert(show.title, show.description)}>
            <Text style={styles.readMore}>Baca selengkapnya</Text>
          </Pressable>

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => handleFollow(show.id)}
              style={[styles.capsule, isFollowing ? styles.capsuleActive : styles.capsuleFollow]}
            >
              <Text style={[styles.capsuleText, isFollowing && { color: colors.bg }]}>
                {isFollowing ? 'Mengikuti' : 'Ikuti'}
              </Text>
            </Pressable>
            <Glass style={styles.glassCapsule} radius={radius.full}>
              <Pressable onPress={() => eps.length && playEpisode(eps[0])} style={styles.glassCapsuleInner}>
                <Ionicons name="play" size={14} color={colors.text} />
                <Text style={styles.glassCapsuleText}>Putar episode terbaru</Text>
              </Pressable>
            </Glass>
            <Pressable hitSlop={10} style={styles.iconBtn}>
              <Ionicons name="share-outline" size={20} color={colors.text} />
            </Pressable>
            <Pressable
              hitSlop={10}
              style={styles.iconBtn}
              onPress={() =>
                Alert.alert('Opsi', 'Unduh semua\nTandai semua sudah didengar\nLaporkan')
              }
            >
              <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
            </Pressable>
          </View>

          <View style={styles.sortRow}>
            <Text style={styles.sectionTitle}>Episode</Text>
            <Pressable onPress={() => setSortNewest((v) => !v)} style={styles.sortBtn}>
              <Text style={styles.sortText}>{sortNewest ? 'Terbaru dulu' : 'Terlama dulu'}</Text>
              <Ionicons name="chevron-down" size={14} color={colors.textDim} />
            </Pressable>
          </View>

          {eps.length === 0 ? (
            <EmptyState icon="mic-outline" title="Belum ada episode" />
          ) : (
            sorted.map((ep) => {
              const isCurrent = music.current?.id === ep.id;
              const done = completed.includes(ep.id);
              const prog = progress[ep.id] ?? 0;
              return (
                <View key={ep.id} style={[styles.epRow, done && { opacity: 0.55 }]}>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={styles.epDate}>
                      {formatPodcastDate(ep.publishedAt)} · {formatTime(ep.duration)}
                    </Text>
                    <Text style={[styles.epTitle, isCurrent && { color: colors.accent }]} numberOfLines={2}>
                      {ep.title}
                    </Text>
                    <Text style={styles.epDesc} numberOfLines={2}>
                      {ep.description}
                    </Text>
                    {done ? <Text style={styles.doneLabel}>Sudah didengar</Text> : null}
                    {isCurrent ? (
                      <View style={styles.eqRow}>
                        <Ionicons name="stats-chart" size={12} color={colors.accent} />
                        <Text style={styles.eqText}>Sedang diputar · {formatTime(prog)}</Text>
                      </View>
                    ) : null}
                    {!done && prog > 0 ? (
                      <View style={styles.progressTrack}>
                        <View
                          style={[
                            styles.progressFill,
                            { width: `${Math.min(100, (prog / ep.duration) * 100)}%` },
                          ]}
                        />
                      </View>
                    ) : null}
                    <View style={styles.epActions}>
                      <Pressable
                        onPress={() => playEpisode(ep)}
                        style={styles.miniPlay}
                      >
                        <Ionicons name="play" size={12} color={colors.bg} />
                        <Text style={styles.miniPlayText}>Putar</Text>
                      </Pressable>
                      <Pressable onPress={() => handleBookmark(ep.id)} hitSlop={8}>
                        <Ionicons
                          name={bookmarks.includes(ep.id) ? 'bookmark' : 'bookmark-outline'}
                          size={16}
                          color={bookmarks.includes(ep.id) ? colors.accent : colors.textDim}
                        />
                      </Pressable>
                      <Pressable hitSlop={8} onPress={() => Alert.alert('Opsi', 'Unduh\nBookmark\nLainnya')}>
                        <Ionicons name="ellipsis-horizontal" size={16} color={colors.textDim} />
                      </Pressable>
                    </View>
                  </View>
                </View>
              );
            })
          )}
        </ScrollView>
      </View>
    );
  }

  // ---------- Category list ----------
  if (selectedCategory) {
    const cat = PODCAST_CATEGORIES.find((c) => c.id === selectedCategory);
    const catShows = shows.filter((s) => s.category === selectedCategory);
    const catEpisodes = allEpisodes
      .filter((e) => catShows.some((s) => s.id === e.showId))
      .sort((a, b) => b.publishedAt - a.publishedAt)
      .slice(0, 40);

    if (catShows.length === 0) {
      return (
        <View style={styles.root}>
          <View style={[styles.catHeader, { backgroundColor: cat?.color ?? colors.surfaceHigh }]}>
            <Glass style={styles.backCircle} radius={radius.full}>
              <Pressable onPress={() => setSelectedCategory(null)} hitSlop={12} style={styles.fill}>
                <View style={styles.circleInner}>
                  <Ionicons name="chevron-back" size={22} color={colors.text} />
                </View>
              </Pressable>
            </Glass>
            <Text style={styles.catTitle}>{cat?.label ?? 'Kategori'}</Text>
          </View>
          <View style={{ flex: 1, justifyContent: 'center' }}>
            <EmptyState icon="mic-outline" title="Belum ada acara" subtitle="Kategori ini belum memiliki acara." />
            <Pressable onPress={() => setSelectedCategory(null)} style={styles.emptyBtn}>
              <Text style={styles.emptyBtnText}>Kembali</Text>
            </Pressable>
          </View>
        </View>
      );
    }

    return (
      <View style={styles.root}>
        <ScrollView contentContainerStyle={{ paddingBottom: 160 }} showsVerticalScrollIndicator={false}>
          <View style={[styles.catHeader, { backgroundColor: cat?.color ?? colors.surfaceHigh }]}>
            <Glass style={styles.backCircle} radius={radius.full}>
              <Pressable onPress={() => setSelectedCategory(null)} hitSlop={12} style={styles.fill}>
                <View style={styles.circleInner}>
                  <Ionicons name="chevron-back" size={22} color={colors.text} />
                </View>
              </Pressable>
            </Glass>
            <View style={{ flex: 1 }}>
              <Text style={styles.catTitle}>{cat?.label ?? 'Kategori'}</Text>
              <Text style={styles.catCount}>{catShows.length} acara</Text>
            </View>
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Acara populer</Text>
            {catShows.map((s, idx) => (
              <Pressable key={s.id} style={styles.popRow} onPress={() => setSelectedShow(s)}>
                <Text style={styles.rank}>{idx + 1}</Text>
                <Artwork uri={s.artwork} size={56} rounded={8} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{s.title}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {s.author} · {getPodcastEpisodes(s.id).length} episode
                  </Text>
                </View>
                <Pressable
                  onPress={() => handleFollow(s.id)}
                  style={[styles.followCapsule, followed.includes(s.id) && styles.followCapsuleActive]}
                >
                  <Text
                    style={[
                      styles.followCapsuleText,
                      followed.includes(s.id) && { color: colors.bg },
                    ]}
                  >
                    {followed.includes(s.id) ? 'Mengikuti' : 'Ikuti'}
                  </Text>
                </Pressable>
              </Pressable>
            ))}
          </View>

          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Episode terbaru</Text>
            {catEpisodes.length === 0 ? (
              <EmptyState icon="mic-outline" title="Belum ada episode" />
            ) : (
              catEpisodes.map((ep) => (
                <View key={ep.id} style={styles.epRowSimple}>
                  <Artwork uri={ep.artwork} size={48} rounded={8} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.rowTitle} numberOfLines={2}>{ep.title}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {ep.showTitle} · {formatPodcastDate(ep.publishedAt)} · {formatTime(ep.duration)}
                    </Text>
                  </View>
                  <Pressable hitSlop={8} onPress={() => handleBookmark(ep.id)}>
                    <Ionicons
                      name={bookmarks.includes(ep.id) ? 'bookmark' : 'bookmark-outline'}
                      size={18}
                      color={bookmarks.includes(ep.id) ? colors.accent : colors.textDim}
                    />
                  </Pressable>
                  <Pressable
                    onPress={() => playEpisode(ep)}
                    style={styles.miniPlay}
                  >
                    <Ionicons name="play" size={12} color={colors.bg} />
                  </Pressable>
                </View>
              ))
            )}
          </View>
        </ScrollView>
      </View>
    );
  }

  // ---------- Main page ----------
  const isEmpty = followedShows.length === 0;

  return (
    <View style={styles.root}>
      <View style={styles.topBar}>
        <Text style={styles.heading}>Podcast</Text>
        <Pressable onPress={() => setAccountOpen(true)} hitSlop={12} accessibilityLabel="Profil akun">
          <Avatar size={36} />
        </Pressable>
      </View>

      <AccountPopup
        visible={accountOpen}
        onClose={() => setAccountOpen(false)}
        onOpenSettings={() => {
          setAccountOpen(false);
          onOpenSettings?.();
        }}
        onOpenAccount={() => setAccountOpen(false)}
        onAddAccount={() => {}}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {/* Empty state */}
        {isEmpty ? (
          <View style={styles.emptyBlock}>
            <Ionicons name="mic-outline" size={56} color={colors.textFaint} />
            <Text style={styles.emptyTitle}>Belum ada podcast yang diikuti</Text>
            <Text style={styles.emptySub}>Ikuti acara untuk melihatnya di sini.</Text>
            <Pressable
              onPress={() => {
                // scroll handled by user; focus categories by no-op
              }}
              style={styles.emptyBtn}
            >
              <Text style={styles.emptyBtnText}>Jelajahi podcast</Text>
            </Pressable>
          </View>
        ) : null}

        {/* Continue listening */}
        {continueEpisodes.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Lanjutkan mendengarkan</Text>
            {continueEpisodes.map((ep) => {
              const prog = progress[ep.id] ?? 0;
              return (
                <Pressable
                  key={ep.id}
                  style={styles.contRow}
                  onPress={() => playEpisode(ep)}
                >
                  <Artwork uri={ep.artwork} size={56} rounded={8} />
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={styles.rowTitle} numberOfLines={2}>{ep.title}</Text>
                    <Text style={styles.rowSub} numberOfLines={1}>
                      {ep.showTitle} · Sisa {Math.max(1, Math.round((ep.duration - prog) / 60))} mnt
                    </Text>
                    <View style={styles.progressTrack}>
                      <View style={[styles.progressFill, { width: `${Math.min(100, (prog / ep.duration) * 100)}%` }]} />
                    </View>
                  </View>
                  <Glass style={styles.playCircle} radius={radius.full}>
                    <Pressable onPress={() => playEpisode(ep)} style={styles.fill}>
                      <View style={styles.circleInner}>
                        <Ionicons name="play" size={16} color={colors.text} />
                      </View>
                    </Pressable>
                  </Glass>
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Your shows */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Acara Anda</Text>
          {followedShows.length === 0 ? (
            <Text style={styles.dim}>Belum ada acara yang diikuti.</Text>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
              {followedShows.map((s) => (
                <Pressable key={s.id} style={styles.showCard} onPress={() => setSelectedShow(s)}>
                  <View>
                    <Artwork uri={s.artwork} size={112} rounded={12} />
                    {s.isNew ? <View style={styles.redDot} /> : null}
                  </View>
                  <Text style={styles.showCardTitle} numberOfLines={2}>{s.title}</Text>
                </Pressable>
              ))}
            </ScrollView>
          )}
        </View>

        {/* New episodes */}
        {newEpisodes.length > 0 ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Episode baru</Text>
            {newEpisodes.map((ep) => (
              <View key={ep.id} style={styles.epRowSimple}>
                <Artwork uri={ep.artwork} size={52} rounded={8} />
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={styles.rowTitle} numberOfLines={2}>{ep.title}</Text>
                  <Text style={styles.rowSub} numberOfLines={1}>
                    {ep.showTitle} · {formatPodcastDate(ep.publishedAt)} · {formatTime(ep.duration)}
                  </Text>
                </View>
                <Pressable hitSlop={8} onPress={() => Alert.alert('Opsi', '...')}>
                  <Ionicons name="ellipsis-horizontal" size={18} color={colors.textDim} />
                </Pressable>
                <Pressable hitSlop={8} onPress={() => handleBookmark(ep.id)}>
                  <Ionicons
                    name={bookmarks.includes(ep.id) ? 'bookmark' : 'bookmark-outline'}
                    size={18}
                    color={bookmarks.includes(ep.id) ? colors.accent : colors.textDim}
                  />
                </Pressable>
              </View>
            ))}
          </View>
        ) : null}

        {/* Recommended */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Rekomendasi episode</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
            {recommended.map((ep) => (
              <Pressable key={ep.id} style={styles.recCard} onPress={() => playEpisode(ep)}>
                <Artwork uri={ep.artwork} size={120} rounded={12} />
                <Text style={styles.recTitle} numberOfLines={2}>{ep.title}</Text>
                <Text style={styles.recSub} numberOfLines={1}>{ep.showTitle}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Categories */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Jelajahi kategori</Text>
          <View style={styles.catGrid}>
            {PODCAST_CATEGORIES.map((c) => (
              <Pressable
                key={c.id}
                style={[styles.catCard, { backgroundColor: c.color }]}
                onPress={() => setSelectedCategory(c.id)}
              >
                <Text style={styles.catLabel}>{c.label}</Text>
              </Pressable>
            ))}
          </View>
        </View>

        {/* Popular shows */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Podcast populer</Text>
          {shows.map((s, idx) => (
            <Pressable key={s.id} style={styles.popRow} onPress={() => setSelectedShow(s)}>
              <Text style={styles.rank}>{idx + 1}</Text>
              <Artwork uri={s.artwork} size={52} rounded={8} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.rowTitle} numberOfLines={2}>{s.title}</Text>
                <Text style={styles.rowSub} numberOfLines={1}>
                  {PODCAST_CATEGORIES.find((c) => c.id === s.category)?.label ?? s.genre}
                </Text>
              </View>
              <Pressable
                onPress={() => handleFollow(s.id)}
                style={[styles.followCapsule, followed.includes(s.id) && styles.followCapsuleActive]}
              >
                <Text
                  style={[
                    styles.followCapsuleText,
                    followed.includes(s.id) && { color: colors.bg },
                  ]}
                >
                  {followed.includes(s.id) ? 'Mengikuti' : 'Ikuti'}
                </Text>
              </Pressable>
            </Pressable>
          ))}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  heading: { color: colors.text, fontSize: 32, fontWeight: '800', letterSpacing: -0.8, flex: 1, minWidth: 0 },
  avatarBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFill },
  circleInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontSize: 14, fontWeight: '700' },

  content: { paddingHorizontal: spacing.lg, paddingBottom: 160, gap: spacing.xl },
  section: { gap: spacing.md },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  dim: { color: colors.textDim, fontSize: 13 },

  emptyBlock: { alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xl },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  emptySub: { color: colors.textDim, fontSize: 13 },
  emptyBtn: {
    marginTop: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.md,
    borderRadius: radius.full,
    backgroundColor: colors.accent,
  },
  emptyBtnText: { color: colors.bg, fontSize: 13, fontWeight: '800' },

  contRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rowTitle: { color: colors.text, fontSize: 14, fontWeight: '700' },
  rowSub: { color: colors.textDim, fontSize: 12 },

  progressTrack: { height: 3, backgroundColor: 'rgba(255,255,255,0.12)', borderRadius: 2, marginTop: 4 },
  progressFill: { height: 3, backgroundColor: colors.accent, borderRadius: 2 },

  playCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },

  hRow: { gap: spacing.md, paddingRight: spacing.lg },
  showCard: { width: 120, gap: spacing.sm },
  showCardTitle: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
  redDot: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#EF4444',
    borderWidth: 2,
    borderColor: colors.bg,
  },

  epRowSimple: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },

  recCard: { width: 132, gap: spacing.sm },
  recTitle: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
  recSub: { color: colors.textDim, fontSize: 11 },

  catGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  catCard: {
    width: '48%',
    height: 72,
    borderRadius: radius.md,
    alignItems: 'flex-start',
    justifyContent: 'flex-end',
    padding: spacing.md,
  },
  catLabel: { color: '#fff', fontSize: 13, fontWeight: '800' },

  popRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  rank: { color: colors.textFaint, fontSize: 12, fontWeight: '700', width: 18, fontVariant: ['tabular-nums'] },
  showRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  showRowTitle: { color: colors.text, fontSize: 14.5, fontWeight: '700' },
  showRowAuthor: { color: colors.textDim, fontSize: 12 },
  followCapsule: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: colors.accent,
  },
  followCapsuleActive: { backgroundColor: colors.accent },
  followCapsuleText: { color: colors.accent, fontSize: 11.5, fontWeight: '700' },

  catHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.xl,
    borderBottomLeftRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  backCircle: { width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  catTitle: { color: '#fff', fontSize: 24, fontWeight: '800', letterSpacing: -0.4 },
  catCount: { color: 'rgba(255,255,255,0.8)', fontSize: 12, marginTop: 2 },

  // show detail
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
  },
  headerTitle: { color: colors.text, fontSize: 16, fontWeight: '700', flex: 1 },
  showScroll: { paddingHorizontal: spacing.lg, paddingBottom: 160, gap: spacing.md },
  showHead: { flexDirection: 'row', gap: spacing.lg, alignItems: 'center' },
  showTitle: { color: colors.text, fontSize: 22, fontWeight: '800', letterSpacing: -0.4 },
  showAuthor: { color: colors.textDim, fontSize: 13 },
  showMeta: { color: colors.textFaint, fontSize: 11 },
  desc: { color: colors.textDim, fontSize: 13, lineHeight: 19 },
  readMore: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  capsule: {
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
  },
  capsuleFollow: { backgroundColor: colors.accent },
  capsuleActive: { backgroundColor: colors.surfaceHigh, borderWidth: 1, borderColor: colors.textDim },
  capsuleText: { color: colors.bg, fontSize: 13, fontWeight: '800' },
  glassCapsule: { overflow: 'hidden' },
  glassCapsuleInner: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: spacing.md, paddingVertical: spacing.sm },
  glassCapsuleText: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
  iconBtn: { padding: 6 },
  sortRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: spacing.md },
  sortBtn: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  sortText: { color: colors.textDim, fontSize: 12, fontWeight: '600' },
  epRow: { paddingVertical: spacing.md, gap: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: 'rgba(255,255,255,0.06)' },
  epDate: { color: colors.textFaint, fontSize: 11 },
  epTitle: { color: colors.text, fontSize: 15, fontWeight: '700', lineHeight: 20 },
  epDesc: { color: colors.textDim, fontSize: 12, lineHeight: 17 },
  doneLabel: { color: colors.textFaint, fontSize: 11, fontWeight: '700' },
  eqRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  eqText: { color: colors.accent, fontSize: 11 },
  epActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.xs },
  miniPlay: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.md,
    paddingVertical: 5,
    borderRadius: radius.full,
  },
  miniPlayText: { color: colors.bg, fontSize: 11, fontWeight: '800' },
});
