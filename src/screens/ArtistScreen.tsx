'use no memo';
import React, { useState, useEffect } from 'react';
import { View, Text, StyleSheet, ScrollView, Pressable, Image, ActivityIndicator, Modal } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, useAnimatedScrollHandler, interpolate, Extrapolation } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';
import { Glass } from '../components/Glass';
import { usePlayer } from '../state';
import { getArtist, followArtist, isFollowing, type ArtistProfile } from '../artistService';

type Props = { artistId: string; onBack: () => void };

export function ArtistScreen({ artistId, onBack }: Props) {
  'use no memo';
  const insets = useSafeAreaInsets();
  const { play } = usePlayer();
  const [artist, setArtist] = useState<ArtistProfile | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [followed, setFollowed] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [bioFull, setBioFull] = useState(false);
  const [discFilter, setDiscFilter] = useState<'Semua' | 'Album' | 'Single & EP'>('Semua');
  const scrollY = useSharedValue(0);
  const scrollHandler = useAnimatedScrollHandler((e) => { scrollY.value = e.contentOffset.y; });
  const coverStyle = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [0, 200], [1, 0.3], Extrapolation.CLAMP), transform: [{ scale: interpolate(scrollY.value, [0, 200], [1, 0.7], Extrapolation.CLAMP) }] }));
  const stickyStyle = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [180, 240], [0, 1], Extrapolation.CLAMP) }));

  useEffect(() => {
    const t0 = setTimeout(() => setLoading(true), 0);
    const t = setTimeout(() => {
      setError(null);
      const a = getArtist(artistId);
      if (!a) setError('Artis tidak ditemukan.');
      else { setArtist(a); setFollowed(isFollowing(a.id)); }
      setLoading(false);
    }, 400);
    return () => { clearTimeout(t0); clearTimeout(t); };
  }, [artistId]);

  const toggleFollow = () => {
    if (!artist) return;
    const next = !followed;
    setFollowed(next);
    followArtist(artist.id, next);
  };

  if (loading) {
    return (
      <View style={[styles.root, { paddingTop: insets.top }]}>
        <View style={styles.skeletonHeader} />
        <ActivityIndicator color={colors.accent} style={{ marginTop: spacing.xl }} />
      </View>
    );
  }
  if (error || !artist) {
    return (
      <View style={[styles.root, { paddingTop: insets.top, alignItems: 'center', justifyContent: 'center' }]}>
        <Text style={styles.emptyTitle}>{error ?? 'Tidak ada data.'}</Text>
        <Pressable style={styles.retryBtn} onPress={() => { setError(null); setLoading(true); setTimeout(() => { const a = getArtist(artistId); if (a) { setArtist(a); setFollowed(isFollowing(a.id)); } else setError('Artis tidak ditemukan.'); setLoading(false); }, 400); }}>
          <Text style={styles.retryText}>Coba lagi</Text>
        </Pressable>
        <Pressable style={{ marginTop: spacing.lg }} onPress={onBack}><Text style={{ color: colors.textDim }}>Kembali</Text></Pressable>
      </View>
    );
  }


  const filteredDisc = artist.discography.filter((d) => {
    if (discFilter === 'Semua') return true;
    if (discFilter === 'Album') return d.type === 'Album';
    return d.type === 'Single' || d.type === 'EP';
  });

  return (
    <View style={styles.root}>
      {/* Sticky header */}
      <Animated.View style={[styles.stickyHeader, { paddingTop: insets.top }, stickyStyle]}>
        <Glass style={StyleSheet.absoluteFill} variant="clear" />
        <View style={styles.stickyRow}>
          <Glass style={styles.glassBtn} radius={radius.full} variant="clear">
            <Pressable onPress={onBack} hitSlop={12} style={StyleSheet.absoluteFill}>
              <View style={styles.circleBtnInner}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </View>
            </Pressable>
          </Glass>
          <Text style={styles.stickyTitle} numberOfLines={1}>{artist.name}</Text>
          <Pressable style={styles.miniPlay} onPress={() => artist.topTracks[0] && play(artist.topTracks[0], artist.topTracks)}>
            <Ionicons name="play" size={14} color={colors.bg} />
          </Pressable>
        </View>
      </Animated.View>

      <Animated.ScrollView
        onScroll={scrollHandler}
        scrollEventThrottle={16}
        contentContainerStyle={{ paddingBottom: 160 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <Animated.View style={coverStyle}>
            {artist.cover ? <Image source={{ uri: artist.cover }} style={styles.cover} /> : <View style={[styles.cover, { backgroundColor: colors.surface }]} />}
            <View style={styles.gradient} />
          </Animated.View>
          <Glass style={[styles.glassBtn, styles.backBtn, { top: insets.top + spacing.sm }]} radius={radius.full} variant="clear">
            <Pressable onPress={onBack} hitSlop={12} style={StyleSheet.absoluteFill}>
              <View style={styles.circleBtnInner}>
                <Ionicons name="chevron-back" size={20} color={colors.text} />
              </View>
            </Pressable>
          </Glass>
          <Glass style={[styles.glassBtn, styles.menuBtn, { top: insets.top + spacing.sm }]} radius={radius.full} variant="clear">
            <Pressable onPress={() => setMenuOpen(true)} hitSlop={12} style={StyleSheet.absoluteFill}>
              <View style={styles.circleBtnInner}>
                <Ionicons name="ellipsis-horizontal" size={20} color={colors.text} />
              </View>
            </Pressable>
          </Glass>
          <View style={styles.headerText}>
            <Text style={styles.artistName}>{artist.name}</Text>
            <View style={styles.subRow}>
              <Text style={styles.listeners}>{artist.monthlyListeners.toLocaleString('id-ID')} pendengar bulanan</Text>
              {artist.verified ? <Ionicons name="checkmark-circle" size={16} color={colors.accent} style={{ marginLeft: 6 }} /> : null}
            </View>
          </View>
        </View>

        {/* Actions */}
        <View style={styles.actionsRow}>
          <Pressable style={styles.playBtn} onPress={() => artist.topTracks[0] && play(artist.topTracks[0], artist.topTracks)}>
            <Ionicons name="play" size={18} color={colors.bg} />
            <Text style={styles.playText}>Putar</Text>
          </Pressable>
          <Glass style={styles.glassCapsule} radius={radius.full} variant="clear">
            <Pressable style={StyleSheet.absoluteFill} onPress={() => { if (artist.topTracks[0]) play(artist.topTracks[Math.floor(Math.random() * artist.topTracks.length)], artist.topTracks); }}>
              <View style={styles.capsuleInner}>
                <Ionicons name="shuffle" size={18} color={colors.text} />
                <Text style={styles.capsuleText}>Acak</Text>
              </View>
            </Pressable>
          </Glass>
          <Pressable style={[styles.outlineCapsule, followed && styles.followingCapsule]} onPress={toggleFollow}>
            <Text style={[styles.outlineText, followed && styles.followingText]}>{followed ? 'Mengikuti' : 'Ikuti'}</Text>
          </Pressable>
          <Pressable style={styles.iconBtn}>
            <Ionicons name="share-outline" size={20} color={colors.text} />
          </Pressable>
        </View>

        {/* Latest release */}
        {artist.latestRelease ? (
          <View style={styles.section}>
            <Text style={styles.sectionTitle}>Rilisan terbaru</Text>
            <Pressable style={styles.releaseCard}>
              <Image source={{ uri: artist.latestRelease.artwork ?? undefined }} style={styles.releaseArt} />
              <View style={{ flex: 1 }}>
                <Text style={styles.releaseTitle}>{artist.latestRelease.title}</Text>
                <Text style={styles.releaseSub}>{artist.latestRelease.type} • {artist.latestRelease.year}</Text>
              </View>
              <Pressable style={styles.releasePlay} onPress={() => {}}>
                <Ionicons name="play" size={16} color={colors.bg} />
              </Pressable>
            </Pressable>
          </View>
        ) : null}

        {/* Top tracks */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Lagu terpopuler</Text>
          {artist.topTracks.map((t, i) => (
            <Pressable key={t.id} style={styles.trackRow} onPress={() => play(t, artist.topTracks)}>
              <Text style={styles.trackNum}>{i + 1}</Text>
              <Image source={{ uri: t.artwork ?? undefined }} style={styles.trackArt} />
              <View style={{ flex: 1 }}>
                <Text style={styles.trackTitle} numberOfLines={1}>{t.title}</Text>
                <Text style={styles.trackSub}>{t.playCount.toLocaleString('id-ID')} putar</Text>
              </View>
              <Text style={styles.trackDur}>{Math.floor(t.duration / 60)}:{String(t.duration % 60).padStart(2, '0')}</Text>
              <Pressable hitSlop={8}><Ionicons name="ellipsis-horizontal" size={18} color={colors.textDim} /></Pressable>
            </Pressable>
          ))}
          <Pressable style={styles.seeAllBtn}><Text style={styles.seeAllText}>Lihat semua</Text></Pressable>
        </View>

        {/* Discography */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Diskografi</Text>
          <View style={styles.chipRow}>
            {(['Semua', 'Album', 'Single & EP'] as const).map((c) => {
              const active = discFilter === c;
              if (active) {
                return (
                  <Pressable key={c} onPress={() => setDiscFilter(c)} style={[styles.discChip, styles.discChipActive]}>
                    <Text style={[styles.discChipText, styles.discChipTextActive]}>{c}</Text>
                  </Pressable>
                );
              }
              return (
                <Glass key={c} style={styles.discChip} radius={radius.full} variant="clear">
                  <Pressable onPress={() => setDiscFilter(c)} style={StyleSheet.absoluteFill}>
                    <View style={styles.chipInner}>
                      <Text style={styles.discChipText}>{c}</Text>
                    </View>
                  </Pressable>
                </Glass>
              );
            })}
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
            {filteredDisc.map((d) => (
              <View key={d.id} style={styles.discCard}>
                <Image source={{ uri: d.artwork ?? undefined }} style={styles.discArt} />
                <Text style={styles.discTitle} numberOfLines={1}>{d.title}</Text>
                <Text style={styles.discSub}>{d.year}</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* Videos */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Video musik</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
            {artist.videos.map((v) => (
              <View key={v.id} style={styles.videoCard}>
                <Image source={{ uri: v.thumbnail ?? undefined }} style={styles.videoThumb} />
                <Text style={styles.videoTitle} numberOfLines={2}>{v.title}</Text>
                <Text style={styles.videoSub}>{v.views.toLocaleString('id-ID')} tontonan</Text>
              </View>
            ))}
          </ScrollView>
        </View>

        {/* About */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Tentang</Text>
          <View style={styles.aboutRow}>
            {artist.avatar ? <Image source={{ uri: artist.avatar }} style={styles.aboutAvatar} /> : null}
            <View style={{ flex: 1 }}>
              <Text style={styles.bio} numberOfLines={bioFull ? undefined : 3}>{artist.bio}</Text>
              <Pressable onPress={() => setBioFull((v) => !v)}><Text style={styles.readMore}>{bioFull ? 'Tutup' : 'Baca selengkapnya'}</Text></Pressable>
              <Text style={styles.aboutMeta}>Asal: {artist.origin}</Text>
              <Text style={styles.aboutMeta}>Berdiri: {artist.formedYear}</Text>
              <Text style={styles.aboutMeta}>Pendengar bulanan: {artist.monthlyListeners.toLocaleString('id-ID')}</Text>
            </View>
          </View>
        </View>

        {/* Similar */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Artis serupa</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.lg }}>
            {artist.similar.map((s) => (
              <Pressable key={s.id} style={styles.similarCard}>
                {s.avatar ? <Image source={{ uri: s.avatar }} style={styles.similarAvatar} /> : <View style={styles.similarAvatar} />}
                <Text style={styles.similarName} numberOfLines={1}>{s.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Playlists */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Playlist dengan artis ini</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: spacing.md }}>
            {artist.playlists.map((p) => (
              <View key={p.id} style={styles.playlistCard}>
                <Image source={{ uri: p.artwork ?? undefined }} style={styles.playlistArt} />
                <Text style={styles.playlistTitle} numberOfLines={1}>{p.title}</Text>
                <Text style={styles.playlistSub}>{p.trackCount} lagu</Text>
              </View>
            ))}
          </ScrollView>
        </View>
      </Animated.ScrollView>

      {/* Menu sheet */}
      <Modal visible={menuOpen} transparent animationType="slide" onRequestClose={() => setMenuOpen(false)}>
        <Pressable style={styles.menuBackdrop} onPress={() => setMenuOpen(false)}>
          <Pressable style={styles.menuSheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.handle} />
            {[
              { label: followed ? 'Berhenti mengikuti' : 'Ikuti', onPress: () => { toggleFollow(); setMenuOpen(false); } },
              { label: 'Putar radio artis', onPress: () => setMenuOpen(false) },
              { label: 'Bagikan profil', onPress: () => setMenuOpen(false) },
              { label: 'Unduh lagu terpopuler', onPress: () => setMenuOpen(false) },
              { label: 'Laporkan', onPress: () => setMenuOpen(false) },
            ].map((a) => (
              <Pressable key={a.label} style={styles.menuItem} onPress={a.onPress}>
                <Text style={styles.menuText}>{a.label}</Text>
              </Pressable>
            ))}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  skeletonHeader: { height: 300, backgroundColor: 'rgba(255,255,255,0.06)' },
  stickyHeader: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 10, paddingBottom: spacing.sm },
  stickyRow: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: spacing.lg, gap: spacing.md },
  stickyTitle: { flex: 1, color: colors.text, fontSize: 16, fontWeight: '700' },
  miniPlay: { width: 32, height: 32, borderRadius: 16, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  header: { height: 360, justifyContent: 'flex-end' },
  cover: { ...StyleSheet.absoluteFill, width: '100%', height: 360 },
  gradient: { ...StyleSheet.absoluteFill, backgroundColor: 'rgba(0,0,0,0.35)' },
  glassBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  circleBtnInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  capsuleInner: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.xs, paddingHorizontal: spacing.md },
  chipInner: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: spacing.md },
  backBtn: { position: 'absolute', left: spacing.lg },
  menuBtn: { position: 'absolute', right: spacing.lg },
  headerText: { position: 'absolute', left: spacing.lg, bottom: spacing.lg },
  artistName: { color: colors.text, fontSize: 34, fontWeight: '800' },
  subRow: { flexDirection: 'row', alignItems: 'center', marginTop: 4 },
  listeners: { color: colors.textDim, fontSize: 13 },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, paddingHorizontal: spacing.lg, marginTop: spacing.md },
  playBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.accent, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full },
  playText: { color: colors.bg, fontWeight: '700' },
  glassCapsule: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full, overflow: 'hidden' },
  capsuleText: { color: colors.text, fontWeight: '600' },
  outlineCapsule: { borderWidth: 1, borderColor: colors.textDim, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full },
  outlineText: { color: colors.text, fontWeight: '600' },
  followingCapsule: { backgroundColor: 'rgba(255,255,255,0.1)', borderColor: 'transparent' },
  followingText: { color: colors.text },
  iconBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: colors.textDim, alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: spacing.xl, paddingHorizontal: spacing.lg },
  sectionTitle: { color: colors.text, fontSize: 20, fontWeight: '700', marginBottom: spacing.md },
  releaseCard: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: radius.md, padding: spacing.md },
  releaseArt: { width: 64, height: 64, borderRadius: radius.sm },
  releaseTitle: { color: colors.text, fontSize: 16, fontWeight: '700' },
  releaseSub: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  releasePlay: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.accent, alignItems: 'center', justifyContent: 'center' },
  trackRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, paddingVertical: spacing.sm },
  trackNum: { color: colors.textDim, width: 20, textAlign: 'center' },
  trackArt: { width: 48, height: 48, borderRadius: radius.sm },
  trackTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  trackSub: { color: colors.textDim, fontSize: 12 },
  trackDur: { color: colors.textDim, fontSize: 12 },
  seeAllBtn: { marginTop: spacing.sm },
  seeAllText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  chipRow: { flexDirection: 'row', gap: spacing.sm, marginBottom: spacing.md },
  discChip: { paddingHorizontal: spacing.md, paddingVertical: spacing.xs, borderRadius: radius.full, backgroundColor: 'rgba(255,255,255,0.08)' },
  discChipActive: { backgroundColor: colors.accent },
  discChipText: { color: colors.textDim, fontSize: 13, fontWeight: '600' },
  discChipTextActive: { color: colors.bg },
  discCard: { width: 120 },
  discArt: { width: 120, height: 120, borderRadius: radius.sm },
  discTitle: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: spacing.xs },
  discSub: { color: colors.textDim, fontSize: 12 },
  videoCard: { width: 220 },
  videoThumb: { width: 220, height: 124, borderRadius: radius.sm },
  videoTitle: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: spacing.xs },
  videoSub: { color: colors.textDim, fontSize: 12 },
  aboutRow: { flexDirection: 'row', gap: spacing.md },
  aboutAvatar: { width: 64, height: 64, borderRadius: 32 },
  bio: { color: colors.textDim, fontSize: 14, lineHeight: 20 },
  readMore: { color: colors.accent, fontSize: 13, fontWeight: '600', marginTop: 4 },
  aboutMeta: { color: colors.textFaint, fontSize: 12, marginTop: 2 },
  similarCard: { alignItems: 'center', width: 72 },
  similarAvatar: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.surface },
  similarName: { color: colors.text, fontSize: 12, marginTop: spacing.xs, textAlign: 'center' },
  playlistCard: { width: 140 },
  playlistArt: { width: 140, height: 140, borderRadius: radius.sm },
  playlistTitle: { color: colors.text, fontSize: 13, fontWeight: '600', marginTop: spacing.xs },
  playlistSub: { color: colors.textDim, fontSize: 12 },
  emptyTitle: { color: colors.text, fontSize: 16, fontWeight: '600' },
  retryBtn: { marginTop: spacing.md, paddingHorizontal: spacing.lg, paddingVertical: spacing.sm, borderRadius: radius.full, backgroundColor: colors.accent },
  retryText: { color: colors.bg, fontWeight: '700' },
  menuBackdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  menuSheet: { backgroundColor: colors.surface, borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg, paddingBottom: spacing.xxl },
  handle: { width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border, alignSelf: 'center', marginTop: spacing.sm, marginBottom: spacing.md },
  menuItem: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  menuText: { color: colors.text, fontSize: 15 },
});