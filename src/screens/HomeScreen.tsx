import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Pressable,
} from 'react-native';
import { usePlayer } from '../state';
import { useLibrary } from '../state';
import { useSettings } from '../settings';
import { useTranslation } from 'react-i18next';
import { fetchTrending, GENRES, type Track } from '../api/audius';
import { fetchArchiveTracks, fetchFmaTracks } from '../api/archive';
import { fetchOpenverseTracks } from '../api/openverse';
import { colors, radius, spacing } from '../theme';
import { SectionHeader, TrackCard, TrackRow, Artwork } from '../components/Track';
import { ErrorState, Loading } from '../components/States';
import { AccountPopup } from '../components/AccountPopup';
import { Avatar } from '../components/Avatar';
import { useAccount } from '../account';
import { Glass } from '../components/Glass';
import { getAllPodcastEpisodes } from '../podcastService';
import { getEpisodeProgress } from '../podcastService';
import {
  loadProfile,
  saveProfile,
  recordPlay,
  topEntries,
  scoreTrack,
  type HomeProfile,
} from '../homeService';

const MOODS = ['Santai', 'Fokus', 'Olahraga', 'Perjalanan', 'Pesta'];

function greeting(): string {
  const h = new Date().getHours();
  if (h < 11) return 'Selamat pagi';
  if (h < 17) return 'Selamat siang';
  if (h < 20) return 'Selamat sore';
  return 'Selamat malam';
}

