import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  useWindowDimensions,
} from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';
import { formatTime } from '../format';

type MockTrack = {
  title: string;
  artist: string;
  duration: number;
};

export type DiscoverCategory = {
  id: string;
  title: string;
  color: string;
  artworkColor: string;
  initial: string;
  tracks: MockTrack[];
};

function makeTracks(titles: string[], artists: string[], durations: number[]): MockTrack[] {
  return titles.map((title, i) => ({
    title,
    artist: artists[i % artists.length],
    duration: durations[i % durations.length],
  }));
}

const FOR_YOU: DiscoverCategory[] = [
  {
    id: 'jazz',
    title: 'Jazz',
    color: '#E91E63',
    artworkColor: '#F472B6',
    initial: 'J',
    tracks: makeTracks(
      [
        'Midnight in Harlem',
        'Blue Note Groove',
        'Autumn Leaves',
        'Smooth Operator',
        'Night in Tunisia',
        'Take Five',
        'So What',
        'Round Midnight',
      ],
      ['Miles Davis', 'John Coltrane', 'Bill Evans', 'Herbie Hancock', 'Duke Ellington', 'Thelonious Monk'],
      [245, 312, 288, 221, 356, 299, 267, 330],
    ),
  },
  {
    id: 'bollywood',
    title: 'Bollywood & India',
    color: '#FF7A18',
    artworkColor: '#FDBA74',
    initial: 'B',
    tracks: makeTracks(
      [
        'Dil Se Re',
        'Tum Hi Ho',
        'Chaiyya Chaiyya',
        'Kal Ho Naa Ho',
        'Kabira',
        'Tujhe Kitna Chahne Lage',
        'Raabta',
        'Pehla Nasha',
      ],
      ['A.R. Rahman', 'Shreya Ghoshal', 'Atif Aslam', 'Sonu Nigam', 'Arijit Singh', 'KK'],
      [298, 256, 320, 275, 310, 240, 288, 265],
    ),
  },
  {
    id: 'indie',
    title: 'Indie & alternatif',
    color: '#2E7CF6',
    artworkColor: '#93C5FD',
    initial: 'I',
    tracks: makeTracks(
      [
        'Home',
        'Yellow',
        'Holocene',
        'Skinny Love',
        'First Day of My Life',
        'Such Great Heights',
        'Float On',
        'Someday',
      ],
      ['Bon Iver', 'Radiohead', 'Bon Iver', 'Arcade Fire', 'The Shins', 'Death Cab for Cutie', 'Modest Mouse', 'The Strokes'],
      [232, 289, 310, 245, 267, 298, 215, 240],
    ),
  },
  {
    id: 'hiphop-fr',
    title: 'Hip-hop Prancis',
    color: '#8B5CF6',
    artworkColor: '#C4B5FD',
    initial: 'H',
    tracks: makeTracks(
      [
        'Bande organisée',
        'Djadja',
        'Basique',
        'La flemme',
        'Mauvais ordre',
        'Ça va',
        'Tout oublier',
        'Jusquici tout va bien',
      ],
      ['Jul', 'Aya Nakamura', 'Orelsan', 'Niska', 'PNL', 'Angèle', 'Stromae', 'Gazo'],
      [220, 205, 248, 233, 260, 212, 275, 245],
    ),
  },
  {
    id: 'semangat',
    title: 'Semangat!',
    color: '#F59E0B',
    artworkColor: '#FCD34D',
    initial: 'S',
    tracks: makeTracks(
      [
        'Eye of the Tiger',
        'Stronger',
        'We Will Rock You',
        'Lose Yourself',
        'Titanium',
        'Roar',
        'Hall of Fame',
        'Believer',
      ],
      ['Survivor', 'Kanye West', 'Queen', 'Eminem', 'David Guetta', 'Katy Perry', 'The Script', 'Imagine Dragons'],
      [245, 312, 122, 326, 245, 223, 202, 204],
    ),
  },
  {
    id: 'pop',
    title: 'Pop',
    color: '#EC4899',
    artworkColor: '#F9A8D4',
    initial: 'P',
    tracks: makeTracks(
      [
        'Blinding Lights',
        'Levitating',
        'As It Was',
        'Anti-Hero',
        'Flowers',
        'Shape of You',
        'Bad Guy',
        'Watermelon Sugar',
      ],
      ['The Weeknd', 'Dua Lipa', 'Harry Styles', 'Taylor Swift', 'Miley Cyrus', 'Ed Sheeran', 'Billie Eilish', 'Harry Styles'],
      [200, 203, 167, 200, 200, 234, 194, 174],
    ),
  },
];

