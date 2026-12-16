import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Linking,
  Switch,
  Modal,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useLibrary, usePlayer, type SleepTimerOption } from '../state';
import {
  QUALITY_LABELS,
  useSettings,
  type AddonSource,
  type AudioQuality,
  type Language,
} from '../settings';
import { createT } from '../i18n';
import { colors, radius, spacing } from '../theme';
import { Glass } from '../components/Glass';
import { DEVELOPER } from '../components/DeveloperCredit';
import { clearAllCaches } from '../cache';
import { formatBytes } from '../offline';

const APP_VERSION = '1.0.0';

type PickerKey = 'language' | 'quality' | 'speed' | 'sleep' | 'crossfade';

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2].map((v) => ({
  key: String(v),
  label: `${v}x`,
}));

const CROSSFADE_OPTIONS: { key: string; label: string; detail?: string }[] = [
  { key: '0', label: 'Nonaktif', detail: 'Tanpa fade' },
  { key: '2', label: '2 detik' },
  { key: '4', label: '4 detik' },
  { key: '6', label: '6 detik' },
  { key: '8', label: '8 detik' },
  { key: '10', label: '10 detik' },
  { key: '12', label: '12 detik' },
];

const SLEEP_OPTIONS: { key: SleepTimerOption; label: string; detail?: string }[] = [
  { key: 'off', label: 'Nonaktif' },
  { key: '5', label: '5 menit' },
  { key: '10', label: '10 menit' },
  { key: '15', label: '15 menit' },
  { key: '30', label: '30 menit' },
  { key: '60', label: '60 menit' },
  { key: 'end', label: 'Akhir lagu', detail: 'Berhenti setelah lagu yang sedang diputar selesai' },
];

const QUALITY_OPTIONS: { key: AudioQuality; label: string; detail: string }[] = [
  { key: 'low', label: 'Low', detail: '~48 kbps AAC · 22 MB/jam' },
  { key: 'medium', label: 'Medium', detail: '~128 kbps AAC · 58 MB/jam' },
  { key: 'high', label: 'High', detail: 'Kualitas terbaik yang tersedia · ~128 kbps AAC' },
  { key: 'lossless', label: 'Lossless', detail: 'FLAC/ALAC butuh sumber lossless · pakai kualitas terbaik dulu' },
];

type ScreenKey =
  | 'account'
  | 'listenTogether'
  | 'appearance'
  | 'home'
  | 'playback'
  | 'storage'
  | 'general'
  | 'data'
  | 'advanced';