export function HomeScreen({
  onOpenSettings,
  onOpenAccount,
  onTrackLongPress,
}: {
  onOpenSettings?: () => void;
  onOpenAccount?: () => void;
  onTrackLongPress?: (track: Track) => void;
}) {
  const { play, current } = usePlayer();
  const { library } = useLibrary();
  const { settings } = useSettings();
  const { t } = useTranslation();
  const { active } = useAccount();

  const [accountOpen, setAccountOpen] = useState(false);
  const [tracks, setTracks] = useState<Track[]>([]);
  const [byGenre, setByGenre] = useState<Record<string, Track[]>>({});
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<HomeProfile | null>(null);
  const [mood, setMood] = useState(MOODS[0]);

  const accountId = settings.userName?.trim() || 'guest';

  const load = useCallback(async () => {
    setError(null);
    try {
      const trending = await fetchTrending(24);
      setTracks(trending);
      setLoading(false);

      const picks = GENRES.slice(0, 4);
      const results = await Promise.allSettled(picks.map((g) => fetchTrending(12, g)));
      const map: Record<string, Track[]> = {};
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') map[picks[i]] = r.value;
      });

      const archive = await fetchArchiveTracks({ rows: 10 }).catch(() => [] as Track[]);
      if (archive.length > 0) map['Archive'] = archive;

      const fma = await fetchFmaTracks(10).catch(() => [] as Track[]);
      if (fma.length > 0) map['FMA'] = fma;

      const cc = await fetchOpenverseTracks('electronic', 10).catch(() => [] as Track[]);
      if (cc.length > 0) map['Creative Commons'] = cc;

      setByGenre(map);
      const p = await loadProfile(accountId);
      setProfile(p);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Network error');
      setLoading(false);
    }
  }, [accountId]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    void load();
  }, [load]);

  useEffect(() => {
    // Reload profile when account changes.
    void loadProfile(accountId).then(setProfile);
  }, [accountId]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const handlePlay = useCallback(
    (track: Track, queue?: Track[]) => {
      play(track, queue);
      setProfile((prev) => {
        const base = prev ?? { accountId, playCounts: {}, likeCounts: {}, skipCounts: {}, recentTrackIds: [], artistScores: {}, genreScores: {} };
        const next = recordPlay(base, track);
        void saveProfile(next);
        return next;
      });
    },
    [play, accountId],
  );

  if (loading) return <Loading label="Memuat musik..." />;
  if (error && tracks.length === 0) return <ErrorState message={error} onRetry={load} />;

  const prof = profile ?? { accountId, playCounts: {}, likeCounts: {}, skipCounts: {}, recentTrackIds: [], artistScores: {}, genreScores: {} };

  const scored = [...tracks].sort((a, b) => scoreTrack(prof, b) - scoreTrack(prof, a));
  const quickPicks = scored.slice(0, 6);

  const recentTracks = library.recent.slice(0, 10);
  const likedTracks = Object.values(library.liked).slice(0, 10);

  const topArtists = topEntries(prof.artistScores, 3);
  const topGenres = topEntries(prof.genreScores, 3);

  const mainArtist = topArtists[0]?.[0] ?? (tracks[0]?.artist ?? '');
  const becauseTracks = tracks.filter((t) => t.artist === mainArtist).slice(0, 10);

  const favoriteGenre = topGenres[0]?.[0] ?? '';
  const genreTracks = favoriteGenre
    ? tracks.filter((t) => (t.genre || '').toLowerCase().includes(favoriteGenre.toLowerCase())).slice(0, 10)
    : tracks.slice(0, 10);

  const moodFiltered = quickPicks.filter((_, i) => i % MOODS.length !== MOODS.indexOf(mood) % 2);

  const continuePodcasts = getAllPodcastEpisodes()
    .filter((ep) => {
      const p = 0;
      return p >= 0;
    })
    .slice(0, 5);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.accent} />}
    >
      <View style={styles.greetingRow}>
        <View style={styles.greetingTextWrap}>
          <Text style={styles.greeting} numberOfLines={2}>
            {t(
              new Date().getHours() < 11
                ? 'home.greeting_morning'
                : new Date().getHours() < 17
                  ? 'home.greeting_afternoon'
                  : new Date().getHours() < 20
                    ? 'home.greeting_evening'
                    : 'home.greeting_night',
            )}, {(active?.name || settings.userName?.trim() || 'Pengguna').split(' ')[0]}
          </Text>
          <Text style={styles.subGreeting}>{t('home.ready')}</Text>
        </View>
        <Pressable onPress={() => setAccountOpen(true)} hitSlop={12} accessibilityLabel={`Profil ${active?.name ?? 'akun'}`} style={{ marginLeft: 12 }}>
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
        onOpenAccount={() => {
          setAccountOpen(false);
          onOpenAccount?.();
        }}
        onAddAccount={() => {}}
      />

      {/* Quick picks */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('home.quick_picks')}</Text>
        <View style={styles.quickGrid}>
          {quickPicks.map((t) => (
            <Pressable key={t.id} style={styles.quickCard} onPress={() => handlePlay(t, quickPicks)}>
              <Artwork uri={t.artwork} size={40} rounded={8} />
              <Text style={styles.quickTitle} numberOfLines={2}>
                {t.title}
              </Text>
            </Pressable>
          ))}
        </View>
      </View>

      {/* Listen again */}
      {recentTracks.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('home.listen_again')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
            {recentTracks.map((t) => (
              <Pressable key={t.id} style={styles.card} onPress={() => handlePlay(t, recentTracks)}>
                <Artwork uri={t.artwork} size={120} rounded={12} />
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {t.title}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {t.artist}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Mix for you */}
      {topArtists.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('home.mix_for_you')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
            {topArtists.map(([artist]) => (
              <Pressable key={artist} style={styles.mixCard} onPress={() => {}}>
                <View style={styles.mixCover}>
                  <Text style={styles.mixText}>Mix</Text>
                </View>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  Mix {artist}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {artist}
                </Text>
              </Pressable>
            ))}
            {topGenres.map(([genre]) => (
              <Pressable key={genre} style={styles.mixCard} onPress={() => {}}>
                <View style={[styles.mixCover, { backgroundColor: colors.accent }]}>
                  <Text style={styles.mixText}>Mix</Text>
                </View>
                <Text style={styles.cardTitle} numberOfLines={2}>
                  Mix {genre}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {genre}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Because you listened */}
      {becauseTracks.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('home.because_you_listened', { artist: mainArtist })}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
            {becauseTracks.map((t) => (
              <Pressable key={t.id} style={styles.card} onPress={() => handlePlay(t, becauseTracks)}>
                <Artwork uri={t.artwork} size={120} rounded={12} />
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {t.title}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {t.artist}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Mood chips */}
      <View style={styles.section}>
                  <Text style={styles.sectionTitle}>{t('home.mood')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipRow}>
          {MOODS.map((m) => (
            <Pressable key={m} onPress={() => setMood(m)} style={[styles.chip, mood === m && styles.chipActive]}>
              <Text style={[styles.chipText, mood === m && styles.chipTextActive]}>{m}</Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Favorite genre */}
      {favoriteGenre ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{favoriteGenre}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
            {genreTracks.map((t) => (
              <Pressable key={t.id} style={styles.card} onPress={() => handlePlay(t, genreTracks)}>
                <Artwork uri={t.artwork} size={120} rounded={12} />
                <Text style={styles.cardTitle} numberOfLines={2}>
                  {t.title}
                </Text>
                <Text style={styles.cardSub} numberOfLines={1}>
                  {t.artist}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>
      ) : null}

      {/* Trending */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>{t('home.trending_now')}</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hRow}>
          {tracks.slice(0, 10).map((t) => (
            <Pressable key={t.id} style={styles.card} onPress={() => handlePlay(t, tracks)}>
              <Artwork uri={t.artwork} size={120} rounded={12} />
              <Text style={styles.cardTitle} numberOfLines={2}>
                {t.title}
              </Text>
              <Text style={styles.cardSub} numberOfLines={1}>
                {t.artist}
              </Text>
            </Pressable>
          ))}
        </ScrollView>
      </View>

      {/* Continue podcast */}
      {continuePodcasts.length > 0 ? (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>{t('home.continue_podcast')}</Text>
          {continuePodcasts.map((ep) => (
            <TrackRow
              key={ep.id}
              track={{
                id: ep.id,
                title: ep.title,
                artist: ep.showTitle,
                artistHandle: '',
                artwork: ep.artwork as any,
                duration: ep.duration,
                genre: null,
                playCount: 0,
                favoriteCount: 0,
                permalink: '',
                streamUrl: ep.audioUrl,
                bpm: null,
                mood: null,
                gated: false,
              }}
              active={current?.id === ep.id}
              onPress={() => handlePlay(ep as any, continuePodcasts as any)}
            />
          ))}
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 160, gap: spacing.xl },
  greetingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: spacing.xxl + spacing.lg, gap: spacing.md },
  greetingTextWrap: { flex: 1, minWidth: 0 },
  greeting: { color: colors.text, fontSize: 24, fontWeight: '800', letterSpacing: -0.5, flexShrink: 1 },
  subGreeting: { color: colors.textDim, fontSize: 13, marginTop: 4 },
  avatarBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  circleBtnInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontSize: 14, fontWeight: '700' },
  section: { gap: spacing.md },
  sectionTitle: { color: colors.text, fontSize: 18, fontWeight: '800', letterSpacing: -0.3 },
  quickGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  quickCard: { width: '48%', flexDirection: 'row', alignItems: 'center', gap: spacing.sm, backgroundColor: colors.surfaceHigh, borderRadius: radius.md, padding: spacing.sm },
  quickTitle: { color: colors.text, fontSize: 12.5, fontWeight: '700', flex: 1 },
  hRow: { gap: spacing.md, paddingRight: spacing.lg },
  card: { width: 132, gap: spacing.sm },
  cardTitle: { color: colors.text, fontSize: 12.5, fontWeight: '700' },
  cardSub: { color: colors.textDim, fontSize: 11 },
  mixCard: { width: 132, gap: spacing.sm },
  mixCover: { width: 120, height: 120, borderRadius: 12, backgroundColor: colors.surfaceHigh, alignItems: 'center', justifyContent: 'center' },
  mixText: { color: colors.text, fontSize: 14, fontWeight: '800' },
  chipRow: { gap: spacing.sm, paddingRight: spacing.lg },
  chip: { paddingHorizontal: spacing.lg, paddingVertical: 7, borderRadius: radius.full, backgroundColor: colors.surfaceHigh },
  chipActive: { backgroundColor: colors.text },
  chipText: { color: colors.textDim, fontSize: 12.5, fontWeight: '700' },
  chipTextActive: { color: colors.bg },
});