const MOOD_MOMEN: DiscoverCategory[] = [
  {
    id: 'travel',
    title: 'Bepergian',
    color: '#06B6D4',
    artworkColor: '#67E8F9',
    initial: 'B',
    tracks: makeTracks(
      [
        'On the Road Again',
        'Life is a Highway',
        'Fast Car',
        'Born to Run',
        'Route 66',
        'Free Fallin',
        'Take It Easy',
        'Go Your Own Way',
      ],
      ['Willie Nelson', 'Tom Cochrane', 'Tracy Chapman', 'Bruce Springsteen', 'Nat King Cole', 'Tom Petty', 'Eagles', 'Fleetwood Mac'],
      [235, 267, 295, 278, 198, 254, 212, 224],
    ),
  },
  {
    id: 'focus',
    title: 'Fokus',
    color: '#6366F1',
    artworkColor: '#A5B4FC',
    initial: 'F',
    tracks: makeTracks(
      [
        'Weightless',
        'Clair de Lune',
        'Gymnopedie No.1',
        'River Flows in You',
        'Nuvole Bianche',
        'Comptine d un autre été',
        'Moonlight Sonata',
        'Experience',
      ],
      ['Marconi Union', 'Debussy', 'Satie', 'Yiruma', 'Ludovico Einaudi', 'Yann Tiersen', 'Beethoven', 'Ludovico Einaudi'],
      [485, 302, 198, 258, 240, 132, 900, 330],
    ),
  },
  {
    id: 'gaming',
    title: 'Gaming',
    color: '#EF4444',
    artworkColor: '#FCA5A5',
    initial: 'G',
    tracks: makeTracks(
      [
        'Megalovania',
        'Sweden',
        'Wet Hands',
        'Mice on Venus',
        'Subwoofer Lullaby',
        'Haggstrom',
        'Danny',
        'Key',
      ],
      ['Toby Fox', 'C418', 'C418', 'C418', 'C418', 'C418', 'C418', 'C418'],
      [148, 216, 88, 162, 204, 198, 172, 140],
    ),
  },
  {
    id: 'happy',
    title: 'Merasa senang',
    color: '#FBBF24',
    artworkColor: '#FDE68A',
    initial: 'M',
    tracks: makeTracks(
      [
        'Happy',
        'Can t Stop the Feeling',
        'Good as Hell',
        'Uptown Funk',
        'Walking on Sunshine',
        'Best Day of My Life',
        'I Gotta Feeling',
        'Dance Monkey',
      ],
      ['Pharrell Williams', 'Justin Timberlake', 'Lizzo', 'Mark Ronson', 'Katrina & The Waves', 'American Authors', 'Black Eyed Peas', 'Tones and I'],
      [233, 236, 159, 270, 239, 200, 289, 209],
    ),
  },
  {
    id: 'relax',
    title: 'Santai',
    color: '#10B981',
    artworkColor: '#6EE7B7',
    initial: 'S',
    tracks: makeTracks(
      [
        'Sunset Lover',
        'Breathe',
        'Holocene',
        'Weightless',
        'Bloom',
        'Slow Dancing in a Burning Room',
        'Banana Pancakes',
        'Put Your Records On',
      ],
      ['Petit Biscuit', 'Telepopmusik', 'Bon Iver', 'Marconi Union', 'The Paper Kites', 'John Mayer', 'Jack Johnson', 'Corinne Bailey Rae'],
      [237, 260, 310, 485, 250, 239, 192, 215],
    ),
  },
  {
    id: 'sport',
    title: 'Olahraga',
    color: '#F97316',
    artworkColor: '#FDBA74',
    initial: 'O',
    tracks: makeTracks(
      [
        'Till I Collapse',
        'Stronger',
        'Power',
        'Centuries',
        'Remember the Name',
        'All I Do Is Win',
        'Harder Better Faster Stronger',
        'We Will Rock You',
      ],
      ['Eminem', 'Kanye West', 'Kanye West', 'Fall Out Boy', 'Fort Minor', 'DJ Khaled', 'Daft Punk', 'Queen'],
      [297, 312, 292, 229, 230, 228, 224, 122],
    ),
  },
];

