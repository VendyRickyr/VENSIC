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
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Innertube } from 'youtubei.js';
import desPkg from 'des.js';

const { DES } = desPkg;

// Managed hosts (Render, Railway, Fly, Heroku) inject PORT and need 0.0.0.0.
const PORT = Number(process.env.PORT ?? process.env.VENSIC_PORT ?? 8787);
const HOST = process.env.VENSIC_HOST ?? (process.env.PORT ? '0.0.0.0' : '127.0.0.1');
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

/* ------------------------- YouTube Music session ------------------------- */

function parseCookieMap(cookie) {
  const map = new Map();
  for (const part of String(cookie ?? '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) map.set(part.slice(0, i).trim(), part.slice(i + 1).trim());
  }
  return map;
}

function makeSapisidHash(cookie) {
  const map = parseCookieMap(cookie);
  const sapisid = map.get('SAPISID') || map.get('__Secure-3PAPISID') || map.get('__Secure-1PAPISID');
  if (!sapisid) return null;
  const ts = Math.floor(Date.now() / 1000);
  const hash = crypto.createHash('sha1').update(`${ts} ${sapisid} https://music.youtube.com`).digest('hex');
  return `SAPISIDHASH ${ts}_${hash}`;
}

function ytmFetch(cookie, visitorData) {
  return async (input, init = {}) => {
    const headers = new Headers(init.headers || {});
    if (cookie) headers.set('Cookie', cookie);
    const auth = makeSapisidHash(cookie);
    if (auth) headers.set('Authorization', auth);
    headers.set('Origin', 'https://music.youtube.com');
    headers.set('Referer', 'https://music.youtube.com/');
    if (visitorData) headers.set('X-Goog-Visitor-Id', visitorData);
    headers.set('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36');
    return fetch(input, { ...init, headers });
  };
}

const ytmSessionCache = new Map();

async function getYtmSession(cookie, visitorData) {
  const key = crypto.createHash('sha256').update(String(cookie ?? '')).digest('hex');
  const cached = ytmSessionCache.get(key);
  if (cached && cached.expiresAt > Date.now()) return cached.yt;
  const yt = await Innertube.create({
    cookie,
    visitor_data: visitorData || undefined,
    client_type: 'WEB_REMIX',
    retrieve_player: true,
    fetch: ytmFetch(cookie, visitorData),
  });
  ytmSessionCache.set(key, { yt, expiresAt: Date.now() + 30 * 60 * 1000 });
  return yt;
}

function ytmPlainText(x) {
  if (x == null) return '';
  if (typeof x === 'string') return x;
  if (Array.isArray(x)) return x.map(ytmPlainText).join('');
  if (typeof x === 'object') {
    if (Array.isArray(x.runs)) return x.runs.map((r) => r?.text ?? '').join('');
    if (typeof x.simpleText === 'string') return x.simpleText;
    if (x.content != null) return ytmPlainText(x.content);
    if (x.text != null) return ytmPlainText(x.text);
  }
  return '';
}

function ytmWalk(node, fn, seen = new Set()) {
  if (!node || typeof node !== 'object' || seen.has(node)) return;
  seen.add(node);
  fn(node);
  if (Array.isArray(node)) {
    for (const v of node) ytmWalk(v, fn, seen);
  } else {
    for (const k of Object.keys(node)) ytmWalk(node[k], fn, seen);
  }
}

function ytmExtract(data) {
  const tracks = new Map();
  const playlists = new Map();
  const artists = new Map();
  ytmWalk(data, (o) => {
    // Tracks (songs, videos, playlist rows).
    const vid = typeof o.videoId === 'string' ? o.videoId : null;
    if (vid && /^[a-zA-Z0-9_-]{6,20}$/.test(vid)) {
      const flex = Array.isArray(o.flexColumns) ? o.flexColumns : [];
      const flexText = (i) => ytmPlainText(flex[i]?.musicResponsiveListItemFlexColumnRenderer?.text);
      const title = ytmPlainText(o.title) || flexText(0);
      if (title) {
        const artist =
          ytmPlainText(o.shortBylineText) ||
          ytmPlainText(o.longBylineText) ||
          ytmPlainText(o.ownerText) ||
          flexText(1) ||
          'Unknown artist';
        const durationText = ytmPlainText(o.lengthText) || flexText(Math.max(0, flex.length - 1));
        const thumbs = o.thumbnail?.thumbnails || o.thumbnail?.thumbnails || [];
        const artwork =
          thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${vid}/hqdefault.jpg`;
        if (!tracks.has(vid)) {
          tracks.set(vid, {
            id: `yt:${vid}`,
            title,
            artist,
            artistHandle: '',
            artwork,
            duration: parseDuration(durationText),
            genre: 'YouTube Music',
            playCount: 0,
            favoriteCount: 0,
            permalink: `https://music.youtube.com/watch?v=${vid}`,
            streamUrl: '',
            bpm: null,
            mood: null,
            gated: false,
          });
        }
      }
    }
    // Playlists.
    const browseId = o.navigationEndpoint?.browseEndpoint?.browseId || o.browseId;
    const plTitle = ytmPlainText(o.title) || ytmPlainText(o.musicTwoRowItemRenderer?.title);
    if (typeof browseId === 'string' && browseId.startsWith('VL') && plTitle) {
      const id = browseId.slice(2);
      if (!playlists.has(id)) {
        const thumbs = o.thumbnail?.thumbnails || o.thumbnailRenderer?.musicThumbnailRenderer?.thumbnail?.thumbnails || [];
        playlists.set(id, { id, title: plTitle, subtitle: '', artwork: thumbs[thumbs.length - 1]?.url || null });
      }
    }
    // Artists.
    if (typeof browseId === 'string' && /^UC[a-zA-Z0-9_-]{10,}$/.test(browseId) && plTitle) {
      if (!artists.has(browseId)) {
        const thumbs = o.thumbnail?.thumbnails || [];
        artists.set(browseId, { id: browseId, name: plTitle, artwork: thumbs[thumbs.length - 1]?.url || null });
      }
    }
  });
  return { tracks: [...tracks.values()], playlists: [...playlists.values()], artists: [...artists.values()] };
}

