import React, { useState } from 'react';
import { View, Text, StyleSheet, Pressable, ActivityIndicator } from 'react-native';
import { useUpdate } from '../update';
import { useTranslation } from 'react-i18next';
import { colors, radius, spacing } from '../theme';
import { Glass } from './Glass';
import { Ionicons } from '@expo/vector-icons';

export function UpdatePopup() {
  const { update, dismissed, applyUpdate, dismiss, hasUpdate } = useUpdate();
  const { t } = useTranslation();
  const [applying, setApplying] = useState(false);

  if (!hasUpdate || !update) return null;
  if (dismissed && !update.wajibUpdate) return null;

  const onApply = async () => {
    setApplying(true);
    await applyUpdate();
  };

  return (
    <View style={styles.overlay} pointerEvents="box-none">
      <View style={styles.sheetWrap}>
        <Glass style={styles.sheet} radius={28}>
          <View style={styles.iconRow}>
            <Ionicons name="download-outline" size={28} color={colors.text} />
          </View>
          <Text style={styles.title}>{t('update.title')}</Text>
          <Text style={styles.version}>{t('update.version', { version: update.version })}</Text>
          <View style={styles.changelog}>
            {update.changelog.map((c, i) => (
              <Text key={i} style={styles.changeItem}>
                • {c}
              </Text>
            ))}
          </View>
          <Pressable style={styles.primaryBtn} onPress={onApply} disabled={applying}>
            {applying ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.primaryText}>{t('update.update_now')}</Text>
            )}
          </Pressable>
          {!update.wajibUpdate ? (
            <Pressable style={styles.secondaryBtn} onPress={dismiss} disabled={applying}>
              <Text style={styles.secondaryText}>{t('update.later')}</Text>
            </Pressable>
          ) : null}
        </Glass>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    justifyContent: 'flex-end',
    alignItems: 'center',
    backgroundColor: 'rgba(0,0,0,0.35)',
  },
  sheetWrap: {
    width: '92%',
    maxWidth: 420,
    marginBottom: 100,
  },
  sheet: {
    padding: spacing.lg,
    gap: spacing.sm,
  },
  iconRow: {
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  title: {
    color: colors.text,
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
  },
  version: {
    color: colors.textDim,
    fontSize: 13,
    textAlign: 'center',
  },
  changelog: {
    gap: 4,
    marginVertical: spacing.sm,
  },
  changeItem: {
    color: colors.textDim,
    fontSize: 13,
  },
  primaryBtn: {
    backgroundColor: colors.accent,
    borderRadius: radius.full,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  primaryText: {
    color: '#fff',
    fontWeight: '700',
  },
  secondaryBtn: {
    paddingVertical: 10,
    alignItems: 'center',
  },
  secondaryText: {
    color: colors.textDim,
    fontWeight: '600',
  },
});
