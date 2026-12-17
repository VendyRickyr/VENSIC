import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://localhost:8081', { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForTimeout(18000);
await p.mouse.click(412 * 0.25, 0.46 * 892);
await p.waitForTimeout(7000);
await p.mouse.click(412 * 0.35, 791);
await p.waitForTimeout(4000);

// Crop just the artwork stage (below the tabs, above the title).
const clip = { x: 20, y: 130, width: 372, height: 400 };
const a = await p.screenshot({ clip });
await p.waitForTimeout(2600);
const bx = await p.screenshot({ clip });
console.log('ARTWORK diam:', Buffer.compare(a, bx) === 0);
await p.screenshot({ path: 'screenshots/np-static.png' });
console.log('pageerrors:', errs.length);
await b.close();