async function ytmAccountProfile(yt) {
  const items = await yt.account.getInfo(true);
  const item = items.find((i) => i.is_selected) || items[0];
  if (!item) throw new Error('LOGIN_REQUIRED');
  const name = ytmPlainText(item.account_name) || 'Akun YouTube Music';
  const byline = ytmPlainText(item.account_byline);
  const handle = ytmPlainText(item.channel_handle).replace(/^@/, '');
  const photos = item.account_photo || [];
  const photoURL = photos[photos.length - 1]?.url || photos[0]?.url || null;
  return {
    name,
    username: handle || byline.replace(/^@/, '') || name,
    email: byline.includes('@') ? byline : '',
    photoURL,
  };
}

async function ytmBrowse(yt, browseId) {
  const res = await yt.actions.execute('/browse', { browseId, parse: false });
  return res?.data ?? res;
}

function isYtmAuthError(e) {
  return /login[_ ]required|not logged in|sign in|401|403|unauthorized|invalid credentials/i.test(
    e instanceof Error ? e.message : String(e),
  );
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

function publicOrigin(req) {
  const proto =
    String(req.headers['x-forwarded-proto'] ?? '').split(',')[0].trim() ||
    (req.socket.encrypted ? 'https' : 'http');
  const host =
    String(req.headers['x-forwarded-host'] ?? '').split(',')[0].trim() ||
    req.headers.host ||
    `127.0.0.1:${PORT}`;
  return `${proto}://${host}`;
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

const STREAM_CHUNK = 400_000;

/**
 * googlevideo rejects open-ended or very large Range requests (403). Fetch the
 * upstream audio in bounded chunks and feed them to the client in order, so the
 * browser can use a plain `Range: bytes=0-` request or no Range at all.
 */
async function proxyStream(req, res, videoId, quality) {
  let entry;
  try {
    entry = await resolveAudio(videoId, quality);
  } catch (e) {
    return json(res, 502, { error: e instanceof Error ? e.message : 'Stream unavailable' });
  }
  const ua = { 'User-Agent': 'VENSIC/1.0' };
  // Probe the total size with a tiny bounded request.
  let probe;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      probe = await fetch(entry.url, { headers: { ...ua, Range: 'bytes=0-0' } });
    } catch {
      probe = null;
    }
    if (probe && (probe.status === 403 || probe.status === 410) && attempt === 0) {
      streamCache.delete(`${videoId}:${quality}`);
      resetSession();
      try {
        entry = await resolveAudio(videoId, quality);
      } catch (e) {
        return json(res, 502, { error: e instanceof Error ? e.message : 'Stream unavailable' });
      }
      continue;
    }
    break;
  }
  if (!probe || !probe.ok) {
    return json(res, 502, { error: 'Upstream fetch failed' });
  }
  const total = Number(/\/(\d+)$/.exec(probe.headers.get('content-range') || '')?.[1] || 0);
  try {
    await probe.body?.cancel();
  } catch {
    /* ignore */
  }
  if (!total) {
    return json(res, 502, { error: 'Upstream size unknown' });
  }

  let start = 0;
  let end = total - 1;
  let partial = false;
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (m && (m[1] !== '' || m[2] !== '')) {
    if (m[1] === '') {
      // Suffix range: last N bytes.
      const n = Math.min(Number(m[2]) || 0, total);
      start = total - n;
    } else {
      start = Number(m[1]);
      end = m[2] !== '' ? Math.min(Number(m[2]), total - 1) : total - 1;
    }
    partial = true;
  }
  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || start > end || start >= total) {
    res.writeHead(416, { 'Content-Range': `bytes */${total}`, 'Access-Control-Allow-Origin': '*' });
    res.end();
    return;
  }

  const forward = {
    'Content-Type': entry.mime,
    'Content-Length': String(end - start + 1),
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
  };
  if (partial) forward['Content-Range'] = `bytes ${start}-${end}/${total}`;
  res.writeHead(partial ? 206 : 200, forward);

  let closed = false;
  res.on('close', () => {
    if (!res.writableEnded) closed = true;
  });
  req.on('aborted', () => {
    closed = true;
  });
  for (let pos = start; pos <= end && !closed; pos += STREAM_CHUNK) {
    const chunkEnd = Math.min(end, pos + STREAM_CHUNK - 1);
    let buf = null;
    for (let attempt = 0; attempt < 2 && !closed && !buf; attempt += 1) {
      try {
        const r = await fetch(entry.url, { headers: { ...ua, Range: `bytes=${pos}-${chunkEnd}` } });
        if (r.ok) {
          buf = Buffer.from(await r.arrayBuffer());
          break;
        }
        try {
          await r.body?.cancel();
        } catch {
          /* ignore */
        }
        if ((r.status === 403 || r.status === 410) && attempt === 0) {
          streamCache.delete(`${videoId}:${quality}`);
          try {
            entry = await resolveAudio(videoId, quality);
          } catch {
            /* keep old entry for the second try */
          }
        }
      } catch {
        /* retry once */
      }
    }
    if (!buf) break;
    if (!res.write(buf)) {
      await new Promise((resolve) => res.once('drain', resolve));
    }
  }
  if (!res.writableEnded) res.end();
}

