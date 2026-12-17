/**
 * VENSIC YouTube Music backend.
 *
 * Small local proxy that uses YouTube's InnerTube API through youtubei.js:
 *   GET /healthz
 *   GET /api/search?q=<query>&limit=<n>
 *   GET /api/stream/<videoId>   (supports Range requests for seeking)
 *
 * Run: npm start   (default http://127.0.0.1:8787)
 * For a USB phone: adb reverse tcp:8787 tcp:8787
 */
import http from 'node:http';
import crypto from 'node:crypto';
import { Readable } from 'node:stream';
import { Innertube } from 'youtubei.js';
import desPkg from 'des.js';

const { DES } = desPkg;

const PORT = Number(process.env.VENSIC_PORT ?? 8787);
const HOST = process.env.VENSIC_HOST ?? '127.0.0.1';
// IOS returns direct audio URLs without a PO token; ANDROID_VR is the fallback.
const CLIENTS = ['IOS', 'ANDROID_VR'];
const STREAM_TTL_MS = 50 * 60 * 1000;

// youtubei.js prints noisy parser warnings to stdout; keep server logs clean.
const log = (...args) => console.log(new Date().toISOString(), ...args);
console.log = () => {};
console.warn = () => {};
console.error = () => {};
const out = (...args) => process.stdout.write(args.join(' ') + '\n');

let sessionPromise = null;
function resetSession() {
  sessionPromise = null;
}
function getSession() {
  if (!sessionPromise) {
    sessionPromise = Innertube.create({ retrieve_player: true }).catch((e) => {
      sessionPromise = null;
      throw e;
    });
  }
  return sessionPromise;
}

/** A 403/429 from InnerTube usually means the cached session was rejected. */
function isBlockedError(e) {
  return /status code (403|429)|precondition check failed|login required/i.test(
    e instanceof Error ? e.message : String(e),
  );
}

/** videoId -> { url, mime, expiresAt } */
const streamCache = new Map();

function parseDuration(text) {
  if (!text) return 0;
  const parts = String(text)
    .trim()
    .split(':')
    .map((p) => Number.parseInt(p, 10));
  if (parts.some((n) => Number.isNaN(n))) return 0;
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return parts[0] || 0;
}

function normalizeVideoId(raw) {
  const id = String(raw ?? '').replace(/^yt:/, '');
  return /^[a-zA-Z0-9_-]{6,20}$/.test(id) ? id : null;
}

function json(res, status, body) {
  const data = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(data),
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  });
  res.end(data);
}

async function handleSearch(url) {
  const query = (url.searchParams.get('q') ?? '').trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 40);
  if (!query) return { tracks: [] };

  const makeTrack = (videoId, title, artist, duration, permalink) => ({
    id: `yt:${videoId}`,
    title: title || 'Untitled',
    artist: artist || 'Unknown artist',
    artistHandle: '',
    artwork: `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`,
    duration,
    genre: 'YouTube Music',
    playCount: 0,
    favoriteCount: 0,
    permalink,
    streamUrl: '', // filled by the request handler with the correct host
    bpm: null,
    mood: null,
    gated: false,
  });

  let lastErr = null;
  for (let round = 0; round < 2; round += 1) {
    if (round > 0) resetSession();
    let yt;
    try {
      yt = await getSession();
    } catch (e) {
      lastErr = e;
      continue;
    }

    // 1) YouTube Music songs.
    try {
      const results = await yt.music.search(query, { type: 'song' });
      const tracks = [];
      for (const item of results.songs?.contents ?? []) {
        const videoId = normalizeVideoId(item.id);
        if (!videoId) continue;
        const artists =
          item.artists
            ?.map((a) => a.name)
            .filter(Boolean)
            .join(', ') ||
          item.author?.name ||
          'Unknown artist';
        tracks.push(
          makeTrack(
            videoId,
            item.title?.toString(),
            artists,
            parseDuration(item.duration?.text),
            `https://music.youtube.com/watch?v=${videoId}`,
          ),
        );
        if (tracks.length >= limit) break;
      }
      if (tracks.length) return { tracks };
    } catch (e) {
      lastErr = e;
    }

    // 2) Plain YouTube video search (same catalogue, different endpoint).
    try {
      const results = await yt.search(query, { type: 'video' });
      const tracks = [];
      for (const item of results.videos ?? []) {
        const videoId = normalizeVideoId(item.id);
        if (!videoId) continue;
        tracks.push(
          makeTrack(
            videoId,
            item.title?.toString(),
            item.author?.name,
            item.duration?.seconds ?? parseDuration(item.duration?.text),
            `https://music.youtube.com/watch?v=${videoId}`,
          ),
        );
        if (tracks.length >= limit) break;
      }
      if (tracks.length) return { tracks };
    } catch (e) {
      lastErr = e;
    }
  }
  throw lastErr ?? new Error('YouTube search failed');
}

