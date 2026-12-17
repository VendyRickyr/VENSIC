import React, { useEffect, useMemo } from 'react';
import { View, Pressable, StyleSheet, Animated, Platform } from 'react-native';
import { colors } from '../theme';

const TRACK_W = 51;
const TRACK_H = 31;
const KNOB = 27;
const INSET = 2;

export function Toggle({
  value,
  onChange,
  disabled = false,
  accessibilityLabel,
}: {
  value: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  accessibilityLabel?: string;
}) {
  const anim = useMemo(() => new Animated.Value(value ? 1 : 0), []);

  useEffect(() => {
    Animated.timing(anim, {
      toValue: value ? 1 : 0,
      duration: 200,
      useNativeDriver: false,
    }).start();
  }, [value, anim]);

  const knobLeft = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [INSET, TRACK_W - KNOB - INSET],
  });

  return (
    <Pressable
      onPress={() => {
        if (!disabled) onChange(!value);
      }}
      disabled={disabled}
      accessibilityRole="switch"
      accessibilityState={{ checked: value, disabled }}
      accessibilityLabel={accessibilityLabel}
      hitSlop={8}
      style={styles.touch}
    >
      <View
        style={[
          styles.track,
          {
            backgroundColor: disabled
              ? '#2a2a2c'
              : value
                ? colors.accent
                : '#3a3a3c',
          },
        ]}
      >
        <Animated.View
          style={[
            styles.knob,
            {
              left: knobLeft,
              opacity: disabled ? 0.6 : 1,
            },
          ]}
        />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  touch: {
    minWidth: 44,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
  },
  track: {
    width: TRACK_W,
    height: TRACK_H,
    borderRadius: TRACK_H / 2,
    justifyContent: 'center',
  },
  knob: {
    position: 'absolute',
    top: INSET,
    width: KNOB,
    height: KNOB,
    borderRadius: KNOB / 2,
    backgroundColor: '#ffffff',
    ...Platform.select({
      web: { boxShadow: '0 2px 4px rgba(0,0,0,0.25)' },
      default: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 4,
        elevation: 3,
      },
    }),
  },
});
