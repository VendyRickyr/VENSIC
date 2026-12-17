/**
 * Real-feed verification for the podcast RSS parser.
 * Run: node scripts/test-podcast.mjs
 *
 * It transpiles the SHIPPED src/api/podcast.ts with the project's own TypeScript
 * and runs it, so a pass here means the real parser works.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ts = require('typescript');

const src = readFileSync(new URL('../src/api/podcast.ts', import.meta.url), 'utf8');
const out = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
writeFileSync(new URL('./.podcast.build.mjs', import.meta.url), out);

const mod = await import('./.podcast.build.mjs');

const FEEDS = [
  {
    name: 'Your Undivided Attention (Simplecast)',
    show: { id: '1460030305', title: 'Your Undivided Attention', artwork: null, author: '', episodeCount: 0, genre: null, feedUrl: 'https://feeds.simplecast.com/rZ0cYk12' },
  },
  {
    name: 'Darknet Diaries (Megaphone)',
    show: { id: '1296130153', title: 'Darknet Diaries', artwork: null, author: '', episodeCount: 0, genre: null, feedUrl: 'https://feeds.megaphone.fm/darknetdiaries' },
  },
  {
    name: 'Podnews Daily (Podcast 2.0)',
    show: { id: '1435076502', title: 'Podnews Daily', artwork: null, author: '', episodeCount: 0, genre: null, feedUrl: 'https://podnews.net/rss' },
  },
];

let failures = 0;

for (const { name, show } of FEEDS) {
  console.log(`\n=== ${name} ===`);
  try {
    const episodes = await mod.fetchEpisodes(show, 3);
    if (!episodes.length) {
      console.log('  x  no episodes parsed');
      failures += 1;
      continue;
    }
    for (const ep of episodes) {
      const okAudio = Boolean(ep.audioUrl);
      const okTitle = Boolean(ep.title) && ep.title !== 'Untitled episode';
      const dur = ep.duration > 0 ? `${Math.round(ep.duration)}s` : '?-dur';
      const pub = ep.publishedAt ? new Date(ep.publishedAt).toISOString().slice(0, 10) : 'no-date';
      const mark = okAudio && okTitle ? 'OK ' : 'FAIL';
      console.log(`  ${mark} ${ep.title.slice(0, 50).padEnd(52)} ${dur.padStart(7)} ${pub}`);
      if (!okAudio) { console.log('       audioUrl missing'); failures += 1; }
      if (!okTitle) { console.log('       title missing'); failures += 1; }
    }
    console.log(`  artwork: ${episodes[0].artwork ? 'yes' : 'no'}`);
    console.log(`  hasVideo field: ${typeof episodes[0].hasVideo}`);
  } catch (e) {
    console.log(`  FAIL ERROR: ${e.message}`);
    failures += 1;
  }
}

console.log('\n=== findVideoSources ===');
// Synthetic feeds exercising Podcast 2.0 (mp4 + HLS) and media:content video
const MP4_ITEM = `
<item>
  <enclosure url="https://example.com/audio.mp3" type="audio/mpeg" length="1" />
  <podcast:alternateEnclosure type="video/mp4" length="999">
    <podcast:source uri="https://example.com/video.mp4" contentType="video/mp4" />
  </podcast:alternateEnclosure>
</item>`;
const HLS_ITEM = `
<item>
  <enclosure url="https://example.com/audio.mp3" type="audio/mpeg" length="1" />
  <podcast:alternateEnclosure type="application/x-mpegURL" height="1080" lang="en" title="HD Video Stream" rel="alternate">
    <podcast:source uri="https://example.com/manifest.m3u8" />
  </podcast:alternateEnclosure>
</item>`;
const MEDIA_ITEM = `
<item>
  <enclosure url="https://example.com/audio.mp3" type="audio/mpeg" length="1" />
  <media:content url="https://example.com/clip.mp4" type="video/mp4" medium="video" height="720" />
</item>`;
const AUDIO_ONLY_ITEM = `
<item>
  <enclosure url="https://example.com/audio.mp3" type="audio/mpeg" length="1" />
</item>`;

if (!mod.findVideoSources) {
  console.log('  FAIL findVideoSources not exported');
  failures += 1;
} else {
  const cases = [
    ['mp4 via podcast:alternateEnclosure', MP4_ITEM, 'mp4', true],
    ['HLS via x-mpegURL', HLS_ITEM, 'hls', true],
    ['media:content video', MEDIA_ITEM, 'mp4', true],
    ['audio-only (must be detected as no video)', AUDIO_ONLY_ITEM, null, false],
  ];
  for (const [label, xml, kind, wantVideo] of cases) {
    const srcs = mod.findVideoSources(xml);
    const hasVideo = srcs.length > 0;
    const okKind = kind === null ? srcs.length === 0 : srcs.some((s) => s.kind === kind);
    const pass = hasVideo === wantVideo && okKind;
    console.log(`  ${pass ? 'OK  ' : 'FAIL'} ${label} -> ${JSON.stringify(srcs)}`);
    if (!pass) failures += 1;
  }
}

console.log(`\nRESULT: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURE(S)'}`);
process.exit(failures === 0 ? 0 : 1);
