import { readFileSync } from 'node:fs';
import ts from 'typescript';

const src = readFileSync('src/api/podcast.ts', 'utf8');
const js = ts.transpileModule(src, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;

const mod = await import(
  'data:text/javascript;base64,' + Buffer.from(js).toString('base64')
);

const show = (feedUrl) => ({
  id: 'x',
  title: 't',
  author: 'a',
  artwork: null,
  feedUrl,
  genre: null,
});

const CASES = [
  ['All-In (newest-first feed)', 'https://allinchamathjason.libsyn.com/rss'],
  ['The Daily (oldest-first feed)', 'https://feeds.simplecast.com/54nAGcIl'],
];

let failures = 0;
console.log('=== newest-first ordering ===');

for (const [label, feed] of CASES) {
  try {
    const eps = await mod.fetchEpisodes(show(feed), 10);
    const desc = eps.every((e, i) => i === 0 || eps[i - 1].publishedAt >= e.publishedAt);
    const first = eps[0]?.publishedAt ?? 0;
    const fresh = Date.now() - first < 1000 * 60 * 60 * 24 * 400;
    const pass = eps.length === 10 && desc && fresh;
    console.log(
      `  ${pass ? 'OK  ' : 'FAIL'} ${label.padEnd(30)} first=${new Date(first)
        .toISOString()
        .slice(0, 10)} count=${eps.length} desc=${desc} fresh=${fresh}`,
    );
    if (!pass) failures += 1;
  } catch (e) {
    console.log(`  FAIL ${label} -> ${e.message}`);
    failures += 1;
  }
}

// A limit larger than the feed must not invent entries.
try {
  const eps = await mod.fetchEpisodes(show('https://feeds.simplecast.com/6HKOhNgS'), 500);
  const ok = eps.length > 0 && eps.length <= 500;
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} limit larger than feed -> ${eps.length} episodes`);
  if (!ok) failures += 1;
} catch (e) {
  console.log(`  FAIL limit test -> ${e.message}`);
  failures += 1;
}

console.log(`\nRESULT: ${failures === 0 ? 'ALL PASS' : failures + ' FAILURE(S)'}`);
process.exit(failures === 0 ? 0 : 1);