/* ------------------------------- Video ---------------------------------- */

/** videoId -> { url, mime, expiresAt } */
const videoCache = new Map();

function pickVideoFormat(info) {
  const muxed = info.streaming_data?.formats?.filter((f) => f.has_video && f.has_audio) ?? [];
  const mp4 = muxed.filter((f) => /mp4/i.test(f.mime_type ?? ''));
  const pool = mp4.length ? mp4 : muxed;
  if (pool.length > 0) {
    const sorted = [...pool].sort((a, b) => (a.bitrate ?? 0) - (b.bitrate ?? 0));
    // Smallest muxed MP4 (~360p) keeps the mini player light.
    return sorted[0];
  }
  const adaptive = info.streaming_data?.adaptive_formats?.filter((f) => f.has_video && !f.has_audio) ?? [];
  const am4 = adaptive.filter((f) => /mp4/i.test(f.mime_type ?? ''));
  const apool = am4.length ? am4 : adaptive;
  if (apool.length === 0) throw new Error('No video formats');
  return [...apool].sort((a, b) => (a.bitrate ?? 0) - (b.bitrate ?? 0))[0];
}

async function resolveVideo(videoId) {
  const cached = videoCache.get(videoId);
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
        const format = pickVideoFormat(info);
        const streamUrl = await format.decipher(yt.session.player);
        if (!streamUrl) throw new Error('No video URL');
        const entry = {
          url: streamUrl,
          mime: format.mime_type?.split(';')[0] ?? 'video/mp4',
          expiresAt: Date.now() + STREAM_TTL_MS,
        };
        videoCache.set(videoId, entry);
        return entry;
      } catch (e) {
        lastErr = e;
        if (isBlockedError(e)) break;
      }
    }
  }
  throw lastErr ?? new Error('Could not resolve video stream');
}

const FALLBACK_VIDEO = path.join(path.dirname(fileURLToPath(import.meta.url)), 'assets', 'fallback-video.mp4');
let fallbackVideoCache = null;

/** Original VENSIC visual used when the upstream music video is unavailable. */
function serveFallbackVideo(req, res) {
  try {
    if (!fallbackVideoCache) fallbackVideoCache = fs.readFileSync(FALLBACK_VIDEO);
  } catch {
    return false;
  }
  const buf = fallbackVideoCache;
  const headers = {
    'Content-Type': 'video/mp4',
    'Accept-Ranges': 'bytes',
    'Access-Control-Allow-Origin': '*',
    'Cache-Control': 'no-store',
    'X-Vensic-Video-Source': 'fallback',
  };
  const range = req.headers.range;
  if (range) {
    const m = /bytes=(\d*)-(\d*)/.exec(range);
    const start = m && m[1] ? Number(m[1]) : 0;
    const end = m && m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
    if (Number.isNaN(start) || start > end) {
      res.writeHead(416, { ...headers, 'Content-Range': `bytes */${buf.length}` });
      res.end();
      return true;
    }
    res.writeHead(206, {
      ...headers,
      'Content-Range': `bytes ${start}-${end}/${buf.length}`,
      'Content-Length': end - start + 1,
    });
    res.end(buf.subarray(start, end + 1));
    return true;
  }
  res.writeHead(200, { ...headers, 'Content-Length': buf.length });
  res.end(buf);
  return true;
}

