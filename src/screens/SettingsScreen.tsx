import React, { useState, useEffect } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  Pressable,
  Alert,
  Linking,
  Modal,
  TextInput,
  ActivityIndicator,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Toggle as ToggleSwitch } from '../components/Toggle';
import { Avatar } from '../components/Avatar';
import { useAccount } from '../account';
import { useLibrary, usePlayer, type SleepTimerOption } from '../state';
import {
  QUALITY_LABELS,
  useSettings,
  type AudioQuality,
  type Language,
} from '../settings';
import { useTranslation } from 'react-i18next';
import { AVAILABLE_LANGUAGES } from '../i18n';
import { useUpdate, APP_VERSION as APP_VER } from '../update';
import { colors, radius, spacing } from '../theme';
import { LinearGradient } from 'expo-linear-gradient';
import { DEVELOPER } from '../components/DeveloperCredit';
import { clearAllCaches } from '../cache';
import { formatBytes } from '../offline';
import { useAccountConnections } from '../accountConnections';



type ServiceConfig = {
  id: string;
  name: string;
  subtitle: string;
  color: string;
  icon: keyof typeof Ionicons.glyphMap;
  benefit: string;
};

const MUSIC_SERVICES: ServiceConfig[] = [
  {
    id: 'google-ytm',
    name: 'Google / YouTube Music',
    subtitle: 'Rekomendasi personal, playlist, dan riwayat',
    color: '#FF0000',
    icon: 'logo-youtube',
    benefit: 'Hubungkan akun Google untuk rekomendasi personal, playlist, dan riwayat mendengar dari YouTube Music.',
  },
  {
    id: 'spotify',
    name: 'Spotify',
    subtitle: 'Playlist dan Liked Songs dari akun Spotify',
    color: '#1DB954',
    icon: 'musical-notes',
    benefit: 'Impor playlist dan lagu yang disukai dari akun Spotify Anda.',
  },
  {
    id: 'tidal',
    name: 'Tidal',
    subtitle: 'Stream lossless FLAC (verifikasi sekali)',
    color: '#00FFFF',
    icon: 'radio',
    benefit: 'Stream audio lossless FLAC dari Tidal dengan verifikasi sekali.',
  },
  {
    id: 'qobuz',
    name: 'Qobuz',
    subtitle: 'Stream lossless FLAC/ALAC (verifikasi sekali)',
    color: '#2B6CB0',
    icon: 'disc',
    benefit: 'Stream audio lossless FLAC/ALAC dari Qobuz dengan verifikasi sekali.',
  },
];

const INTEGRATION_SERVICES: ServiceConfig[] = [
  {
    id: 'discord',
    name: 'Discord Rich Presence',
    subtitle: 'Tampilkan lagu yang diputar di status Discord',
    color: '#5865F2',
    icon: 'chatbubbles',
    benefit: 'Tampilkan lagu yang sedang diputar sebagai status Rich Presence di Discord.',
  },
  {
    id: 'lastfm',
    name: 'Last.fm',
    subtitle: 'Scrobbling riwayat dengar',
    color: '#D51007',
    icon: 'radio',
    benefit: 'Scrobble riwayat mendengar Anda ke Last.fm.',
  },
  {
    id: 'listenbrainz',
    name: 'ListenBrainz',
    subtitle: 'Scrobbling riwayat dengar',
    color: '#2B2B2B',
    icon: 'headset',
    benefit: 'Scrobble riwayat mendengar Anda ke ListenBrainz.',
  },
];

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

