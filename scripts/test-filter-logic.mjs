// Mirror the exact predicate used by normalizeTrack + the list filters.
const isGated = (r) =>
  r.is_stream_gated === true ||
  (r.stream_conditions != null && r.is_stream_gated !== false) ||
  r.access?.stream === false;

const cases = [
  { name: 'normal',        r: { is_stream_gated: false, stream_conditions: null, access: { stream: true } },  expect: false },
  { name: 'follow gate',   r: { is_stream_gated: true,  stream_conditions: { follow_user_id: 1 }, access: { stream: false } }, expect: true },
  { name: 'usdc purchase', r: { stream_conditions: { usdc_purchase: { price: 800 } }, access: { stream: false } }, expect: true },
  { name: 'access false',  r: { access: { stream: false } }, expect: true },
  { name: 'no fields',     r: {}, expect: false },
];

let pass = 0;
for (const c of cases) {
  const got = isGated(c.r);
  const ok = got === c.expect;
  if (ok) pass++;
  console.log(`  ${ok ? 'OK  ' : 'FAIL'} ${c.name} -> gated=${got} (harap ${c.expect})`);
}
console.log(`\nRESULT: ${pass}/${cases.length} ${pass === cases.length ? 'ALL PASS' : 'FAILED'}`);