async function proxyVideo(req, res, videoId) {
  let entry;
  try {
    entry = await resolveVideo(videoId);
  } catch {
    return false;
  }
  const clientRange = req.headers.range || '';
  const headers = {
    'User-Agent': 'VENSIC/1.0',
    Range: clientRange && !/^bytes=0-$/.test(clientRange) ? clientRange : 'bytes=0-999999999',
  };
  let upstream;
  try {
    upstream = await fetch(entry.url, { headers });
  } catch {
    videoCache.delete(videoId);
    return false;
  }
  if ((upstream.status === 403 || upstream.status === 410)) {
    videoCache.delete(videoId);
    resetSession();
    return false;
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
  let status = upstream.status;
  if (!req.headers.range && status === 206) {
    const total = /\/(\d+)$/.exec(forward['content-range'] || '')?.[1];
    delete forward['content-range'];
    if (total) forward['content-length'] = total;
    status = 200;
  }
  res.writeHead(status, forward);
  if (!upstream.body) {
    res.end();
    return true;
  }
  const nodeBody = Readable.fromWeb(upstream.body);
  nodeBody.on('error', () => res.destroy());
  nodeBody.pipe(res);
  req.on('close', () => nodeBody.destroy());
  return true;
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

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > 128 * 1024) {
        reject(new Error('Body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch {
        reject(new Error('Invalid JSON'));
      }
    });
    req.on('error', reject);
  });
}

async function handleSpotifyToken(req, res) {
  // Public-client PKCE token proxy. The client secret is never used or stored.
  let body;
  try {
    body = await readJson(req);
  } catch {
    json(res, 400, { error: 'Invalid JSON' });
    return;
  }
  const grant = typeof body.grant_type === 'string' ? body.grant_type : '';
  const clientId = typeof body.client_id === 'string' ? body.client_id.trim() : '';
  if (!clientId) {
    json(res, 400, { error: 'invalid_request', error_description: 'client_id required' });
    return;
  }
  const params = new URLSearchParams();
  params.set('client_id', clientId);
  params.set('grant_type', grant);
  if (grant === 'authorization_code') {
    if (typeof body.code !== 'string' || typeof body.code_verifier !== 'string' || typeof body.redirect_uri !== 'string') {
      json(res, 400, { error: 'invalid_request', error_description: 'code, code_verifier, redirect_uri required' });
      return;
    }
    params.set('code', body.code);
    params.set('code_verifier', body.code_verifier);
    params.set('redirect_uri', body.redirect_uri);
  } else if (grant === 'refresh_token') {
    if (typeof body.refresh_token !== 'string') {
      json(res, 400, { error: 'invalid_request', error_description: 'refresh_token required' });
      return;
    }
    params.set('refresh_token', body.refresh_token);
  } else {
    json(res, 400, { error: 'unsupported_grant_type' });
    return;
  }
  try {
    const upstream = await fetch('https://accounts.spotify.com/api/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
      body: params.toString(),
    });
    const text = await upstream.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      json(res, 502, { error: 'invalid_response' });
      return;
    }
    // Never log token responses.
    res.writeHead(upstream.status, {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store',
      'Access-Control-Allow-Origin': '*',
    });
    res.end(JSON.stringify(data));
  } catch {
    json(res, 502, { error: 'spotify_unreachable' });
  }
}

const spotifyAppTokens = new Map();

async function getSpotifyAppToken(clientIdBody) {
  const clientId = String(clientIdBody || process.env.SPOTIFY_CLIENT_ID || '').trim();
  const clientSecret = String(process.env.SPOTIFY_CLIENT_SECRET || '').trim();
  if (!clientId || !clientSecret) {
    const err = new Error('spotify_not_configured');
    err.code = 'spotify_not_configured';
    throw err;
  }
  const cached = spotifyAppTokens.get(clientId);
  if (cached && Date.now() < cached.expiresAt - 60_000) return cached.token;
  const upstream = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/x-www-form-urlencoded',
      Authorization: `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString('base64')}`,
      Accept: 'application/json',
    },
    body: 'grant_type=client_credentials',
  });
  const data = await upstream.json().catch(() => null);
  if (!upstream.ok || !data?.access_token) {
    const err = new Error('spotify_auth_failed');
    err.code = 'spotify_auth_failed';
    throw err;
  }
  const token = String(data.access_token);
  spotifyAppTokens.set(clientId, {
    token,
    expiresAt: Date.now() + (Number(data.expires_in) || 3600) * 1000,
  });
  return token;
}

