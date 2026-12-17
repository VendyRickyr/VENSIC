import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://localhost:8081', { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForTimeout(24000);
for (let i=0;i<10;i++){ await p.mouse.wheel(0,600); await p.waitForTimeout(350); }
await p.waitForTimeout(2500);
const t = await p.locator('body').innerText();
console.log('bagian "Free Music Archive" ada:', /Free Music Archive/i.test(t));
console.log('bagian "Archive Gems" ada:', /Archive Gems/i.test(t));
await p.screenshot({ path: 'screenshots/home-fma.png' });
console.log('pageerrors:', errs.length, errs.slice(0,2));
await b.close();
