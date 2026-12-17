import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
await p.goto('http://localhost:8081', { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForTimeout(22000);
// scroll the inner scroll container to the bottom
for (let i=0;i<12;i++){ await p.mouse.wheel(0, 600); await p.waitForTimeout(400); }
await p.waitForTimeout(3000);
await p.screenshot({ path: 'screenshots/home-archive-bottom.png' });
const t = await p.locator('body').innerText();
console.log('Archive Gems terlihat setelah scroll:', /Archive Gems/i.test(t));
const idx = t.indexOf('Archive Gems');
if (idx>=0) console.log('konteks:', JSON.stringify(t.slice(idx, idx+300)));
await b.close();
