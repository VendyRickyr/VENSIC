import React from 'react';
import { View, Text, StyleSheet, Pressable, Linking, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, spacing } from '../theme';

export const DEVELOPER = {
  name: 'Vendy Rickyr',
  instagram: 'vendy.rickyr',
  instagramUrl: 'https://instagram.com/vendy.rickyr',
  app: 'VENSIC',
  year: new Date().getFullYear(),
};

async function openInstagram() {
  try {
    const supported = await Linking.canOpenURL(DEVELOPER.instagramUrl);
    if (!supported) {
      Alert.alert('Instagram', `Open instagram.com/${DEVELOPER.instagram} in a browser.`);
      return;
    }
    await Linking.openURL(DEVELOPER.instagramUrl);
  } catch {
    Alert.alert('Instagram', `instagram.com/${DEVELOPER.instagram}`);
  }
}

/** Compact credit line, used at the bottom of scrollable screens. */
export function DeveloperCredit({ style }: { style?: object }) {
  return (
    <View style={[styles.wrap, style]}>
      <Text style={styles.copy}>
        © {DEVELOPER.year} {DEVELOPER.app}
      </Text>
      <Text style={styles.dev}>
        Developed by <Text style={styles.name}>{DEVELOPER.name}</Text>
      </Text>
      <Pressable onPress={openInstagram} style={styles.igRow} hitSlop={8}>
        <Ionicons name="logo-instagram" size={13} color={colors.accent} />
        <Text style={styles.ig}>@{DEVELOPER.instagram}</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { alignItems: 'center', gap: 3, paddingVertical: spacing.xl },
  copy: { color: colors.textFaint, fontSize: 10.5, letterSpacing: 0.3 },
  dev: { color: colors.textDim, fontSize: 10.5 },
  name: { color: colors.text, fontWeight: '700' },
  igRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 1 },
  ig: { color: colors.accent, fontSize: 10.5, fontWeight: '700' },
});
