import React, { useEffect, useState } from 'react';
import { View, Text, Image, StyleSheet, Animated } from 'react-native';
import { useAccount } from '../account';
import { useUpdate } from '../update';
import { colors } from '../theme';

function colorFromName(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) hash = name.charCodeAt(i) + ((hash << 5) - hash);
  const hue = Math.abs(hash) % 360;
  return `hsl(${hue}, 55%, 45%)`;
}

export function Avatar({ size = 36, style }: { size?: number; style?: any }) {
  const { active } = useAccount();
  const { hasUpdate, dismissed } = useUpdate();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const [pulse] = useState(() => new Animated.Value(0.4));

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.4, duration: 900, useNativeDriver: true }),
      ]),
    );
    if (loading && active?.photoURL && !error) loop.start();
    return () => loop.stop();
  }, [loading, active?.photoURL, error, pulse]);

  const name = active?.name || active?.username || 'Guest';
  const initial = name.charAt(0).toUpperCase();
  const photo = active?.photoURL;

  const showPhoto = Boolean(photo) && !error;

  return (
    <View
      style={[
        styles.ring,
        { width: size, height: size, borderRadius: size / 2 },
        style,
      ]}
    >
      {hasUpdate && !dismissed ? <View style={styles.badge} /> : null}
      {showPhoto ? (
        <>
          {loading ? (
            <Animated.View
              style={[
                styles.skeleton,
                { width: size - 4, height: size - 4, borderRadius: (size - 4) / 2, opacity: pulse },
              ]}
            />
          ) : null}
          <Image
            source={{ uri: photo as string }}
            style={{ width: size - 4, height: size - 4, borderRadius: (size - 4) / 2 }}
            resizeMode="cover"
            onLoad={() => setLoading(false)}
            onError={() => {
              setError(true);
              setLoading(false);
            }}
          />
        </>
      ) : active ? (
        <View style={[styles.initial, { width: size - 4, height: size - 4, borderRadius: (size - 4) / 2, backgroundColor: colorFromName(name) }]}>
          <Text style={[styles.initialText, { fontSize: size * 0.42 }]}>{initial}</Text>
        </View>
      ) : (
        <View style={[styles.guest, { width: size - 4, height: size - 4, borderRadius: (size - 4) / 2 }]}>
          <Text style={[styles.initialText, { fontSize: size * 0.42 }]}>?</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  ring: {
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  skeleton: {
    position: 'absolute',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  initial: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialText: {
    color: '#fff',
    fontWeight: '700',
  },
  guest: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#e5484d',
    borderWidth: 1,
    borderColor: '#000',
    zIndex: 10,
  },
});