async function handleSpotifyPublicPlaylist(req, res) {
  // Reads a public playlist with app-only credentials (no user account).
  let body;
  try {
    body = await readJson(req);
  } catch {
    json(res, 400, { error: 'invalid_json' });
    return;
  }
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!/^[A-Za-z0-9]{22}$/.test(id)) {
    json(res, 400, { error: 'invalid_playlist_id', error_description: 'ID playlist Spotify tidak valid.' });
    return;
  }
  let token;
  try {
    token = await getSpotifyAppToken(body.clientId);
  } catch (e) {
    if (e?.code === 'spotify_not_configured') {
      json(res, 503, {
        error: 'spotify_not_configured',
        error_description: 'Impor playlist publik belum dikonfigurasi di server (SPOTIFY_CLIENT_SECRET).',
      });
      return;
    }
    json(res, 502, { error: 'spotify_auth_failed', error_description: 'Gagal mendapat akses Spotify.' });
    return;
  }
  const apiGet = (url) =>
    fetch(url, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  try {
    const metaRes = await apiGet(`https://api.spotify.com/v1/playlists/${id}`);
    if (metaRes.status === 404) {
      json(res, 404, { error: 'not_found', error_description: 'Playlist tidak ditemukan atau bukan playlist publik.' });
      return;
    }
    if (!metaRes.ok) {
      json(res, 502, { error: 'spotify_error', error_description: 'Spotify menolak permintaan playlist.' });
      return;
    }
    const playlist = await metaRes.json();
    const tracks = [];
    let next = `https://api.spotify.com/v1/playlists/${id}/items?limit=100`;
    let guard = 0;
    while (next && guard < 50) {
      let pageRes = await apiGet(next);
      if ((pageRes.status === 403 || pageRes.status === 404) && guard === 0) {
        next = `https://api.spotify.com/v1/playlists/${id}/tracks?limit=100`;
        pageRes = await apiGet(next);
      }
      if (!pageRes.ok) {
        json(res, 502, { error: 'spotify_error', error_description: 'Spotify menolak permintaan lagu playlist.' });
        return;
      }
      const page = await pageRes.json().catch(() => null);
      if (!page) break;
      if (Array.isArray(page.items)) tracks.push(...page.items);
      next = page.next ? String(page.next) : null;
      guard += 1;
    }
    json(res, 200, { playlist, tracks });
  } catch {
    json(res, 502, { error: 'spotify_unreachable', error_description: 'Tidak dapat menghubungi Spotify.' });
  }
}

async function handleSpotifyPublicTrack(req, res) {
  // Reads one public track with app-only credentials (no user account).
  let body;
  try {
    body = await readJson(req);
  } catch {
    json(res, 400, { error: 'invalid_json' });
    return;
  }
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!/^[A-Za-z0-9]{22}$/.test(id)) {
    json(res, 400, { error: 'invalid_track_id', error_description: 'ID lagu Spotify tidak valid.' });
    return;
  }
  let token;
  try {
    token = await getSpotifyAppToken(body.clientId);
  } catch (e) {
    if (e?.code === 'spotify_not_configured') {
      json(res, 503, {
        error: 'spotify_not_configured',
        error_description: 'Membuka tautan lagu Spotify belum dikonfigurasi di server (SPOTIFY_CLIENT_SECRET).',
      });
      return;
    }
    json(res, 502, { error: 'spotify_auth_failed', error_description: 'Gagal mendapat akses Spotify.' });
    return;
  }
  try {
    const r = await fetch(`https://api.spotify.com/v1/tracks/${id}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
    });
    if (r.status === 404) {
      json(res, 404, { error: 'not_found', error_description: 'Lagu tidak ditemukan di Spotify.' });
      return;
    }
    if (!r.ok) {
      json(res, 502, { error: 'spotify_error', error_description: 'Spotify menolak permintaan lagu.' });
      return;
    }
    const track = await r.json();
    json(res, 200, { track });
  } catch {
    json(res, 502, { error: 'spotify_unreachable', error_description: 'Tidak dapat menghubungi Spotify.' });
  }
}

const previewCache = new Map();
const PREVIEW_TTL = 24 * 60 * 60 * 1000;
const PREVIEW_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

function normalizePreviewText(input) {
  return String(input ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\((?:feat|ft|with|from|remaster|live|version|edit|deluxe)[^)]*\)/g, ' ')
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\s+-\s+(?:remaster(?:ed)?|live|version|edit|from .*)$/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

async function fetchEmbedPreview(id) {
  try {
    const r = await fetch(`https://open.spotify.com/embed/track/${id}`, {
      headers: { 'User-Agent': PREVIEW_UA, Accept: 'text/html' },
    });
    if (!r.ok) return null;
    const html = await r.text();
    const m = html.match(/"audioPreview":\{"url":"(https:\/\/p\.scdn\.co\/[^"]+)"/);
    if (m) return m[1].replace(/\\u0026/g, '&').replace(/\\\//g, '/');
  } catch {
    /* ignore */
  }
  return null;
}