export function SettingsScreen({ onBack }: { onBack: () => void }) {
  const { library } = useLibrary();
  const { settings, setSetting } = useSettings();
  const { sleepTimer, setSleepTimer } = usePlayer();
  const t = createT(settings.language);

  const [query, setQuery] = useState('');
  const [screen, setScreen] = useState<ScreenKey | null>(null);
  const [picker, setPicker] = useState<PickerKey | null>(null);
  const [offlineCount, setOfflineCount] = useState(0);
  const [offlineBytes, setOfflineBytes] = useState(0);
  const [addonOpen, setAddonOpen] = useState(false);
  const [addonUrl, setAddonUrl] = useState('');
  const [addonBusy, setAddonBusy] = useState(false);

  React.useEffect(() => {
    let alive = true;
    const load = async () => {
      const { listOffline, totalBytes } = await import('../offline');
      const idx = await listOffline();
      if (!alive) return;
      setOfflineCount(Object.keys(idx).length);
      setOfflineBytes(totalBytes(idx));
    };
    void load();
    return () => {
      alive = false;
    };
  }, [picker]);

  const confirmClearOffline = () => {
    Alert.alert('Hapus unduhan', 'Semua lagu offline akan dihapus dari perangkat.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          const { clearOffline } = await import('../offline');
          await clearOffline();
          setOfflineCount(0);
          setOfflineBytes(0);
        },
      },
    ]);
  };

  const openLink = async (url: string) => {
    try {
      if (await Linking.canOpenURL(url)) await Linking.openURL(url);
      else Alert.alert('Link', url);
    } catch {
      Alert.alert('Link', url);
    }
  };

  const confirmClearCache = () => {
    Alert.alert(t('clearCache'), 'Hapus cache gambar & metadata? Koleksi tetap tersimpan.', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: async () => {
          const removed = await clearAllCaches();
          Alert.alert(t('clearCache'), `${removed} item dibersihkan.`);
        },
      },
    ]);
  };

  const likedCount = Object.keys(library.liked).length;
  const playlistCount = library.playlists.length;

  const toggleJioSaavn = () => {
    if (settings.jiosaavnEnabled) {
      Alert.alert('Nonaktifkan JioSaavn?', 'Hasil JioSaavn tidak akan muncul di pencarian.', [
        { text: 'Batal', style: 'cancel' },
        { text: 'Nonaktifkan', onPress: () => setSetting('jiosaavnEnabled', false) },
      ]);
      return;
    }
    Alert.alert(
      'Aktifkan JioSaavn?',
      'JioSaavn memakai API tidak resmi. Bisa mencocokkan versi lagu yang salah dan bisa berhenti bila API berubah.',
      [
        { text: 'Batal', style: 'cancel' },
        { text: 'Aktifkan', onPress: () => setSetting('jiosaavnEnabled', true) },
      ],
    );
  };

  const submitAddon = async () => {
    setAddonBusy(true);
    try {
      const { fetchAddonManifest } = await import('../api/addons');
      const source = await fetchAddonManifest(addonUrl);
      if (settings.addons.some((a) => a.url === source.url)) {
        Alert.alert('Addon sudah ada', source.url);
        return;
      }
      setSetting('addons', [...settings.addons, source]);
      setAddonOpen(false);
      setAddonUrl('');
    } catch (e) {
      Alert.alert('Gagal menambah addon', e instanceof Error ? e.message : 'URL tidak bisa dipakai');
    } finally {
      setAddonBusy(false);
    }
  };

  const removeAddon = (source: AddonSource) => {
    Alert.alert('Hapus addon?', source.name, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Hapus',
        style: 'destructive',
        onPress: () => setSetting('addons', settings.addons.filter((a) => a.url !== source.url)),
      },
    ]);
  };

  const userName = settings.userName || 'username';

  const menuGroups: { title: string | null; items: { key: ScreenKey; icon: keyof typeof Ionicons.glyphMap; label: string; subtitle: string }[] }[] = [
    {
      title: null,
      items: [
        { key: 'account', icon: 'person-circle-outline', label: 'Akun & integrasi', subtitle: `@${userName}` },
        { key: 'listenTogether', icon: 'people-outline', label: 'Dengar bersama', subtitle: 'Bagikan kode dan putar musik yang sama, serempak' },
      ],
    },
    {
      title: 'TAMPILAN',
      items: [
        { key: 'appearance', icon: 'color-palette-outline', label: 'Tampilan', subtitle: 'Tema, pemutar, sampul dan lirik' },
        { key: 'home', icon: 'home-outline', label: 'Beranda', subtitle: 'Speed Dial, mix dan artis' },
      ],
    },
    {
      title: 'MENDENGARKAN',
      items: [
        { key: 'playback', icon: 'play-circle-outline', label: 'Pemutaran', subtitle: 'Kualitas suara, sumber, crossfade dan equalizer' },
        { key: 'storage', icon: 'folder-outline', label: 'Penyimpanan', subtitle: 'Unduhan, musik lokal dan cache' },
      ],
    },
    {
      title: 'APLIKASI',
      items: [
        { key: 'general', icon: 'settings-outline', label: 'Umum', subtitle: 'Bahasa, antrean, pemutar dan performa' },
        { key: 'data', icon: 'shield-checkmark-outline', label: 'Data Anda', subtitle: 'Replay, ekspor dan impor' },
      ],
    },
    {
      title: 'TENTANG',
      items: [
        { key: 'advanced', icon: 'construct-outline', label: 'Opsi lanjutan', subtitle: 'Penyelarasan, Best Part, statistik dan ikon' },
      ],
    },
  ];

  const q = query.trim().toLowerCase();
  const filteredGroups = menuGroups
    .map((g) => ({
      ...g,
      items: g.items.filter(
        (it) =>
          !q ||
          it.label.toLowerCase().includes(q) ||
          it.subtitle.toLowerCase().includes(q),
      ),
    }))
    .filter((g) => g.items.length > 0);

  const renderHeader = (title: string, onBackPress: () => void) => (
    <View style={styles.header}>
      <Pressable onPress={onBackPress} hitSlop={12} style={styles.backCircle}>
        <Ionicons name="chevron-back" size={20} color={colors.text} />
      </Pressable>
      <Text style={styles.headerTitle}>{title}</Text>
    </View>
  );

  const renderMain = () => (
    <>
      <View style={styles.header}>
        <Pressable onPress={onBack} hitSlop={12} style={styles.backCircle}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
        <Text style={styles.headerTitle}>Pengaturan</Text>
      </View>

      <View style={styles.searchWrap}>
        <Ionicons name="search-outline" size={18} color={colors.textFaint} />
        <TextInput
          style={styles.searchInput}
          placeholder="Cari pengaturan"
          placeholderTextColor={colors.textFaint}
          value={query}
          onChangeText={setQuery}
        />
        <Ionicons name="mic-outline" size={18} color={colors.textFaint} />
      </View>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        {filteredGroups.map((g, gi) => (
          <View key={gi}>
            {g.title ? <Text style={styles.groupLabel}>{g.title}</Text> : null}
            <Glass style={styles.group} radius={20} intensity={30}>
              {g.items.map((it, idx) => (
                <React.Fragment key={it.key}>
                  {idx > 0 ? <Divider /> : null}
                  <MenuRow
                    icon={it.icon}
                    label={it.label}
                    subtitle={it.subtitle}
                    onPress={() => setScreen(it.key)}
                  />
                </React.Fragment>
              ))}
            </Glass>
          </View>
        ))}

        <Text style={styles.footerTitle}>{DEVELOPER.app} · {APP_VERSION}</Text>
        <Text style={styles.footerCredit}>Developed by {DEVELOPER.name}</Text>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderAccount = () => (
    <>
      {renderHeader('Akun & integrasi', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label={t('sources')}>
          {settings.addons.map((a) => (
            <React.Fragment key={a.url}>
              <AddonRow name={a.name} url={a.url} onRemove={() => removeAddon(a)} />
              <Divider />
            </React.Fragment>
          ))}
          <Row
            icon="add-circle-outline"
            label="Tambah addon"
            value="Server HTTP"
            accent
            onPress={() => setAddonOpen(true)}
          />
          <Divider />
          <Row
            icon="musical-notes"
            label="JioSaavn"
            value={settings.jiosaavnEnabled ? 'Aktif' : 'Nonaktif'}
            onPress={toggleJioSaavn}
          />
          <Divider />
          <Row icon="logo-youtube" label="YouTube Music" value="Backend lokal" />
          <Divider />
          <Row icon="musical-notes-outline" label={t('music')} value="Audius · Archive" />
          <Divider />
          <Row icon="text-outline" label={t('lyrics')} value="LRCLIB" />
          <Divider />
          <Row icon="mic-outline" label={t('podcasts')} value="Apple · RSS" />
        </Group>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderListenTogether = () => (
    <>
      {renderHeader('Dengar bersama', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.placeholder}>Fitur ini akan segera hadir.</Text>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderAppearance = () => (
    <>
      {renderHeader('Tampilan', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label={t('audio')}>
          <Toggle
            icon="options-outline"
            label={t('normalizeVolume')}
            value={settings.normalizeVolume}
            onChange={(v) => setSetting('normalizeVolume', v)}
            hint="UI only – native DSP not available yet."
          />
          <Divider />
          <Toggle
            icon="volume-mute-outline"
            label={t('monoAudio')}
            value={settings.monoAudio}
            onChange={(v) => setSetting('monoAudio', v)}
            hint="UI only – native DSP not available yet."
          />
          <Divider />
          <Toggle
            icon="bar-chart-outline"
            label={t('equalizer')}
            value={settings.equalizerEnabled}
            onChange={(v) => setSetting('equalizerEnabled', v)}
            hint="UI only – native DSP not available yet."
          />
          <Divider />
          <Toggle
            icon="pulse-outline"
            label={t('showStats')}
            value={settings.showStats}
            onChange={(v) => setSetting('showStats', v)}
            hint="Tampilkan sumber, kualitas, dan format audio di pemutar."
          />
          <Divider />
          <Toggle
            icon="leaf-outline"
            label={t('reduceAnimations')}
            value={settings.reduceAnimations}
            onChange={(v) => setSetting('reduceAnimations', v)}
            hint="Matikan animasi sampul di layar pemutar."
          />
        </Group>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderHome = () => (
    <>
      {renderHeader('Beranda', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label={t('playback')}>
          <Toggle
            icon="play-forward-outline"
            label={t('autoplay')}
            value={settings.autoplay}
            onChange={(v) => setSetting('autoplay', v)}
            hint="Lanjut memutar lagu terkait saat antrean habis."
          />
          <Divider />
          <Toggle
            icon="git-merge-outline"
            label={t('automix')}
            value={settings.automix}
            onChange={(v) => setSetting('automix', v)}
            hint="Mengatur transisi dan crossfade setiap lagu."
          />
        </Group>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderPlayback = () => (
    <>
      {renderHeader('Pemutaran', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label={t('playback')}>
          <Row
            icon="language-outline"
            label={t('language')}
            value={settings.language === 'en' ? 'English' : 'Bahasa Indonesia'}
            onPress={() => setPicker('language')}
          />
          <Divider />
          <Row
            icon="cloud-download-outline"
            label={t('audioQuality')}
            value={QUALITY_LABELS[settings.audioQuality]}
            onPress={() => setPicker('quality')}
          />
          <Divider />
          <Row
            icon="speedometer-outline"
            label={t('playbackSpeed')}
            value={`${settings.playbackSpeed}x`}
            onPress={() => setPicker('speed')}
          />
          <Divider />
          <Row
            icon="moon-outline"
            label={t('sleepTimer')}
            value={
              sleepTimer === 'off'
                ? 'Nonaktif'
                : sleepTimer === 'end'
                  ? 'Akhir lagu'
                  : `${sleepTimer} menit`
            }
            onPress={() => setPicker('sleep')}
          />
          <Divider />
          <Toggle
            icon="play-forward-outline"
            label={t('autoplay')}
            value={settings.autoplay}
            onChange={(v) => setSetting('autoplay', v)}
            hint="Lanjut memutar lagu terkait saat antrean habis."
          />
          <Divider />
          <Toggle
            icon="git-merge-outline"
            label={t('automix')}
            value={settings.automix}
            onChange={(v) => setSetting('automix', v)}
            hint="Mengatur transisi dan crossfade setiap lagu."
          />
          <Divider />
          <Row
            icon="swap-horizontal-outline"
            label={t('crossfade')}
            value={settings.crossfadeSeconds === 0 ? 'Nonaktif' : `${settings.crossfadeSeconds}s`}
            onPress={() => setPicker('crossfade')}
          />
        </Group>
        <Group label={t('audio')}>
          <Toggle
            icon="options-outline"
            label={t('normalizeVolume')}
            value={settings.normalizeVolume}
            onChange={(v) => setSetting('normalizeVolume', v)}
            hint="UI only – native DSP not available yet."
          />
          <Divider />
          <Toggle
            icon="volume-mute-outline"
            label={t('monoAudio')}
            value={settings.monoAudio}
            onChange={(v) => setSetting('monoAudio', v)}
            hint="UI only – native DSP not available yet."
          />
          <Divider />
          <Toggle
            icon="bar-chart-outline"
            label={t('equalizer')}
            value={settings.equalizerEnabled}
            onChange={(v) => setSetting('equalizerEnabled', v)}
            hint="UI only – native DSP not available yet."
          />
        </Group>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderStorage = () => (
    <>
      {renderHeader('Penyimpanan', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label="Storage">
          <Row
            icon="cloud-download-outline"
            label="Offline downloads"
            value={`${offlineCount} lagu · ${formatBytes(offlineBytes)}`}
          />
          <Divider />
          <Row icon="trash-outline" label={t('clearCache')} onPress={confirmClearCache} />
          {offlineCount > 0 ? (
            <>
              <Divider />
              <Row
                icon="trash"
                label="Hapus semua unduhan"
                accent
                onPress={confirmClearOffline}
              />
            </>
          ) : null}
        </Group>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderGeneral = () => (
    <>
      {renderHeader('Umum', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label={t('library')}>
          <Row
            icon="language-outline"
            label={t('language')}
            value={settings.language === 'en' ? 'English' : 'Bahasa Indonesia'}
            onPress={() => setPicker('language')}
          />
          <Divider />
          <Toggle
            icon="leaf-outline"
            label={t('reduceAnimations')}
            value={settings.reduceAnimations}
            onChange={(v) => setSetting('reduceAnimations', v)}
            hint="Matikan animasi sampul di layar pemutar."
          />
        </Group>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderData = () => (
    <>
      {renderHeader('Data Anda', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label={t('library')}>
          <Row icon="heart" label={t('likedSongs')} value={String(likedCount)} />
          <Divider />
          <Row icon="albums" label={t('playlists')} value={String(playlistCount)} />
        </Group>
        <Text style={styles.placeholder}>Ekspor dan impor data akan segera hadir.</Text>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const renderAdvanced = () => (
    <>
      {renderHeader('Opsi lanjutan', () => setScreen(null))}
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Group label={t('about')}>
          <Row icon="information-circle-outline" label={t('version')} value={APP_VERSION} />
          <Divider />
          <Row icon="apps-outline" label="App" value={DEVELOPER.app} />
          <Divider />
          <Row icon="code-slash-outline" label={t('developer')} value={DEVELOPER.name} />
          <Divider />
          <Row
            icon="logo-instagram"
            label={t('instagram')}
            value={`@${DEVELOPER.instagram}`}
            accent
            onPress={() => openLink(DEVELOPER.instagramUrl)}
          />
        </Group>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  let content: React.ReactNode = renderMain();
  if (screen === 'account') content = renderAccount();
  else if (screen === 'listenTogether') content = renderListenTogether();
  else if (screen === 'appearance') content = renderAppearance();
  else if (screen === 'home') content = renderHome();
  else if (screen === 'playback') content = renderPlayback();
  else if (screen === 'storage') content = renderStorage();
  else if (screen === 'general') content = renderGeneral();
  else if (screen === 'data') content = renderData();
  else if (screen === 'advanced') content = renderAdvanced();

  return (
    <View style={styles.root}>
      {content}
      <OptionPicker
        open={picker !== null}
        title={
          picker === 'language'
            ? t('language')
            : picker === 'quality'
              ? t('audioQuality')
              : picker === 'speed'
                ? t('playbackSpeed')
                : picker === 'sleep'
                  ? t('sleepTimer')
                  : t('crossfade')
        }
        note={
          picker === 'language'
            ? undefined
            : picker === 'quality'
              ? 'Pilih kualitas streaming. Untuk YouTube Music, tersedia AAC ~48 kbps (Low) dan ~128 kbps (Medium/High).'
              : picker === 'speed'
                ? 'Kecepatan 0.5x sampai 2.0x. Nada suara tetap dijaga (pitch correction).'
                : picker === 'crossfade'
                  ? undefined
                  : 'Pemutaran berhenti otomatis setelah waktu habis atau di akhir lagu.'
        }
        options={
          picker === 'language'
            ? [
                { key: 'en', label: 'English' },
                { key: 'id', label: 'Bahasa Indonesia' },
              ]
            : picker === 'quality'
              ? QUALITY_OPTIONS
              : picker === 'speed'
                ? SPEED_OPTIONS
                : picker === 'crossfade'
                  ? CROSSFADE_OPTIONS
                  : SLEEP_OPTIONS
        }
        selected={
          picker === 'language'
            ? settings.language
            : picker === 'quality'
              ? settings.audioQuality
              : picker === 'speed'
                ? String(settings.playbackSpeed)
                : picker === 'crossfade'
                  ? String(settings.crossfadeSeconds)
                  : sleepTimer
        }
        onSelect={(key) => {
          if (picker === 'language') setSetting('language', key as Language);
          else if (picker === 'quality') setSetting('audioQuality', key as AudioQuality);
          else if (picker === 'speed') setSetting('playbackSpeed', Number(key));
          else if (picker === 'crossfade') setSetting('crossfadeSeconds', Number(key));
          else setSleepTimer(key as SleepTimerOption);
          setPicker(null);
        }}
        onClose={() => setPicker(null)}
      />

      <Modal
        visible={addonOpen}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!addonBusy) setAddonOpen(false);
        }}
      >
        <Pressable style={styles.backdrop} onPress={() => !addonBusy && setAddonOpen(false)}>
          <Pressable style={styles.pickerCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.pickerTitle}>Tambah addon</Text>
            <Text style={styles.pickerNote}>
              Tempel URL server addon (direktori utama atau manifest.json).
            </Text>
            <TextInput
              style={styles.addonInput}
              placeholder="https://addon.example.com"
              placeholderTextColor={colors.textFaint}
              value={addonUrl}
              onChangeText={setAddonUrl}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
            <View style={styles.addonActions}>
              <Pressable onPress={() => setAddonOpen(false)} disabled={addonBusy} hitSlop={8}>
                <Text style={styles.addonCancel}>Batal</Text>
              </Pressable>
              <Pressable
                onPress={submitAddon}
                disabled={addonBusy || !addonUrl.trim()}
                hitSlop={8}
              >
                <Text style={styles.addonSubmit}>{addonBusy ? 'Memeriksa…' : 'Tambah'}</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

/* ------------------------------- pieces --------------------------------- */

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <>
      <Text style={styles.groupLabel}>{label}</Text>
      <Glass style={styles.group} radius={20} intensity={30}>
        {children}
      </Glass>
    </>
  );
}

function MenuRow({
  icon,
  label,
  subtitle,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  subtitle: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.menuRow, pressed && { opacity: 0.7, transform: [{ scale: 0.98 }] }]}
    >
      <Ionicons name={icon} size={20} color={colors.text} />
      <View style={{ flex: 1 }}>
        <Text style={styles.menuLabel}>{label}</Text>
        <Text style={styles.menuSubtitle}>{subtitle}</Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
    </Pressable>
  );
}

function Row({
  icon,
  label,
  value,
  onPress,
  accent,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value?: string;
  onPress?: () => void;
  accent?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.row, pressed && onPress ? { opacity: 0.6 } : null]}
    >
      <Ionicons name={icon} size={18} color={accent ? colors.accent : colors.textDim} />
      <Text style={styles.rowLabel}>{label}</Text>
      {value ? (
        <Text style={[styles.rowValue, accent && { color: colors.accent }]} numberOfLines={1}>
          {value}
        </Text>
      ) : null}
      {onPress ? (
        <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
      ) : (
        <View style={{ width: 15 }} />
      )}
    </Pressable>
  );
}

function Toggle({
  icon,
  label,
  value,
  onChange,
  hint,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
  hint?: string;
}) {
  return (
    <View style={styles.row}>
      <Ionicons name={icon} size={18} color={colors.textDim} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.border, true: colors.accentDim }}
        thumbColor={value ? colors.accent : '#8a8a95'}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}

function AddonRow({ name, url, onRemove }: { name: string; url: string; onRemove: () => void }) {
  return (
    <View style={styles.row}>
      <Ionicons name="extension-puzzle-outline" size={18} color={colors.textDim} />
      <View style={{ flex: 1 }}>
        <Text style={styles.rowLabel}>{name}</Text>
        <Text style={styles.hint} numberOfLines={1}>
          {url}
        </Text>
      </View>
      <Pressable onPress={onRemove} hitSlop={10}>
        <Ionicons name="trash-outline" size={17} color={colors.danger} />
      </Pressable>
    </View>
  );
}

function Divider() {
  return <View style={styles.divider} />;
}

function OptionPicker({
  open,
  title,
  note,
  options,
  selected,
  onSelect,
  onClose,
}: {
  open: boolean;
  title: string;
  note?: string;
  options: { key: string; label: string; detail?: string }[];
  selected: string;
  onSelect: (key: string) => void;
  onClose: () => void;
}) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.pickerCard} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.pickerTitle}>{title}</Text>
          {note ? <Text style={styles.pickerNote}>{note}</Text> : null}
          {options.map((o) => (
            <Pressable key={o.key} style={styles.pickerRow} onPress={() => onSelect(o.key)}>
              <View style={{ flex: 1, paddingRight: spacing.md }}>
                <Text style={styles.pickerLabel}>{o.label}</Text>
                {o.detail ? <Text style={styles.pickerDetail}>{o.detail}</Text> : null}
              </View>
              {selected === o.key ? (
                <Ionicons name="checkmark" size={18} color={colors.accent} />
              ) : null}
            </Pressable>
          ))}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.xxl + spacing.lg,
    paddingBottom: spacing.md,
  },
  backCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.10)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerTitle: { color: colors.text, fontSize: 26, fontWeight: '800', flex: 1, letterSpacing: -0.5 },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: 14,
    backgroundColor: '#1c1c1e',
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 15,
  },
  content: { paddingHorizontal: spacing.lg },
  groupLabel: {
    color: colors.textFaint,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
    marginLeft: spacing.xs,
  },
  group: { paddingHorizontal: spacing.md },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  menuLabel: { color: colors.text, fontSize: 17, fontWeight: '600' },
  menuSubtitle: { color: colors.textDim, fontSize: 14, marginTop: 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  rowLabel: { color: colors.text, fontSize: 14, flex: 1 },
  rowValue: { color: colors.textDim, fontSize: 12, maxWidth: 150 },
  hint: { color: colors.textFaint, fontSize: 10.5, marginTop: 2, lineHeight: 14 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(255,255,255,0.10)',
    marginLeft: spacing.md + 18,
  },
  footerTitle: {
    color: colors.textDim,
    fontSize: 12,
    textAlign: 'center',
    marginTop: spacing.xxl,
  },
  footerCredit: {
    color: colors.textFaint,
    fontSize: 11,
    textAlign: 'center',
    marginTop: spacing.xs,
  },
  placeholder: {
    color: colors.textDim,
    fontSize: 14,
    textAlign: 'center',
    marginTop: spacing.xl,
  },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.7)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  pickerCard: {
    width: '100%',
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  pickerTitle: { color: colors.text, fontSize: 16, fontWeight: '800', marginBottom: spacing.xs },
  pickerNote: { color: colors.textFaint, fontSize: 10.5, lineHeight: 15, marginBottom: spacing.sm },
  pickerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md,
  },
  pickerLabel: { color: colors.text, fontSize: 14 },
  pickerDetail: { color: colors.textFaint, fontSize: 10.5, marginTop: 2, lineHeight: 14 },
  addonInput: {
    backgroundColor: colors.surface,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 13.5,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  addonActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: spacing.lg,
    marginTop: spacing.lg,
  },
  addonCancel: { color: colors.textDim, fontSize: 14, fontWeight: '700' },
  addonSubmit: { color: colors.accent, fontSize: 14, fontWeight: '800' },
});