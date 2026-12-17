// Verify Openverse returns Jamendo tracks that actually stream.
const get = async (u) => (await fetch(u, { headers: { Accept: 'application/json' } })).json();

const j = await get('https://api.openverse.org/v1/audio/?q=lofi&page_size=8');
const rows = (j.results || []).filter(r => r.url && /jamendo/.test(r.url));
console.log('hasil:', j.result_count, '| playable (jamendo):', rows.length);

let ok = 0;
for (const r of rows.slice(0, 4)) {
  const head = await fetch(r.url, { headers: { Range: 'bytes=0-8000' } });
  const playable = head.status === 206 && /audio/.test(head.headers.get('content-type') || '');
  if (playable) ok++;
  console.log(`  ${playable ? 'OK  ' : 'FAIL'} ${(r.title || '').slice(0, 30).padEnd(30)} ${Math.round((r.duration||0)/1000)}s`);
}
console.log(`\nRESULT: ${ok}/${Math.min(4, rows.length)} stream OK`);
