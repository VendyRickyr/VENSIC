import React from 'react';
import { View, StyleSheet, Platform, type ViewStyle, type StyleProp } from 'react-native';
import { BlurView } from 'expo-blur';
import { colors } from '../theme';

/**
 * Frosted-glass surface.
 * On Android, blurMethod="dimezisBlurView" gives a real blur (API 31+);
 * older devices gracefully fall back to the translucent tint layer.
 */
export function Glass({
  children,
  style,
  intensity = 40,
  radius = 16,
  bordered = true,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  intensity?: number;
  radius?: number;
  bordered?: boolean;
}) {
  return (
    <View
      style={[
        styles.base,
        { borderRadius: radius },
        bordered && styles.border,
        style,
      ]}
    >
      <BlurView
        intensity={intensity}
        tint="dark"
        blurMethod={Platform.OS === 'android' ? 'dimezisBlurView' : undefined}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
      />
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFill,
          { borderRadius: radius, backgroundColor: 'rgba(255,255,255,0.045)' },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden', backgroundColor: 'rgba(18,18,22,0.55)' },
  border: { borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.14)' },
});

export const glassColors = {
  sheen: 'rgba(255,255,255,0.10)',
  edge: colors.border,
};
