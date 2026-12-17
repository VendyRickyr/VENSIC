'use no memo';
import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Modal, Pressable, Animated } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, spacing } from '../theme';
import { Glass } from './Glass';
import { useSettings } from '../settings';
import { useAccountConnections } from '../accountConnections';
import { useAccount } from '../account';
import { Avatar } from './Avatar';

type Props = {
  visible: boolean;
  onClose: () => void;
  onOpenSettings: () => void;
  onOpenAccount: () => void;
  onAddAccount: () => void;
};

export function AccountPopup({ visible, onClose, onOpenSettings, onOpenAccount, onAddAccount }: Props) {
  'use no memo';
  const insets = useSafeAreaInsets();
  const { settings } = useSettings();
  const { connections } = useAccountConnections();
  const { active, accounts, setAccount, logout } = useAccount();
  const [show, setShow] = useState(visible);
  const [addOpen, setAddOpen] = useState(false);
  const [opacity] = useState(() => new Animated.Value(0));
  const [scale] = useState(() => new Animated.Value(0.95));
  const [translateY] = useState(() => new Animated.Value(8));

  useEffect(() => {
    if (visible) {
      const t = setTimeout(() => setShow(true), 0);
      Animated.parallel([
        Animated.timing(opacity, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 1, duration: 220, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 0, duration: 220, useNativeDriver: true }),
      ]).start();
      return () => clearTimeout(t);
    }
    if (show) {
      Animated.parallel([
        Animated.timing(opacity, { toValue: 0, duration: 180, useNativeDriver: true }),
        Animated.timing(scale, { toValue: 0.95, duration: 180, useNativeDriver: true }),
        Animated.timing(translateY, { toValue: 8, duration: 180, useNativeDriver: true }),
      ]).start(() => setShow(false));
    }
    return undefined;
  }, [visible, show, opacity, scale, translateY]);


  if (!show) return null;

  const username = active?.username || settings.userName || 'user';
  const displayName = active?.name || username;
  const spotify = connections.spotify;

  return (
    <>
    <Modal transparent visible={show} animationType="none" onRequestClose={onClose}>
      <Pressable style={styles.overlay} onPress={onClose}>
        <Animated.View
          style={[
            styles.popup,
            { top: insets.top + 56, right: 16, opacity, transform: [{ scale }, { translateY }] },
          ]}
        >
          <Pressable onPress={(e) => e.stopPropagation()}>
            <Glass radius={28} style={styles.glass}>
              <View style={styles.content}>
                <Text style={styles.title}>Ganti akun</Text>
                <Text style={styles.subtitle}>@{username}</Text>

                {accounts.map((acc) => (
                  <Pressable key={acc.id} style={styles.row} onPress={() => setAccount(acc.id)}>
                    <Avatar size={44} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.rowTitle}>{acc.name}</Text>
                      <Text style={styles.rowSub}>@{acc.username}</Text>
                    </View>
                    {active?.id === acc.id ? <Ionicons name="checkmark" size={20} color={colors.text} /> : null}
                  </Pressable>
                ))}
                <Pressable style={styles.menuRow} onPress={logout}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="log-out-outline" size={16} color={colors.text} />
                  </View>
                  <Text style={styles.menuTitle}>Keluar</Text>
                </Pressable>

                <Pressable style={styles.menuRow} onPress={onOpenAccount}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="musical-notes" size={16} color={colors.text} />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.menuTitle}>Spotify</Text>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                      {spotify?.connected ? <View style={styles.greenDot} /> : null}
                      <Text style={styles.menuSub}>{spotify?.connected ? `@${spotify.username}` : 'Tidak terhubung'}</Text>
                    </View>
                  </View>
                </Pressable>

                <Pressable style={styles.menuRow} onPress={() => setAddOpen(true)}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="add" size={18} color={colors.text} />
                  </View>
                  <Text style={styles.menuTitle}>Tambah akun</Text>
                </Pressable>

                <Pressable style={styles.menuRow} onPress={onOpenAccount}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="person-outline" size={16} color={colors.text} />
                    <Ionicons name="settings-outline" size={10} color={colors.text} style={{ position: 'absolute', bottom: -2, right: -2 }} />
                  </View>
                  <Text style={styles.menuTitle}>Kelola akun</Text>
                </Pressable>

                <Pressable style={styles.menuRow} onPress={onOpenSettings}>
                  <View style={styles.iconCircle}>
                    <Ionicons name="settings-outline" size={16} color={colors.text} />
                  </View>
                  <Text style={styles.menuTitle}>Pengaturan</Text>
                </Pressable>
              </View>
            </Glass>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
    <Modal transparent visible={addOpen} animationType="fade" onRequestClose={() => setAddOpen(false)}>
      <Pressable style={styles.overlay} onPress={() => setAddOpen(false)}>
        <Pressable style={styles.addSheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Tambah akun</Text>
          <Pressable style={styles.addOption} onPress={() => setAddOpen(false)}>
            <Ionicons name="logo-google" size={20} color={colors.text} />
            <Text style={styles.menuTitle}>Google / YouTube Music</Text>
          </Pressable>
          <Pressable style={styles.addOption} onPress={() => setAddOpen(false)}>
            <Ionicons name="musical-notes" size={20} color={colors.text} />
            <Text style={styles.menuTitle}>Spotify</Text>
          </Pressable>
        </Pressable>
      </Pressable>
    </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.25)' },
  popup: { position: 'absolute', width: '88%', maxWidth: 360 },
  glass: { padding: 20 },
  content: { gap: spacing.sm },
  title: { color: colors.text, fontSize: 22, fontWeight: '700' },
  subtitle: { color: colors.textDim, fontSize: 15, marginBottom: spacing.sm },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, padding: spacing.sm, borderRadius: 16 },
  avatarCircle: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.15)', alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  rowTitle: { color: colors.text, fontSize: 17, fontWeight: '700' },
  rowSub: { color: colors.textDim, fontSize: 13 },
  menuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 56, padding: spacing.sm, borderRadius: 16 },
  iconCircle: { width: 28, height: 28, borderRadius: 14, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  menuTitle: { color: colors.text, fontSize: 15, fontWeight: '600' },
  menuSub: { color: colors.textDim, fontSize: 13 },
  greenDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#22C55E' },
  addSheet: { margin: 24, marginTop: 'auto', marginBottom: 40, backgroundColor: colors.surface, borderRadius: radius.lg, padding: spacing.lg, gap: spacing.sm },
  addOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, padding: spacing.sm, borderRadius: 16 },
});