export function SettingsScreen({ onBack, initialScreen }: { onBack: () => void; initialScreen?: string | null }) {
  const { library } = useLibrary();
  const { settings, setSetting } = useSettings();
  const { active } = useAccount();
  const { update, checkNow, hasUpdate } = useUpdate();
  const { sleepTimer, setSleepTimer } = usePlayer();
  const { t } = useTranslation();

  const [query, setQuery] = useState('');
  const [screen, setScreen] = useState<ScreenKey | null>((initialScreen as ScreenKey) ?? null);
  const [picker, setPicker] = useState<PickerKey | null>(null);
  const [offlineCount, setOfflineCount] = useState(0);
  const [offlineBytes, setOfflineBytes] = useState(0);
  const [addonOpen, setAddonOpen] = useState(false);
  const [addonUrl, setAddonUrl] = useState('');
  const [addonBusy, setAddonBusy] = useState(false);

  const [addAccountOpen, setAddAccountOpen] = useState(false);
  const [spotifyConnecting, setSpotifyConnecting] = useState(false);
  const [lbToken, setLbToken] = useState('');
  const [lbEnabled, setLbEnabled] = useState(false);
  const [lastfmUser, setLastfmUser] = useState('');
  const [lastfmEnabled, setLastfmEnabled] = useState(false);
  const [lbModalOpen, setLbModalOpen] = useState(false);
  const [lastfmModalOpen, setLastfmModalOpen] = useState(false);
  const [tokenInput, setTokenInput] = useState('');
  const [lastfmInput, setLastfmInput] = useState('');

  const account = useAccountConnections();
  const [connectTarget, setConnectTarget] = useState<ServiceConfig | null>(null);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem('vensic.scrobble.v1');
        if (raw) {
          const p = JSON.parse(raw);
          setLbToken(p.lbToken ?? '');
          setLbEnabled(Boolean(p.lbEnabled && p.lbToken));
          setLastfmUser(p.lastfmUser ?? '');
          setLastfmEnabled(Boolean(p.lastfmEnabled && p.lastfmUser));
        }
      } catch {}
    })();
  }, []);

  useEffect(() => {
    AsyncStorage.setItem('vensic.scrobble.v1', JSON.stringify({ lbToken, lbEnabled, lastfmUser, lastfmEnabled })).catch(() => {});
  }, [lbToken, lbEnabled, lastfmUser, lastfmEnabled]);
  const [connecting, setConnecting] = useState(false);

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
            <View style={styles.group}>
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
            </View>
          </View>
        ))}

        <Text style={styles.footerTitle}>{DEVELOPER.app} · {APP_VER}</Text>
        <Text style={styles.footerCredit}>Developed by {DEVELOPER.name}</Text>
        <View style={{ height: 130 }} />
      </ScrollView>
    </>
  );

  const handleDisconnect = (service: ServiceConfig) => {
    Alert.alert('Putuskan koneksi?', `Akun ${service.name} akan dilepas dari VENSIC.`, [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Putuskan',
        style: 'destructive',
        onPress: () => account.disconnect(service.id),
      },
    ]);
  };

  const handleContinueConnect = async () => {
    if (!connectTarget) return;
    setConnecting(true);
    try {
      await account.connect(connectTarget.id);
      setConnectTarget(null);
    } finally {
      setConnecting(false);
    }
  };

  const renderServiceRow = (service: ServiceConfig, isLast: boolean) => {
    const connected = account.isConnected(service.id);
    const username = account.usernameOf(service.id);
    return (
      <React.Fragment key={service.id}>
        <Pressable
          onPress={() => {
            if (connected) handleDisconnect(service);
            else setConnectTarget(service);
          }}
          style={({ pressed }) => [styles.serviceRow, pressed && { transform: [{ scale: 0.98 }] }]}
        >
          <View style={[styles.serviceIconBox, { backgroundColor: service.color }]}>
            <Ionicons name={service.icon} size={20} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Text style={styles.serviceName}>{service.name}</Text>
            <Text style={styles.serviceSubtitle}>{service.subtitle}</Text>
          </View>
          {connected ? (
            <View style={styles.statusConnected}>
              <View style={styles.greenDot} />
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.statusText}>Terhubung</Text>
                {username ? <Text style={styles.statusUser}>@{username}</Text> : null}
              </View>
            </View>
          ) : (
            <View style={styles.connectBtn}>
              <Text style={styles.connectBtnText}>Hubungkan</Text>
            </View>
          )}
        </Pressable>
        {!isLast ? <Divider /> : null}
      </React.Fragment>
    );
  };

  const displayName = (active?.name || settings.userName)?.trim() || 'Pengguna';
  const displayUsername = settings.userName?.trim() || 'username';

  const handleSpotifyConnect = async () => {
    if (account.isConnected('spotify')) {
      Alert.alert('Putuskan Spotify?', 'Akun Spotify akan dilepas.', [
        { text: 'Batal', style: 'cancel' },
        { text: 'Putuskan', style: 'destructive', onPress: () => account.disconnect('spotify') },
      ]);
      return;
    }
    setSpotifyConnecting(true);
    await new Promise((r) => setTimeout(r, 1000));
    await account.connect('spotify');
    setSpotifyConnecting(false);
  };

  const renderAccount = () => (
    <View style={{ flex: 1 }}>
    <LinearGradient colors={['#0d1512', '#000000']} style={{ flex: 1 }}>
      <View style={styles.header}>
        <Pressable onPress={() => setScreen(null)} hitSlop={12} style={styles.backCircle}>
          <Ionicons name="chevron-back" size={20} color={colors.text} />
        </Pressable>
      </View>
      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <Text style={styles.groupLabelSmall}>AKUN</Text>
        <View style={styles.groupCard}>
          <View style={styles.accountRow}>
            <Avatar size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.accountName}>{displayName}</Text>
              <Text style={styles.accountUsername}>@{displayUsername}</Text>
            </View>
            <Ionicons name="checkmark" size={20} color={colors.text} />
          </View>
          <View style={styles.acctDivider} />
          <Pressable style={styles.acctMenuRow} onPress={() => setAddAccountOpen(true)}>
            <View style={styles.rowIcon}>
              <Ionicons name="add" size={20} color={colors.text} />
            </View>
            <Text style={styles.acctRowLabel}>Tambah akun</Text>
            <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
          </Pressable>
          <View style={styles.acctDivider} />
          <Pressable style={styles.centerRow} onPress={() => Alert.alert('Keluar', 'Keluar dari akun ini?', [
            { text: 'Batal', style: 'cancel' },
            { text: 'Keluar', style: 'destructive', onPress: () => {} },
          ])}>
            <Text style={styles.centerText}>Keluar</Text>
          </Pressable>
        </View>
        <Text style={styles.explain}>Akun Google dapat memiliki profil Pribadi dan Merek. Masing-masing memiliki perpustakaan dan histori sendiri.</Text>

        <Text style={styles.groupLabelSmall}>SPOTIFY</Text>
        <View style={styles.groupCard}>
          <Pressable style={styles.acctMenuRow} onPress={handleSpotifyConnect} disabled={spotifyConnecting}>
            <View style={[styles.rowIcon, { backgroundColor: '#1DB954' }]}>
              <Ionicons name="musical-notes" size={18} color="#FFFFFF" />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.acctRowLabel}>Spotify</Text>
              <Text style={styles.acctRowSub}>
                {account.isConnected('spotify') ? `@${account.usernameOf('spotify')}` : spotifyConnecting ? 'Menghubungkan...' : 'Ketuk untuk menghubungkan'}
              </Text>
            </View>
            {account.isConnected('spotify') ? (
              <Pressable onPress={() => account.disconnect('spotify')} style={styles.disconnectBtn}>
                <Text style={styles.disconnectText}>Putuskan</Text>
              </Pressable>
            ) : (
              <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
            )}
          </Pressable>
        </View>
        <Text style={styles.explain}>Masuk untuk memuat playlist Anda. Pemutaran memakai YouTube Music.</Text>

        <Text style={styles.groupLabelSmall}>SCROBBLING</Text>
        <View style={styles.groupCard}>
          <Pressable style={styles.acctMenuRow} onPress={() => { setTokenInput(lbToken); setLbModalOpen(true); }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.acctRowLabel}>ListenBrainz</Text>
              <Text style={styles.acctRowSub}>{lbToken ? (lbEnabled ? 'Aktif' : 'Masukkan token untuk mengaktifkan') : 'Masukkan token untuk mengaktifkan'}</Text>
            </View>
            <Pressable onPress={() => { if (lbToken) setLbEnabled((v) => !v); }} style={[styles.toggle, (lbEnabled && !!lbToken) && styles.toggleOn, !lbToken && { opacity: 0.4 }]}>
              <View style={[styles.toggleKnob, (lbEnabled && !!lbToken) && styles.toggleKnobOn]} />
            </Pressable>
          </Pressable>
          <View style={styles.acctDivider} />
          <Pressable style={styles.acctMenuRow} onPress={() => { setLastfmInput(lastfmUser); setLastfmModalOpen(true); }}>
            <View style={{ flex: 1 }}>
              <Text style={styles.acctRowLabel}>Last.fm</Text>
              <Text style={styles.acctRowSub}>{lastfmUser ? (lastfmEnabled ? `@${lastfmUser}` : 'Ketuk untuk masuk') : 'Ketuk untuk masuk'}</Text>
            </View>
            <Pressable onPress={() => { if (lastfmUser) setLastfmEnabled((v) => !v); }} style={[styles.toggle, (lastfmEnabled && !!lastfmUser) && styles.toggleOn, !lastfmUser && { opacity: 0.4 }]}>
              <View style={[styles.toggleKnob, (lastfmEnabled && !!lastfmUser) && styles.toggleKnobOn]} />
            </Pressable>
          </Pressable>
        </View>
        <Text style={styles.explain}>Scrobble apa yang Anda dengarkan ke Last.fm dan ListenBrainz.</Text>

        <View style={{ height: 130 }} />
      </ScrollView>
      </LinearGradient>

      <Modal visible={addAccountOpen} transparent animationType="fade" onRequestClose={() => setAddAccountOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setAddAccountOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>Tambah akun</Text>
            <Pressable style={styles.acctMenuRow} onPress={() => setAddAccountOpen(false)}>
              <Ionicons name="logo-google" size={20} color={colors.text} />
              <Text style={styles.acctRowLabel}>Google</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={lbModalOpen} transparent animationType="fade" onRequestClose={() => setLbModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setLbModalOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>ListenBrainz token</Text>
            <TextInput
              style={styles.tokenInput}
              value={tokenInput}
              onChangeText={setTokenInput}
              placeholder="Token"
              placeholderTextColor={colors.textFaint}
              secureTextEntry
            />
            <View style={styles.sheetActions}>
              <Pressable onPress={() => setLbModalOpen(false)} style={styles.sheetCancel}>
                <Text style={styles.sheetCancelText}>Batal</Text>
              </Pressable>
              <Pressable onPress={() => { setLbToken(tokenInput.trim()); setLbEnabled(Boolean(tokenInput.trim())); setLbModalOpen(false); }} style={styles.sheetPrimary}>
                <Text style={styles.sheetPrimaryText}>Simpan</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <Modal visible={lastfmModalOpen} transparent animationType="fade" onRequestClose={() => setLastfmModalOpen(false)}>
        <Pressable style={styles.backdrop} onPress={() => setLastfmModalOpen(false)}>
          <Pressable style={styles.sheetCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.sheetTitle}>Masuk Last.fm</Text>
            <TextInput
              style={styles.tokenInput}
              value={lastfmInput}
              onChangeText={setLastfmInput}
              placeholder="Username"
              placeholderTextColor={colors.textFaint}
            />
            <View style={styles.sheetActions}>
              <Pressable onPress={() => setLastfmModalOpen(false)} style={styles.sheetCancel}>
                <Text style={styles.sheetCancelText}>Batal</Text>
              </Pressable>
              <Pressable onPress={() => { setLastfmUser(lastfmInput.trim()); setLastfmEnabled(Boolean(lastfmInput.trim())); setLastfmModalOpen(false); }} style={styles.sheetPrimary}>
                <Text style={styles.sheetPrimaryText}>Simpan</Text>
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </View>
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
            value={settings.language === 'auto' ? t('language_auto') : (AVAILABLE_LANGUAGES.find((l) => l.code === settings.language)?.native ?? settings.language)}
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
          <Toggle
            icon="videocam-off-outline"
            label="Jangan putar video podcast"
            value={settings.podcastVideoDisabled}
            onChange={(v) => setSetting('podcastVideoDisabled', v)}
            hint="Memaksa mode Audio pada pemutar podcast."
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
            value={settings.language === 'auto' ? t('language_auto') : (AVAILABLE_LANGUAGES.find((l) => l.code === settings.language)?.native ?? settings.language)}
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
          <Row icon="information-circle-outline" label={t('version')} value={APP_VER} />
          <Divider />
          <Row
            icon="refresh-outline"
            label={t('update.check')}
            value={hasUpdate ? (update?.version ?? '') : t('update.up_to_date')}
            onPress={() => {
              void checkNow().then(() => {
                if (!hasUpdate) Alert.alert(t('update.up_to_date'));
              });
            }}
          />
          <Divider />
          <Row
            icon="reload-outline"
            label="Ulangi onboarding"
            value=""
            onPress={() => setSetting('onboardingComplete', false)}
          />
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
                { key: 'auto', label: t('language_auto') },
                ...AVAILABLE_LANGUAGES.map((l) => ({ key: l.code, label: l.native })),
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
      <View style={styles.group}>
        {children}
      </View>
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
      style={({ pressed }) => [styles.accountMenuRow, pressed && { opacity: 0.7, transform: [{ scale: 0.98 }] }]}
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
      <Text style={styles.accountRowLabel}>{label}</Text>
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
        <Text style={styles.accountRowLabel}>{label}</Text>
        {hint ? <Text style={styles.hint}>{hint}</Text> : null}
      </View>
      <ToggleSwitch value={value} onChange={onChange} accessibilityLabel={label} />
    </View>
  );
}