async function fetchItunesPreview(title, artist) {
  const q = [title, artist].filter(Boolean).join(' ').trim();
  if (!q) return null;
  try {
    const r = await fetch(
      `https://itunes.apple.com/search?term=${encodeURIComponent(q)}&entity=song&limit=8`,
      { headers: { Accept: 'application/json' } },
    );
    if (!r.ok) return null;
    const data = await r.json().catch(() => null);
    const items = Array.isArray(data?.results) ? data.results : [];
    const nt = normalizePreviewText(title);
    const na = normalizePreviewText(artist);
    const pick =
      items.find((it) => {
        if (!it?.previewUrl) return false;
        const itTitle = normalizePreviewText(it.trackName);
        const itArtist = normalizePreviewText(it.artistName);
        const titleOk = !nt || itTitle === nt || itTitle.includes(nt) || nt.includes(itTitle);
        const artistOk = !na || itArtist.includes(na) || na.includes(itArtist);
        return titleOk && artistOk;
      }) ?? items.find((it) => it?.previewUrl);
    return pick?.previewUrl ? String(pick.previewUrl) : null;
  } catch {
    return null;
  }
}

async function handleSpotifyPreview(req, res) {
  // 30-second preview: public Spotify embed page first, then iTunes Search.
  let body;
  try {
    body = await readJson(req);
  } catch {
    json(res, 400, { error: 'invalid_json' });
    return;
  }
  const id = typeof body.id === 'string' ? body.id.trim() : '';
  if (!/^[A-Za-z0-9]{22}$/.test(id)) {
    json(res, 400, { error: 'invalid_track_id' });
    return;
  }
  const hit = previewCache.get(id);
  if (hit && Date.now() - hit.at < PREVIEW_TTL) {
    json(res, 200, { previewUrl: hit.url });
    return;
  }
  const title = typeof body.title === 'string' ? body.title : '';
  const artist = typeof body.artist === 'string' ? body.artist : '';
  let url = await fetchEmbedPreview(id);
  if (!url) url = await fetchItunesPreview(title, artist);
  if (previewCache.size >= 500) previewCache.clear();
  previewCache.set(id, { url: url ?? null, at: Date.now() });
  json(res, 200, { previewUrl: url ?? null });
}

async function handleYtm(req, res, pathname) {
  const body = await readJson(req);
  const cookie = typeof body.cookie === 'string' ? body.cookie : '';
  const visitorData = typeof body.visitorData === 'string' ? body.visitorData : undefined;
  if (!cookie.trim()) {
    json(res, 401, { error: 'SESSION_EXPIRED' });
    return;
  }
  try {
    const yt = await getYtmSession(cookie, visitorData);
    if (pathname === '/api/ytm/session') {
      const profile = await ytmAccountProfile(yt);
      json(res, 200, { profile });
      return;
    }
    if (pathname === '/api/ytm/home') {
      const data = await ytmBrowse(yt, 'FEmusic_home');
      const out = ytmExtract(data);
      json(res, 200, out);
      return;
    }
    if (pathname === '/api/ytm/library') {
      const [pl, ar, liked] = await Promise.all([
        ytmBrowse(yt, 'FEmusic_liked_playlists').catch(() => null),
        ytmBrowse(yt, 'FEmusic_library_corpus_artists').catch(() => null),
        ytmBrowse(yt, 'FEmusic_liked_videos').catch(() => null),
      ]);
      const a = ytmExtract(pl);
      const b = ytmExtract(ar);
      const c = ytmExtract(liked);
      json(res, 200, {
        playlists: a.playlists,
        artists: [...b.artists, ...a.artists],
        liked: c.tracks,
      });
      return;
    }
    if (pathname === '/api/ytm/playlist') {
      const id = String(body.id ?? '').trim();
      if (!id) {
        json(res, 400, { error: 'Missing playlist id' });
        return;
      }
      const data = await ytmBrowse(yt, id === 'LM' || id === 'liked' ? 'VLLM' : `VL${id}`);
      json(res, 200, ytmExtract(data));
      return;
    }
    if (pathname === '/api/ytm/liked') {
      const data = await ytmBrowse(yt, 'FEmusic_liked_videos');
      json(res, 200, ytmExtract(data));
      return;
    }
    if (pathname === '/api/ytm/history') {
      const data = await ytmBrowse(yt, 'FEmusic_history');
      json(res, 200, ytmExtract(data));
      return;
    }
    if (pathname === '/api/ytm/artists') {
      const data = await ytmBrowse(yt, 'FEmusic_library_corpus_artists');
      json(res, 200, ytmExtract(data));
      return;
    }
    json(res, 404, { error: 'Not found' });
  } catch (e) {
    if (isYtmAuthError(e)) {
      json(res, 401, { error: 'SESSION_EXPIRED' });
    } else {
      json(res, 502, { error: e instanceof Error ? e.message : 'YouTube Music error' });
    }
  }
}

