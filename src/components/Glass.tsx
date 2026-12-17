import React from 'react';
import { View, StyleSheet, type ViewStyle, type StyleProp, Platform } from 'react-native';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';

export type GlassVariant = 'regular' | 'clear';

export function Glass({
  children,
  style,
  radius = 16,
  bordered = true,
  variant = 'regular',
  active = false,
}: {
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  bordered?: boolean;
  variant?: GlassVariant;
  active?: boolean;
}) {
  const clear = variant === 'clear';
  const reducedTransparency =
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    !!window.matchMedia &&
    window.matchMedia('(prefers-reduced-transparency: reduce)').matches;

  const blurIntensity = reducedTransparency ? 0 : clear ? 70 : 100;
  const tintOpacity = reducedTransparency ? 0.88 : clear ? 0.08 : active ? 0.22 : 0.16;
  const baseTint = reducedTransparency ? 0.88 : clear ? 0.12 : 0.28;

  const shadowStyle = Platform.select({
    web: {
      boxShadow:
        'inset 0 1px 0 rgba(255,255,255,0.45), inset 0 -1px 0 rgba(255,255,255,0.08), 0 12px 36px rgba(0,0,0,0.40)',
    },
    default: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 12 },
      shadowOpacity: 0.4,
      shadowRadius: 36,
      elevation: 12,
    },
  });

  return (
    <View
      style={[
        styles.base,
        shadowStyle as any,
        { borderRadius: radius },
        bordered && styles.border,
        style,
      ]}
    >
      {blurIntensity > 0 ? (
        <BlurView
          intensity={blurIntensity}
          tint="dark"
          blurMethod="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        />
      ) : null}
      {clear ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: 'rgba(0,0,0,0.35)' }]}
        />
      ) : null}
      <LinearGradient
        colors={[`rgba(255,255,255,${tintOpacity})`, `rgba(255,255,255,${clear ? 0.03 : 0.05})`]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        pointerEvents="none"
      />
      <View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { borderRadius: radius, backgroundColor: `rgba(20,20,22,${baseTint})` }]}
      />
      <LinearGradient
        colors={['rgba(255,255,255,0.10)', 'rgba(255,255,255,0)']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 0.45 }}
        style={[StyleSheet.absoluteFill, { borderRadius: radius }]}
        pointerEvents="none"
      />
      {bordered ? (
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            {
              borderRadius: radius,
              borderWidth: 1,
              borderColor: 'rgba(255,255,255,0.22)',
            },
          ]}
        />
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  base: { overflow: 'hidden', backgroundColor: 'transparent' },
  border: {},
});

export const glassColors = {
  sheen: 'rgba(255,255,255,0.10)',
  edge: 'rgba(255,255,255,0.22)',
};