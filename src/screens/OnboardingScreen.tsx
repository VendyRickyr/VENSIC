'use no memo';
import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  Pressable,
  KeyboardAvoidingView,
  Platform,
  Animated,
  Easing,
  ScrollView,
  AccessibilityInfo,
} from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import { useSettings, type Language } from '../settings';
import { useAccount } from '../account';
import { useTranslation } from 'react-i18next';
import { AVAILABLE_LANGUAGES } from '../i18n';
import { Glass } from '../components/Glass';
import { colors, radius, spacing } from '../theme';

const GENRES = ['Pop', 'Electronic', 'Hip-Hop', 'Rock', 'Jazz', 'Classical', 'Ambient', 'R&B'];

export function OnboardingScreen({ onFinish }: { onFinish: () => void }) {
  const { settings, setSetting } = useSettings();
  const { active, setAccount } = useAccount();
  const { t, i18n } = useTranslation();

  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState(1);
  const [name, setName] = useState(settings.userName || '');
  const [language, setLanguage] = useState<Language>(settings.language || 'auto');
  const [genres, setGenres] = useState<string[]>([]);
  const [reduced, setReduced] = useState(false);

  const [anim] = useState(() => new Animated.Value(1));
  const [glow] = useState(() => new Animated.Value(0));

  const [itemAnims] = useState(() => [0, 1, 2, 3, 4, 5].map(() => new Animated.Value(0)));
  const [chipScales, setChipScales] = useState<Record<string, Animated.Value>>(() => {
    const m: Record<string, Animated.Value> = {};
    GENRES.forEach((g) => (m[g] = new Animated.Value(1)));
    return m;
  });

  useEffect(() => {
    AccessibilityInfo.isReduceMotionEnabled().then(setReduced).catch(() => {});
  }, []);

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 6000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
        Animated.timing(glow, { toValue: 0, duration: 6000, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [glow]);

  const runStagger = () => {
    itemAnims.forEach((a) => a.setValue(0));
    const animations = itemAnims.map((a, i) =>
      Animated.timing(a, {
        toValue: 1,
        duration: reduced ? 180 : 420,
        delay: reduced ? 0 : i * 70,
        easing: Easing.bezier(0.22, 1, 0.36, 1),
        useNativeDriver: true,
      }),
    );
    Animated.stagger(reduced ? 0 : 70, animations).start();
  };

  useEffect(() => {
    runStagger();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [step]);

  const go = (next: number) => {
    setDirection(next > step ? 1 : -1);
    anim.setValue(0);
    setStep(next);
    Animated.timing(anim, {
      toValue: 1,
      duration: reduced ? 180 : 400,
      easing: Easing.bezier(0.22, 1, 0.36, 1),
      useNativeDriver: true,
    }).start();
  };

  const finish = (chosenName?: string) => {
    if (chosenName) setSetting('userName', chosenName.trim());
    setSetting('language', language);
    setSetting('onboardingComplete', true);
    onFinish();
  };

  const handleLanguage = (code: Language) => {
    setLanguage(code);
    setSetting('language', code);
    const resolved = code === 'auto' ? settings.language : code;
    void i18n.changeLanguage(resolved === 'auto' ? 'en' : resolved);
  };

  const toggleGenre = (g: string) => {
    const s = chipScales[g];
    Animated.sequence([
      Animated.timing(s, { toValue: 1.05, duration: 120, useNativeDriver: true }),
      Animated.timing(s, { toValue: 1, duration: 120, useNativeDriver: true }),
    ]).start();
    setGenres((prev) => (prev.includes(g) ? prev.filter((x) => x !== g) : [...prev, g]));
  };

  const enterStyle = {
    opacity: anim,
    transform: [
      {
        translateX: anim.interpolate({
          inputRange: [0, 1],
          outputRange: [direction * 60, 0],
        }),
      },
    ],
  };

  const itemStyle = (i: number) => ({
    opacity: itemAnims[i],
    transform: [
      {
        translateY: itemAnims[i].interpolate({
          inputRange: [0, 1],
          outputRange: [16, 0],
        }),
      },
    ],
  });

  const glowStyle = {
    opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.15, 0.35] }),
    transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.15] }) }],
  };

  const canNext = name.trim().length > 0;

  return (
    <KeyboardAvoidingView style={styles.root} behavior={Platform.OS === 'ios' ? 'padding' : 'height'}>
      <LinearGradient colors={['#1a0a1f', '#3d1a4d', '#0a0a0f']} style={StyleSheet.absoluteFill} />
      <Animated.View style={[styles.glow, glowStyle]} />

      {/* Progress dots */}
      <View style={styles.progressRow}>
        {step > 0 ? (
          <Pressable onPress={() => go(step - 1)} style={styles.backBtn} accessibilityLabel="Kembali">
            <Glass style={styles.backGlass} radius={20}>
              <View style={styles.circleBtnInner}>
                <Ionicons name="chevron-back" size={20} color="#fff" />
              </View>
            </Glass>
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
        <View style={styles.dots}>
          {[0, 1, 2, 3, 4].map((i) => (
            <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
          ))}
        </View>
        <View style={{ width: 44 }} />
      </View>

      <Animated.View style={[styles.page, enterStyle]}>
        {step === 0 && (
          <View style={styles.content}>
            <Animated.Text style={[styles.logo, itemStyle(0)]}>V</Animated.Text>
            <Animated.Text style={[styles.title, itemStyle(1)]}>{t('onboarding.welcome')}</Animated.Text>
            <Animated.Text style={[styles.subtitle, itemStyle(2)]}>{t('onboarding.tagline')}</Animated.Text>
            <View style={{ flex: 1 }} />
            <Animated.Text style={[styles.prompt, itemStyle(3)]}>{t('onboarding.name_prompt')}</Animated.Text>
            <Animated.View style={itemStyle(4)}>
              <TextInput
                value={name}
                onChangeText={(v) => setName(v.slice(0, 40))}
                placeholder={t('onboarding.name_placeholder')}
                placeholderTextColor="rgba(255,255,255,0.38)"
                style={styles.input}
                autoFocus
                onSubmitEditing={() => {
                  if (canNext) go(1);
                }}
                returnKeyType="next"
              />
            </Animated.View>
            <Animated.View style={itemStyle(5)}>
              <Pressable
                style={[styles.btn, !canNext && styles.btnDisabled]}
                disabled={!canNext}
                onPress={() => {
                  setSetting('userName', name.trim());
                  go(1);
                }}
              >
                <Text style={styles.btnText}>{t('onboarding.next')}</Text>
              </Pressable>
              <Pressable style={styles.skipLink} onPress={() => finish('Guest')}>
                <Text style={styles.skipLinkText}>{t('onboarding.skip')}</Text>
              </Pressable>
            </Animated.View>
          </View>
        )}

        {step === 1 && (
          <View style={styles.content}>
            <Animated.Text style={[styles.title, itemStyle(0)]}>{t('onboarding.language_title')}</Animated.Text>
            <Animated.View style={[{ marginTop: 24, gap: 8 }, itemStyle(1)]}>
              <ScrollView style={{ maxHeight: 420 }} showsVerticalScrollIndicator={false}>
                {AVAILABLE_LANGUAGES.map((l) => (
                  <Pressable
                    key={l.code}
                    style={[styles.langRow, language === l.code && styles.langRowActive]}
                    onPress={() => handleLanguage(l.code as Language)}
                  >
                    <Text style={styles.langText}>{l.native}</Text>
                    {language === l.code ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
                  </Pressable>
                ))}
                <Pressable
                  style={[styles.langRow, language === 'auto' && styles.langRowActive]}
                  onPress={() => handleLanguage('auto')}
                >
                  <Text style={styles.langText}>{t('language_auto')}</Text>
                  {language === 'auto' ? <Ionicons name="checkmark" size={18} color="#fff" /> : null}
                </Pressable>
              </ScrollView>
            </Animated.View>
            <View style={{ flex: 1 }} />
            <Pressable style={styles.btn} onPress={() => go(2)}>
              <Text style={styles.btnText}>{t('onboarding.next')}</Text>
            </Pressable>
          </View>
        )}

        {step === 2 && (
          <View style={styles.content}>
            <Animated.Text style={[styles.title, itemStyle(0)]}>{t('onboarding.account_title')}</Animated.Text>
            <Animated.Text style={[styles.subtitle, itemStyle(1)]}>{t('onboarding.account_desc')}</Animated.Text>
            <View style={{ flex: 1 }} />
            <Animated.View style={itemStyle(2)}>
              <Pressable
                style={styles.googleBtn}
                onPress={() => {
                  setAccount('google-1');
                  go(3);
                }}
              >
                <Ionicons name="logo-google" size={20} color="#000" />
                <Text style={styles.googleText}>{t('onboarding.google')}</Text>
              </Pressable>
              <Pressable style={styles.skipBtn} onPress={() => go(3)}>
                <Text style={styles.skipText}>{t('onboarding.continue_guest')}</Text>
              </Pressable>
            </Animated.View>
          </View>
        )}

        {step === 3 && (
          <View style={styles.content}>
            <Animated.Text style={[styles.title, itemStyle(0)]}>{t('onboarding.genres_title')}</Animated.Text>
            <Animated.Text style={[styles.subtitle, itemStyle(1)]}>{t('onboarding.genres_desc')}</Animated.Text>
            <Animated.View style={[styles.genreGrid, itemStyle(2)]}>
              {GENRES.map((g) => {
                const sel = genres.includes(g);
                return (
                  <Animated.View key={g} style={{ transform: [{ scale: chipScales[g] }] }}>
                    <Pressable
                      style={[styles.chip, sel && styles.chipActive]}
                      onPress={() => toggleGenre(g)}
                    >
                      <Text style={[styles.chipText, sel && styles.chipTextActive]}>{g}</Text>
                    </Pressable>
                  </Animated.View>
                );
              })}
            </Animated.View>
            <View style={{ flex: 1 }} />
            <Pressable style={styles.btn} onPress={() => go(4)}>
              <Text style={styles.btnText}>{t('onboarding.next')}</Text>
            </Pressable>
            <Pressable style={styles.skipLink} onPress={() => go(4)}>
              <Text style={styles.skipLinkText}>{t('onboarding.skip')}</Text>
            </Pressable>
          </View>
        )}

        {step === 4 && (
          <View style={styles.content}>
            <Animated.Text style={[styles.title, itemStyle(0)]}>
              {t('onboarding.done_title', { name: name.trim() || 'Guest' })}
            </Animated.Text>
            <View style={{ flex: 1 }} />
            <Pressable style={styles.btn} onPress={() => finish(name.trim() || 'Guest')}>
              <Text style={styles.btnText}>{t('onboarding.start')}</Text>
            </Pressable>
          </View>
        )}
      </Animated.View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#0a0a0f' },
  glow: {
    position: 'absolute',
    top: -120,
    left: -80,
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: '#7c3aed',
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: 60,
  },
  backBtn: { width: 44, height: 44 },
  backGlass: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  circleBtnInner: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dots: { flexDirection: 'row', gap: 6, alignItems: 'center' },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.25)' },
  dotActive: { width: 24, backgroundColor: colors.accent },
  page: { flex: 1, padding: 28 },
  content: { flex: 1, justifyContent: 'flex-start' },
  logo: { fontSize: 40, fontWeight: '800', color: '#fff', marginTop: 40, letterSpacing: -1 },
  title: { fontSize: 34, fontWeight: '700', color: '#fff', marginTop: 24, letterSpacing: -0.5 },
  subtitle: { fontSize: 16, color: 'rgba(255,255,255,0.72)', marginTop: 12, lineHeight: 22 },
  prompt: { fontSize: 16, color: 'rgba(255,255,255,0.78)', marginBottom: 12, marginLeft: 4 },
  input: {
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    paddingHorizontal: 22,
    color: '#fff',
    fontSize: 22,
    fontWeight: '600',
  },
  btn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 24,
  },
  btnDisabled: { backgroundColor: 'rgba(255,255,255,0.18)' },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  skipLink: { alignItems: 'center', marginTop: 12, padding: 8 },
  skipLinkText: { color: 'rgba(255,255,255,0.5)', fontSize: 14 },
  googleBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: '#fff',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  googleText: { color: '#000', fontSize: 16, fontWeight: '700' },
  skipBtn: {
    height: 54,
    borderRadius: 27,
    backgroundColor: 'rgba(255,255,255,0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 12,
  },
  skipText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  langRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.08)',
    marginBottom: 6,
  },
  langRowActive: { backgroundColor: colors.accent },
  langText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  genreGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 20 },
  chip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  chipActive: { backgroundColor: colors.accent },
  chipText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  chipTextActive: { color: '#fff' },
});