/* ----------------------------- Lyrics relay ----------------------------- */

// Hosts the lyrics providers use. The proxy only contacts these, so the
// endpoint cannot be used to read arbitrary URLs.
const LYRICS_ALLOWED_HOSTS = [
  'lrc.red',
  'lyrics-api.boidu.dev',
  'unison.boidu.dev',
  'lyrics.paxsenix.org',
  'api.paxsenix.org',
  'itunes.apple.com',
  'amp-api.music.apple.com',
  'music.apple.com',
  'api-lyrics.simpmusic.org',
  'mobileservice.kugou.com',
  'lyrics.kugou.com',
  'lrclib.net',
  'apic.musixmatch.com',
  'genius.com',
  'www.megalobiz.com',
  'lyricsplus.prjktla.my.id',
  'lyricsplus.binimum.org',
  'lyricsplus.prjktla.workers.dev',
  'lyricsplus-seven.vercel.app',
  'lyrics-plus-backend.vercel.app',
  'lyricsplus.atomix.one',
];

function isAllowedLyricsUrl(raw) {
  try {
    const u = new URL(raw);
    if (u.protocol !== 'https:') return false;
    return LYRICS_ALLOWED_HOSTS.some((h) => u.hostname === h || u.hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

const LYRICS_ALLOWED_HEADERS = new Set([
  'accept',
  'authorization',
  'user-agent',
  'origin',
  'referer',
  'lrclib-client',
  'content-type',
]);

async function handleLyricsProxy(req, res) {
  let body;
  try {
    body = await readJson(req);
  } catch {
    json(res, 400, { error: 'invalid_json' });
    return;
  }
  const rawUrl = typeof body.url === 'string' ? body.url.trim() : '';
  if (!isAllowedLyricsUrl(rawUrl)) {
    json(res, 400, { error: 'host_not_allowed' });
    return;
  }
  const method = body.method === 'POST' ? 'POST' : 'GET';
  const upstreamBody = typeof body.body === 'string' && body.body.length <= 20000 ? body.body : undefined;
  const headers = {};
  if (body.headers && typeof body.headers === 'object') {
    for (const [key, value] of Object.entries(body.headers)) {
      if (typeof value !== 'string') continue;
      if (!LYRICS_ALLOWED_HEADERS.has(key.toLowerCase())) continue;
      headers[key] = value;
    }
  }
  try {
    const upstream = await fetch(rawUrl, {
      method,
      headers,
      body: method === 'POST' ? upstreamBody : undefined,
      redirect: 'follow',
      signal: AbortSignal.timeout(10000),
    });
    const text = await upstream.text();
    res.writeHead(upstream.status, {
      'Content-Type': upstream.headers.get('content-type') || 'text/plain; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Cache-Control': 'no-store',
    });
    res.end(text);
  } catch {
    json(res, 502, { error: 'lyrics_upstream_unreachable' });
  }
}

async function handleYoutubeLyrics(req, res, url) {
  const videoId = url.searchParams.get('videoId') ?? '';
  if (!/^[A-Za-z0-9_-]{11}$/.test(videoId)) {
    json(res, 400, { error: 'Invalid video id' });
    return;
  }
  const kind = url.searchParams.get('kind') === 'music' ? 'music' : 'transcript';
  try {
    if (kind === 'music') {
      const yt = await getYtmSession(undefined, undefined);
      const shelf = await yt.music.getLyrics(videoId);
      const description = shelf?.description;
      const text =
        ytmPlainText(description) ||
        (typeof description?.text === 'string' ? description.text : '') ||
        String(description ?? '');
      const lines = text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean)
        .map((line) => ({ time: 0, text: line }));
      json(res, 200, { lines });
      return;
    }
    const yt = await getSession();
    const info = await yt.getInfo(videoId, { client: 'IOS' });
    const tracks = info.captions?.caption_tracks ?? [];
    const track =
      tracks.find((t) => t.language_code === 'en' && !t.kind) ||
      tracks.find((t) => t.language_code === 'en') ||
      tracks[0];
    if (!track?.base_url) {
      json(res, 200, { lines: [] });
      return;
    }
    const captionRes = await fetch(`${track.base_url}&fmt=json3`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!captionRes.ok) {
      json(res, 200, { lines: [] });
      return;
    }
    const captionJson = await captionRes.json().catch(() => null);
    const events = Array.isArray(captionJson?.events) ? captionJson.events : [];
    const lines = [];
    for (const event of events) {
      if (!Array.isArray(event?.segs)) continue;
      const raw = event.segs
        .map((s) => (typeof s?.utf8 === 'string' ? s.utf8 : ''))
        .join('')
        .replace(/\n/g, ' ');
      const text = raw.replace(/^[\s♪]+|[\s♪]+$/g, '').replace(/^\[[\s♪]+\]$/, '').trim();
      if (!text) continue;
      lines.push({ time: Number(event.tStartMs ?? 0) / 1000, text });
    }
    lines.sort((a, b) => a.time - b.time);
    json(res, 200, { lines });
  } catch (e) {
    json(res, 502, { error: e instanceof Error ? e.message : 'YouTube lyrics error' });
  }
}

const server = http.createServer(async (req, res) => {
  try {
    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Headers': 'Range, Content-Type',
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      });
      res.end();
      return;
    }
    if (req.method === 'POST' && String(req.url ?? '').startsWith('/api/spotify/')) {
      const p = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`).pathname;
      if (p === '/api/spotify/token') {
        await handleSpotifyToken(req, res);
        return;
      }
      if (p === '/api/spotify/public-playlist') {
        await handleSpotifyPublicPlaylist(req, res);
        return;
      }
      if (p === '/api/spotify/public-track') {
        await handleSpotifyPublicTrack(req, res);
        return;
      }
      if (p === '/api/spotify/preview') {
        await handleSpotifyPreview(req, res);
        return;
      }
      json(res, 404, { error: 'Not found' });
      return;
    }
    if (req.method === 'POST' && String(req.url ?? '').startsWith('/api/lyrics/')) {
      const p = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`).pathname;
      if (p === '/api/lyrics/proxy') {
        await handleLyricsProxy(req, res);
        return;
      }
      json(res, 404, { error: 'Not found' });
      return;
    }
    if (req.method === 'POST' && String(req.url ?? '').startsWith('/api/ytm/')) {
      const p = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`).pathname;
      await handleYtm(req, res, p);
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

    if (url.pathname === '/api/lyrics/youtube') {
      await handleYoutubeLyrics(req, res, url);
      return;
    }

    if (url.pathname === '/api/search') {
      const result = await handleSearch(url);
      const origin = publicOrigin(req);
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

    const videoMatch = url.pathname.match(/^\/api\/video\/([^/]+)$/);
    if (videoMatch) {
      const videoId = normalizeVideoId(decodeURIComponent(videoMatch[1]));
      if (!videoId) {
        json(res, 400, { error: 'Invalid video id' });
        return;
      }
      const ok = await proxyVideo(req, res, videoId);
      if (!ok && !res.headersSent) serveFallbackVideo(req, res);
      return;
    }

    if (url.pathname === '/api/jiosaavn/search') {
      const result = await handleJioSearch(url);
      const origin = publicOrigin(req);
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

    const automixModelMatch = url.pathname.match(/^\/api\/automix\/model\/([a-z]+)$/);
    if (automixModelMatch) {
      const targets = {
        beat: 'https://github.com/bagumamartin/BitChord/releases/download/model-beat-this-final0-v1/beat_this_full_int8.onnx',
        vocals: 'https://github.com/bagumamartin/BitChord/releases/download/model-umxhq-vocals-v1/vocals_umxhq_int8.onnx',
      };
      const target = targets[automixModelMatch[1]];
      if (!target) {
        json(res, 404, { error: 'Not found' });
        return;
      }
      try {
        const upstream = await fetch(target, { redirect: 'follow' });
        if (!upstream.ok || !upstream.body) {
          json(res, 502, { error: `Model download HTTP ${upstream.status}` });
          return;
        }
        const headers = {
          'Content-Type': 'application/octet-stream',
          'Access-Control-Allow-Origin': '*',
        };
        const len = upstream.headers.get('content-length');
        if (len) headers['Content-Length'] = len;
        res.writeHead(200, headers);
        const reader = upstream.body.getReader();
        for (;;) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) res.write(Buffer.from(value));
        }
        res.end();
      } catch {
        if (!res.headersSent) json(res, 502, { error: 'Model download failed' });
        else res.destroy();
      }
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