function pickAudioFormat(info, quality) {
  // Prefer MP4/AAC: it plays on both Android (ExoPlayer) and iOS (AVPlayer).
  const audio =
    info.streaming_data?.adaptive_formats?.filter((f) => f.has_audio && !f.has_video) ?? [];
  if (audio.length === 0) throw new Error('No audio formats');
  const mp4 = audio.filter((f) => /mp4/i.test(f.mime_type ?? ''));
  const pool = mp4.length ? mp4 : audio;
  const sorted = [...pool].sort((a, b) => (a.bitrate ?? 0) - (b.bitrate ?? 0));
  // Low = smallest AAC stream (~48 kbps); Medium/High/Lossless = best AAC (~128 kbps).
  return quality === 'low' ? sorted[0] : sorted[sorted.length - 1];
}

function normalizeQuality(raw) {
  return raw === 'low' || raw === 'medium' || raw === 'high' || raw === 'lossless'
    ? raw
    : 'high';
}

async function resolveAudio(videoId, quality) {
  const cacheKey = `${videoId}:${quality}`;
  const cached = streamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  let lastErr = null;
  for (let round = 0; round < 2; round += 1) {
    if (round > 0) resetSession();
    const yt = await getSession();
    for (const client of CLIENTS) {
      try {
        const info = await yt.getInfo(videoId, { client });
        if (info.playability_status?.status && info.playability_status.status !== 'OK') {
          throw new Error(info.playability_status.reason || info.playability_status.status);
        }
        const format = pickAudioFormat(info, quality);
        const streamUrl = await format.decipher(yt.session.player);
        if (!streamUrl) throw new Error('No audio URL');
        const entry = {
          url: streamUrl,
          mime: format.mime_type?.split(';')[0] ?? 'audio/mp4',
          expiresAt: Date.now() + STREAM_TTL_MS,
        };
        streamCache.set(cacheKey, entry);
        return entry;
      } catch (e) {
        lastErr = e;
        if (isBlockedError(e)) break;
      }
    }
  }
  throw lastErr ?? new Error('Could not resolve audio stream');
}

async function proxyStream(req, res, videoId, quality) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let entry;
    try {
      entry = await resolveAudio(videoId, quality);
    } catch (e) {
      return json(res, 502, { error: e instanceof Error ? e.message : 'Stream unavailable' });
    }

    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;
    headers['User-Agent'] = 'VENSIC/1.0';

    let upstream;
    try {
      upstream = await fetch(entry.url, { headers });
    } catch (e) {
      if (attempt === 0) {
        streamCache.delete(`${videoId}:${quality}`);
        continue;
      }
      return json(res, 502, { error: 'Upstream fetch failed' });
    }

    // Expired googlevideo URL: refresh once with a new session.
    if ((upstream.status === 403 || upstream.status === 410) && attempt === 0) {
      streamCache.delete(`${videoId}:${quality}`);
      resetSession();
      continue;
    }

    const forward = {};
    for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
      const v = upstream.headers.get(key);
      if (v) forward[key] = v;
    }
    if (!forward['content-type']) forward['content-type'] = entry.mime;
    if (!forward['accept-ranges']) forward['accept-ranges'] = 'bytes';
    forward['access-control-allow-origin'] = '*';
    forward['cache-control'] = 'no-store';

    res.writeHead(upstream.status, forward);
    if (!upstream.body) {
      res.end();
      return;
    }
    const nodeBody = Readable.fromWeb(upstream.body);
    nodeBody.on('error', () => res.destroy());
    nodeBody.pipe(res);
    req.on('close', () => nodeBody.destroy());
    return;
  }
}

/* ------------------------------ JioSaavn -------------------------------- */