function CategoryCard({
  category,
  onPress,
  width,
}: {
  category: DiscoverCategory;
  onPress: () => void;
  width: number;
}) {
  const scale = useSharedValue(1);
  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={[{ width }, animatedStyle]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          // eslint-disable-next-line react-hooks/immutability
          scale.value = withTiming(0.97, { duration: 150 });
        }}
        onPressOut={() => {
          // eslint-disable-next-line react-hooks/immutability
          scale.value = withTiming(1, { duration: 150 });
        }}
        style={[styles.card, { backgroundColor: category.color }]}
      >
        <Text style={styles.cardLabel} numberOfLines={2}>
          {category.title}
        </Text>
        <View
          style={[
            styles.artwork,
            { backgroundColor: category.artworkColor },
          ]}
        >
          <Text style={styles.artworkInitial}>{category.initial}</Text>
        </View>
      </Pressable>
    </Animated.View>
  );
}

export function DiscoverScreen() {
  const [selected, setSelected] = useState<DiscoverCategory | null>(null);
  const { width } = useWindowDimensions();

  const columns = width >= 1024 ? 4 : width >= 768 ? 3 : 2;
  const horizontalPadding = spacing.lg * 2;
  const gap = spacing.md;
  const cardWidth = (width - horizontalPadding - gap * (columns - 1)) / columns;

  if (selected) {
    return (
      <View style={styles.root}>
        <View style={styles.header}>
          <Pressable onPress={() => setSelected(null)} hitSlop={12} style={styles.backBtn}>
            <Ionicons name="chevron-back" size={26} color={colors.text} />
          </Pressable>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {selected.title}
          </Text>
          <View style={{ width: 26 }} />
        </View>
        <ScrollView contentContainerStyle={styles.listContent}>
          {selected.tracks.map((track, index) => (
            <View key={`${selected.id}-${index}`} style={styles.trackRow}>
              <View style={[styles.trackArt, { backgroundColor: selected.artworkColor }]}>
                <Text style={styles.trackArtInitial}>{selected.initial}</Text>
              </View>
              <View style={styles.trackMeta}>
                <Text style={styles.trackTitle} numberOfLines={1}>
                  {track.title}
                </Text>
                <Text style={styles.trackArtist} numberOfLines={1}>
                  {track.artist}
                </Text>
              </View>
              <Text style={styles.trackDuration}>{formatTime(track.duration)}</Text>
            </View>
          ))}
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={styles.title}>Jelajahi</Text>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Untuk Anda</Text>
          <View style={[styles.grid, { gap }]}>
            {FOR_YOU.map((category) => (
              <CategoryCard
                key={category.id}
                category={category}
                width={cardWidth}
                onPress={() => setSelected(category)}
              />
            ))}
          </View>
        </View>

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Mood & momen</Text>
          <View style={[styles.grid, { gap }]}>
            {MOOD_MOMEN.map((category) => (
              <CategoryCard
                key={category.id}
                category={category}
                width={cardWidth}
                onPress={() => setSelected(category)}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  content: { paddingHorizontal: spacing.lg, paddingBottom: 160 },
  title: {
    color: colors.text,
    fontSize: 32,
    fontWeight: '800',
    paddingTop: spacing.xxl + spacing.lg,
    marginBottom: spacing.xl,
  },
  section: { marginBottom: spacing.xl },
  sectionTitle: {
    color: colors.text,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: spacing.md,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  card: {
    height: 92,
    borderRadius: 12,
    overflow: 'hidden',
    padding: spacing.md,
    justifyContent: 'flex-start',
  },
  cardLabel: {
    color: colors.text,
    fontSize: 17,
    fontWeight: '700',
    maxWidth: '70%',
  },
  artwork: {
    position: 'absolute',
    right: -12,
    bottom: -12,
    width: 72,
    height: 72,
    borderRadius: 6,
    transform: [{ rotate: '18deg' }],
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.35,
    shadowRadius: 6,
    elevation: 6,
  },
  artworkInitial: {
    color: 'rgba(0,0,0,0.35)',
    fontSize: 28,
    fontWeight: '800',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
  },
  backBtn: { padding: 2 },
  headerTitle: { color: colors.text, fontSize: 20, fontWeight: '800', flex: 1 },
  listContent: { paddingHorizontal: spacing.lg, paddingBottom: 160 },
  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.sm,
  },
  trackArt: {
    width: 48,
    height: 48,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trackArtInitial: {
    color: 'rgba(0,0,0,0.35)',
    fontSize: 18,
    fontWeight: '800',
  },
  trackMeta: { flex: 1, gap: 2 },
  trackTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  trackArtist: { color: colors.textDim, fontSize: 12.5 },
  trackDuration: { color: colors.textFaint, fontSize: 12, fontVariant: ['tabular-nums'] },
});
