import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
await page.goto('http://localhost:8081', { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForTimeout(15000);

await page.mouse.click(70, 150);
await page.waitForTimeout(7000);

// Mini player strip sits ~62px above the tab bar (~bar is 56 + safe 8).
// Its artwork is at the far left of the strip.
for (const y of [800, 806, 812, 818]) {
  await page.mouse.click(30, y);
  await page.waitForTimeout(3000);
  const t = await page.locator('body').innerText();
  if (/Source|Artwork|Lyrics/.test(t)) { console.log('NOW PLAYING opened at y=' + y); break; }
}
await page.screenshot({ path: 'play-2-nowplaying.png' });

const t = await page.locator('body').innerText();
console.log('has Source card:', /Source/.test(t) ? 'YES' : 'NO');
console.log('has Artwork/Lyrics tabs:', /Artwork/.test(t) && /Lyrics/.test(t) ? 'YES' : 'NO');
console.log('excerpt:', t.slice(0, 200).replace(/\n+/g, ' | '));

const lt = page.getByText('Lyrics', { exact: true }).first();
if (await lt.count()) { await lt.click().catch(() => {}); await page.waitForTimeout(10000); }
await page.screenshot({ path: 'play-3-lyrics.png' });
await browser.close();