const JIO_API = 'https://www.jiosaavn.com/api.php';
const JIO_HEADERS = {
  Accept: 'application/json',
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36',
  'Accept-Language': 'en-IN,en;q=0.9',
  'X-Forwarded-For': '49.36.0.1',
  'X-Real-IP': '49.36.0.1',
  Cookie: 'explicit_content=1',
};

function decodeEntities(s) {
  return String(s ?? '')
    .replace(/&quot;/g, '"')
    .replace(/&#039;|&#39;|&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function jioArtist(item) {
  const primary = item.more_info?.artistMap?.primary_artists;
  if (Array.isArray(primary) && primary.length) {
    const names = primary.map((a) => a?.name).filter(Boolean);
    if (names.length) return names.join(', ');
  }
  return item.more_info?.music || item.subtitle || 'Unknown artist';
}

async function jioFetch(params) {
  const url = new URL(JIO_API);
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, String(v));
  const res = await fetch(url, { headers: JIO_HEADERS });
  if (!res.ok) throw new Error(`JioSaavn HTTP ${res.status}`);
  return res.json();
}

async function handleJioSearch(url) {
  const query = (url.searchParams.get('q') ?? '').trim();
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit')) || 20, 1), 30);
  if (!query) return { tracks: [] };
  const data = await jioFetch({
    __call: 'search.getResults',
    _format: 'json',
    _marker: '0',
    api_version: '4',
    ctx: 'android',
    q: query,
    p: '1',
    n: String(limit),
  });
  const rows = Array.isArray(data?.results) ? data.results : [];
  const tracks = [];
  for (const raw of rows) {
    const id = String(raw?.id ?? '');
    if (!id || !raw?.title) continue;
    const image = String(raw.image ?? '')
      .replace(/150x150|50x50/g, '500x500')
      .replace(/^http:/, 'https:');
    tracks.push({
      id: `js:${id}`,
      title: decodeEntities(raw.title),
      artist: decodeEntities(jioArtist(raw)),
      artistHandle: '',
      artwork: image || null,
      duration: Number.parseInt(raw.more_info?.duration, 10) || 0,
      genre: 'JioSaavn',
      playCount: Number.parseInt(raw.play_count, 10) || 0,
      favoriteCount: 0,
      permalink: raw.perma_url ?? '',
      streamUrl: '',
      bpm: null,
      mood: null,
      gated: false,
    });
  }
  return { tracks };
}

function decryptJioUrl(encrypted) {
  if (!encrypted) return '';
  try {
    const input = Buffer.from(encrypted, 'base64');
    const des = new DES({ key: Buffer.from('38346591', 'utf8'), type: 'decrypt', padding: true });
    const chunks = [Buffer.from(des.update(input))];
    if (typeof des.final === 'function') chunks.push(Buffer.from(des.final()));
    return Buffer.concat(chunks).toString('utf8').replace(/\0+$/g, '').trim();
  } catch {
    return '';
  }
}