function Divider() {
  return <View style={styles.accountDivider} />;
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
  headerTitleAccount: { color: colors.text, fontSize: 28, fontWeight: '800', flex: 1, letterSpacing: -0.5 },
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
  group: { paddingHorizontal: spacing.md, backgroundColor: '#1c1c1e', borderRadius: 20, overflow: 'hidden', marginHorizontal: spacing.lg },
  accountMenuRow: {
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
  accountRowLabel: { color: colors.text, fontSize: 14, flex: 1 },
  rowValue: { color: colors.textDim, fontSize: 12, maxWidth: 150 },
  hint: { color: colors.textFaint, fontSize: 10.5, marginTop: 2, lineHeight: 14 },
  accountDivider: {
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
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.lg,
    marginBottom: spacing.sm,
  },
  avatar: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.accentDim,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.text, fontSize: 26, fontWeight: '800' },
  profileName: { color: colors.text, fontSize: 18, fontWeight: '800' },
  profileUsername: { color: colors.textDim, fontSize: 14, marginTop: 2 },
  profileStatus: { color: colors.accent, fontSize: 12, fontWeight: '700', marginTop: 4 },
  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
  },
  serviceIconBox: {
    width: 40,
    height: 40,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serviceName: { color: colors.text, fontSize: 16, fontWeight: '700' },
  serviceSubtitle: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  statusConnected: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  greenDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#22C55E',
  },
  statusText: { color: '#22C55E', fontSize: 12, fontWeight: '700' },
  statusUser: { color: colors.textDim, fontSize: 11, marginTop: 1 },
  connectBtn: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  connectBtnText: { color: colors.text, fontSize: 13, fontWeight: '700' },
  sheetCard: {
    width: '100%',
    backgroundColor: colors.surfaceHigh,
    borderRadius: radius.lg,
    padding: spacing.lg,
    gap: spacing.sm,
    alignItems: 'center',
  },
  sheetTitle: { color: colors.text, fontSize: 18, fontWeight: '800', textAlign: 'center' },
  sheetBody: { color: colors.textDim, fontSize: 14, textAlign: 'center', lineHeight: 20, marginBottom: spacing.md },
  sheetActions: {
    flexDirection: 'row',
    gap: spacing.md,
    width: '100%',
    justifyContent: 'flex-end',
  },
  sheetCancel: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
  sheetCancelText: { color: colors.textDim, fontSize: 14, fontWeight: '700' },
  sheetPrimary: {
    backgroundColor: colors.accent,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    minWidth: 120,
    alignItems: 'center',
  },
  sheetPrimaryText: { color: colors.text, fontSize: 14, fontWeight: '800' },
  groupLabelSmall: { color: colors.textFaint, fontSize: 13, fontWeight: '700', letterSpacing: 1, marginHorizontal: spacing.lg, marginTop: spacing.lg, marginBottom: spacing.xs },
  groupCard: { marginHorizontal: spacing.lg, backgroundColor: '#1c1c1e', borderRadius: 20, overflow: 'hidden' },
  accountRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, minHeight: 56 },
  accountAvatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  accountAvatarText: { color: colors.text, fontSize: 18, fontWeight: '700' },
  accountName: { color: colors.text, fontSize: 17, fontWeight: '700' },
  accountUsername: { color: colors.textDim, fontSize: 14, marginTop: 2 },
  acctDivider: { height: StyleSheet.hairlineWidth, backgroundColor: 'rgba(255,255,255,0.08)', marginLeft: 72 },
  acctMenuRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg, minHeight: 56 },
  rowIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' },
  acctRowLabel: { color: colors.text, fontSize: 16, fontWeight: '600', flex: 1 },
  acctRowSub: { color: colors.textDim, fontSize: 13, marginTop: 2 },
  centerRow: { padding: spacing.lg, minHeight: 56, alignItems: 'center', justifyContent: 'center' },
  centerText: { color: colors.text, fontSize: 16, fontWeight: '600' },
  explain: { color: colors.textDim, fontSize: 14, marginHorizontal: spacing.lg, marginTop: spacing.sm, marginBottom: spacing.md },
  toggle: { width: 44, height: 26, borderRadius: 13, backgroundColor: 'rgba(255,255,255,0.15)', padding: 2, justifyContent: 'center' },
  toggleOn: { backgroundColor: '#22C55E' },
  toggleKnob: { width: 22, height: 22, borderRadius: 11, backgroundColor: '#FFFFFF' },
  toggleKnobOn: { alignSelf: 'flex-end' },
  tokenInput: { backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: spacing.md, color: colors.text, fontSize: 15 },
  disconnectBtn: { paddingHorizontal: spacing.sm, paddingVertical: 4, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.1)' },
  disconnectText: { color: colors.text, fontSize: 12, fontWeight: '600' },
  addOption: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 48, padding: spacing.sm, borderRadius: 16 },
});