async function resolveJioStream(songId, quality) {
  const cacheKey = `js:${songId}:${quality}`;
  const cached = streamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const data = await jioFetch({
    __call: 'song.getDetails',
    _format: 'json',
    _marker: '0',
    api_version: '4',
    ctx: 'android',
    pids: songId,
  });
  const song =
    (Array.isArray(data?.songs) && data.songs[0]) ||
    data?.[songId] ||
    Object.values(data ?? {}).find((v) => v && typeof v === 'object');
  if (!song) throw new Error('JioSaavn track not found');

  let streamUrl = decryptJioUrl(song.more_info?.encrypted_media_url);
  if (!streamUrl) throw new Error('JioSaavn URL unavailable');
  // 320 kbps exists only when the catalogue says so; Low stays on the smaller file.
  if (quality !== 'low' && String(song.more_info?.['320kbps']).toLowerCase() === 'true') {
    streamUrl = streamUrl.replace(/_(48|96|160|320)\.(mp4|aac|mp3)(?=[?#]|$)/i, '_320.$2');
  }
  const entry = {
    url: streamUrl,
    mime: /mpeg|mp3/i.test(streamUrl) ? 'audio/mpeg' : 'audio/mp4',
    expiresAt: Date.now() + STREAM_TTL_MS,
  };
  streamCache.set(cacheKey, entry);
  return entry;
}

/* ------------------------------- Addons --------------------------------- */

/**
 * BitChord addon auth (protocol v1), using the desktop check-in:
 *   GET  {auth}/v1/challenge  -> challenge + serverTime
 *   POST {auth}/v1/attest-desktop {challenge, publicKey, signature} -> {token, expiresAt}
 * Each addon request then carries X-BitChord-Token and X-BitChord-Proof, where
 * the proof is an ECDSA P-256 signature over the addon hostname, timestamp and
 * SHA-256 of the token.
 */
const ADDON_AUTH_URL = process.env.VENSIC_ADDON_AUTH_URL ?? 'https://bitchord-auth.kushagrasingh.in';
const AUTH_TOKEN_HEADER = 'X-BitChord-Token';
const AUTH_PROOF_HEADER = 'X-BitChord-Proof';
const PROOF_CONTEXT = 'bitchord-addon-proof/v1';
const DESKTOP_CONTEXT = 'bitchord-desktop-attest/v1';
const TOKEN_REFRESH_BEFORE_MS = 5 * 60 * 1000;
const PROOF_REUSE_MS = 30 * 1000;
const AUTH_REFUSED_BACKOFF_MS = 15 * 60 * 1000;
const AUTH_TRANSIENT_BACKOFF_MS = 30 * 1000;

let addonAuthSession = null; // { token, expiresAtMs, key, tokenHash }
let addonAuthClockOffset = 0;
let addonAuthRefusal = null; // { message, untilMs }
let addonAuthInFlight = null;
const addonProofs = new Map();
const addonManifestAuth = new Map(); // base -> { value, expiresAt }

const b64url = (bytes) => Buffer.from(bytes).toString('base64url');
const sha256 = (text) => crypto.createHash('sha256').update(text).digest();

function addonAuthError(code) {
  const message =
    code === 'stale_proof'
      ? 'Addon menolak: jam server salah (stale_proof)'
      : code === 'unavailable'
        ? 'Addon tidak bisa memeriksa verifikasi BitChord sekarang (unavailable)'
        : `Addon tidak menerima verifikasi BitChord${code ? ` (${code})` : ''}`;
  const err = new Error(message);
  err.addonAuthCode = code ?? 'rejected';
  return err;
}

async function addonAuthService(path, init) {
  const res = await fetch(`${ADDON_AUTH_URL}${path}`, {
    ...init,
    headers: {
      Accept: 'application/json',
      ...(init?.body ? { 'Content-Type': 'application/json' } : {}),
    },
    signal: AbortSignal.timeout(20_000),
  });
  const text = await res.text();
  if (res.ok) return JSON.parse(text);
  if (res.status === 429 || res.status >= 500) {
    const err = new Error(`auth service HTTP ${res.status}`);
    err.transient = true;
    throw err;
  }
  let body = {};
  try {
    body = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  const err = new Error(`BitChord tidak bisa memverifikasi server ini: ${body.message || `HTTP ${res.status}`}`);
  err.refused = true;
  throw err;
}

async function attestAddonAuth() {
  const started = Date.now();
  const challenge = await addonAuthService('/v1/challenge');
  addonAuthClockOffset = challenge.serverTime - (started + Date.now()) / 2;
  const { privateKey, publicKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const { kty, crv, x, y } = publicKey.export({ format: 'jwk' });
  const signature = crypto.sign('sha256', Buffer.from(`${DESKTOP_CONTEXT}\n${challenge.challenge}`), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  const answer = await addonAuthService('/v1/attest-desktop', {
    method: 'POST',
    body: JSON.stringify({
      challenge: challenge.challenge,
      publicKey: { kty, crv, x, y },
      signature: b64url(signature),
      platform: process.platform,
      version: '1.0.0',
    }),
  });
  if (!answer?.token || !answer?.expiresAt) throw new Error('Jawaban verifikasi BitChord tidak lengkap');
  log(`addon auth: terverifikasi sampai ${new Date(answer.expiresAt).toISOString()}`);
  return {
    token: answer.token,
    expiresAtMs: answer.expiresAt,
    key: privateKey,
    tokenHash: b64url(sha256(answer.token)),
  };
}

function usableAddonSession(rejectedToken) {
  const s = addonAuthSession;
  if (!s) return null;
  if (rejectedToken && s.token === rejectedToken) return null;
  if (s.expiresAtMs - TOKEN_REFRESH_BEFORE_MS <= Date.now()) return null;
  return s;
}

async function currentAddonSession(rejectedToken) {
  const held = usableAddonSession(rejectedToken);
  if (held) return held;
  if (!addonAuthInFlight) {
    addonAuthInFlight = (async () => {
      try {
        const again = usableAddonSession(rejectedToken);
        if (again) return again;
        if (addonAuthRefusal && addonAuthRefusal.untilMs > Date.now()) {
          const err = new Error(addonAuthRefusal.message);
          err.addonAuthCode = 'refused';
          throw err;
        }
        let fresh;
        try {
          fresh = await attestAddonAuth();
        } catch (e) {
          const transient = !e?.refused;
          const message = transient
            ? 'Tidak bisa menghubungi layanan verifikasi addon BitChord'
            : e.message || 'Verifikasi BitChord ditolak';
          addonAuthRefusal = {
            message,
            untilMs: Date.now() + (transient ? AUTH_TRANSIENT_BACKOFF_MS : AUTH_REFUSED_BACKOFF_MS),
          };
          const err = new Error(message);
          err.addonAuthCode = transient ? 'unavailable' : 'refused';
          throw err;
        }
        addonAuthRefusal = null;
        addonAuthSession = fresh;
        addonProofs.clear();
        return fresh;
      } finally {
        addonAuthInFlight = null;
      }
    })();
  }
  return addonAuthInFlight;
}

function normalizeAddonHost(host) {
  return String(host)
    .trim()
    .toLowerCase()
    .replace(/^\[|\]$/g, '')
    .replace(/:\d+$/, '')
    .replace(/\.$/, '');
}

function addonProof(session, host) {
  const cacheKey = `${host}|${session.tokenHash}`;
  const now = Date.now();
  const cached = addonProofs.get(cacheKey);
  if (cached && now - cached.madeAt < PROOF_REUSE_MS) return cached.header;
  const timestamp = Math.round(now + addonAuthClockOffset);
  const message = `${PROOF_CONTEXT}\n${host}\n${timestamp}\n${session.tokenHash}`;
  const signature = crypto.sign('sha256', Buffer.from(message), {
    key: session.key,
    dsaEncoding: 'ieee-p1363',
  });
  const header = `v1.${timestamp}.${b64url(signature)}`;
  if (addonProofs.size > 64) addonProofs.clear();
  addonProofs.set(cacheKey, { madeAt: now, header });
  return header;
}

async function addonAuthHeaders(target, rejectedToken) {
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname);
  if (target.protocol !== 'https:' && !loopback) {
    throw addonAuthError('insecure');
  }
  const session = await currentAddonSession(rejectedToken);
  return {
    [AUTH_TOKEN_HEADER]: session.token,
    [AUTH_PROOF_HEADER]: addonProof(session, normalizeAddonHost(target.hostname)),
  };
}

/** TRUE when the addon manifest declares bitchordAuth. Cached briefly. */
async function addonNeedsAuth(base) {
  const cached = addonManifestAuth.get(base);
  if (cached && cached.expiresAt > Date.now()) return cached.value;
  try {
    const res = await fetch(`${base}/manifest.json`, {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(15_000),
    });
    if (res.ok) {
      const manifest = await res.json();
      const value = manifest?.bitchordAuth === true;
      addonManifestAuth.set(base, { value, expiresAt: Date.now() + 5 * 60 * 1000 });
      return value;
    }
  } catch {
    /* fall through: try without auth */
  }
  return false;
}

/** One addon GET that answers a 401 WWW-Authenticate: BitChord with auth headers. */
async function addonFetch(url, { auth = false, timeoutMs = 45_000 } = {}) {
  const target = new URL(url);
  let authNeeded = auth;
  let authRetries = 0;
  let rejected = null;
  for (;;) {
    const headers = { Accept: 'application/json', 'User-Agent': 'VENSIC/1.0 (BitChord addon client)' };
    let sentToken = null;
    if (authNeeded) {
      Object.assign(headers, await addonAuthHeaders(target, rejected));
      sentToken = headers[AUTH_TOKEN_HEADER] ?? null;
    }
    const res = await fetch(target, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(timeoutMs),
    });
    const challenge = res.status === 401 ? res.headers.get('www-authenticate') : null;
    if (challenge && /^\s*BitChord/i.test(challenge)) {
      const code = /error="([^"]*)"/.exec(challenge)?.[1] ?? null;
      await res.body?.cancel().catch(() => {});
      if (authRetries >= 2) throw addonAuthError(code);
      if (!authNeeded) authNeeded = true;
      else if (code === 'expired' || code === 'invalid_token') rejected = sentToken;
      else throw addonAuthError(code);
      authRetries += 1;
      continue;
    }
    return res;
  }
}

function addonQuality(raw) {
  const q = normalizeQuality(raw);
  if (q === 'low') return 'LOW';
  if (q === 'lossless') return 'LOSSLESS';
  return 'HIGH';
}

function normalizeBase(raw) {
  try {
    const u = new URL(String(raw ?? '').trim());
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
    return u.toString().replace(/\/manifest\.json\/?$/i, '').replace(/\/+$/, '');
  } catch {
    return null;
  }
}

function mimeFromFormat(raw) {
  const s = String(raw ?? '').toLowerCase();
  if (s.includes('flac')) return 'audio/flac';
  if (s.includes('mp4') || s.includes('m4a') || s.includes('aac')) return 'audio/mp4';
  if (s.includes('mp3') || s.includes('mpeg')) return 'audio/mpeg';
  if (s.includes('wav')) return 'audio/wav';
  if (s.includes('ogg') || s.includes('opus')) return 'audio/ogg';
  return undefined;
}

async function resolveAddonStream(base, trackId, quality) {
  const cacheKey = `addon:${base}:${trackId}:${quality}`;
  const cached = streamCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached;

  const url = new URL(`${base}/stream/${encodeURIComponent(trackId)}`);
  url.searchParams.set('quality', addonQuality(quality));
  const res = await addonFetch(url.toString(), { auth: await addonNeedsAuth(base) });
  if (!res.ok) throw new Error(`Addon stream HTTP ${res.status}`);
  const data = await res.json();
  if (!data?.url) throw new Error(data?.error || 'Addon returned no stream URL');
  const entry = {
    url: String(data.url),
    mime:
      data.mimeType ||
      mimeFromFormat(data.format ?? data.codec ?? data.container ?? data.audioFormat ?? '') ||
      undefined,
    expiresAt: Date.now() + STREAM_TTL_MS,
  };
  streamCache.set(cacheKey, entry);
  return entry;
}

/** Shared Range proxy for JioSaavn and addon sources. */
async function proxyCached(req, res, cacheKey, resolve) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let entry;
    try {
      entry = await resolve();
    } catch (e) {
      return json(res, 502, {
        error: e instanceof Error ? e.message : 'Stream unavailable',
        code: e?.addonAuthCode,
      });
    }
    const headers = {};
    if (req.headers.range) headers.Range = req.headers.range;
    headers['User-Agent'] = 'VENSIC/1.0';
    let upstream;
    try {
      upstream = await fetch(entry.url, { headers });
    } catch {
      if (attempt === 0) {
        streamCache.delete(cacheKey);
        continue;
      }
      return json(res, 502, { error: 'Upstream fetch failed' });
    }
    if ((upstream.status === 403 || upstream.status === 410) && attempt === 0) {
      streamCache.delete(cacheKey);
      continue;
    }
    const forward = {};
    for (const key of ['content-type', 'content-length', 'content-range', 'accept-ranges', 'last-modified', 'etag']) {
      const v = upstream.headers.get(key);
      if (v) forward[key] = v;
    }
    // Prefer the addon's declared mime type: some CDNs answer FLAC with audio/mpeg.
    if (entry.mime) forward['content-type'] = entry.mime;
    else if (!forward['content-type']) forward['content-type'] = 'audio/mp4';
    if (!forward['accept-ranges']) forward['accept-ranges'] = 'bytes';
    forward['access-control-allow-origin'] = '*';
    forward['cache-control'] = 'no-store';
    res.writeHead(upstream.status, forward);
    if (!upstream.body) {
      res.end();
      return;
    }
    const nodeBody = Readable.fromWeb(upstream.body);
    nodeBody.on('error', () => res.destroy());
    nodeBody.pipe(res);
    req.on('close', () => nodeBody.destroy());
    return;
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Range, Content-Type',
        'Access-Control-Allow-Methods': 'GET, OPTIONS',
      });
      res.end();
      return;
    }
    if (req.method !== 'GET') {
      json(res, 405, { error: 'Method not allowed' });
      return;
    }

    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);

    if (url.pathname === '/healthz') {
      json(res, 200, { ok: true });
      return;
    }

    if (url.pathname === '/api/search') {
      const result = await handleSearch(url);
      const origin = `http://${req.headers.host ?? `127.0.0.1:${PORT}`}`;
      result.tracks = result.tracks.map((t) => ({
        ...t,
        streamUrl: `${origin}/api/stream/${t.id.replace(/^yt:/, '')}`,
      }));
      json(res, 200, result);
      return;
    }

    const streamMatch = url.pathname.match(/^\/api\/stream\/([^/]+)$/);
    if (streamMatch) {
      const videoId = normalizeVideoId(decodeURIComponent(streamMatch[1]));
      if (!videoId) {
        json(res, 400, { error: 'Invalid video id' });
        return;
      }
      const quality = normalizeQuality(url.searchParams.get('q'));
      await proxyStream(req, res, videoId, quality);
      return;
    }

    if (url.pathname === '/api/jiosaavn/search') {
      const result = await handleJioSearch(url);
      const origin = `http://${req.headers.host ?? `127.0.0.1:${PORT}`}`;
      result.tracks = result.tracks.map((t) => ({
        ...t,
        streamUrl: `${origin}/api/jiosaavn/stream/${encodeURIComponent(t.id.replace(/^js:/, ''))}`,
      }));
      json(res, 200, result);
      return;
    }

    const jioMatch = url.pathname.match(/^\/api\/jiosaavn\/stream\/([^/]+)$/);
    if (jioMatch) {
      const songId = decodeURIComponent(jioMatch[1]);
      if (!/^[a-zA-Z0-9_-]+$/.test(songId)) {
        json(res, 400, { error: 'Invalid song id' });
        return;
      }
      const quality = normalizeQuality(url.searchParams.get('q'));
      await proxyCached(req, res, `js:${songId}:${quality}`, () =>
        resolveJioStream(songId, quality),
      );
      return;
    }

    if (url.pathname === '/api/addon/search') {
      const base = normalizeBase(url.searchParams.get('base'));
      const query = (url.searchParams.get('q') ?? '').trim();
      if (!base) {
        json(res, 400, { error: 'Missing or invalid addon base' });
        return;
      }
      if (!query) {
        json(res, 200, { tracks: [] });
        return;
      }
      try {
        const quality = addonQuality(url.searchParams.get('quality') ?? 'high');
        const target = new URL(`${base}/search`);
        target.searchParams.set('q', query);
        target.searchParams.set('quality', quality);
        const upstream = await addonFetch(target.toString(), { auth: await addonNeedsAuth(base) });
        if (!upstream.ok) {
          json(res, 502, { error: `Addon search HTTP ${upstream.status}` });
          return;
        }
        const data = await upstream.json();
        json(res, 200, { tracks: Array.isArray(data?.tracks) ? data.tracks : [] });
      } catch (e) {
        json(res, 502, {
          error: e instanceof Error ? e.message : 'Addon search failed',
          code: e?.addonAuthCode,
        });
      }
      return;
    }

    if (url.pathname === '/api/addon/stream') {
      const base = normalizeBase(url.searchParams.get('base'));
      const trackId = url.searchParams.get('id') ?? '';
      if (!base || !trackId) {
        json(res, 400, { error: 'Missing addon base or track id' });
        return;
      }
      const quality = normalizeQuality(url.searchParams.get('q'));
      try {
        await proxyCached(req, res, `addon:${base}:${trackId}:${quality}`, () =>
          resolveAddonStream(base, trackId, quality),
        );
      } catch (e) {
        if (!res.headersSent) {
          json(res, 502, {
            error: e instanceof Error ? e.message : 'Addon stream failed',
            code: e?.addonAuthCode,
          });
        }
      }
      return;
    }

    json(res, 404, { error: 'Not found' });
  } catch (e) {
    if (!res.headersSent) {
      json(res, 500, { error: e instanceof Error ? e.message : 'Server error' });
    } else {
      res.destroy();
    }
  }
});

server.listen(PORT, HOST, () => {
  log(`VENSIC YouTube Music backend on http://${HOST}:${PORT}`);
});

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));
