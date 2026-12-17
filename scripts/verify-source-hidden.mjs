import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto('http://localhost:8081', { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForTimeout(15000);

const home = await page.locator('body').innerText();
const homeHasSource = /streamed from|320 kbps|Audius ·/i.test(home);

await page.mouse.click(70, 150);
await page.waitForTimeout(7000);

for (const y of [800, 806, 812, 818]) {
  await page.mouse.click(30, y);
  await page.waitForTimeout(2500);
  const t = await page.locator('body').innerText();
  if (/Artwork/.test(t) && /Lyrics/.test(t)) break;
}
await page.waitForTimeout(2000);
await page.screenshot({ path: 'final-nowplaying-nosource.png' });
const np = await page.locator('body').innerText();
const npHasSource = /SOURCE/.test(np) || /Streamed from/.test(np);
const hasStats = /plays/.test(np) && /likes/.test(np);

// Podcasts screen footer
await page.mouse.click(30, 60).catch(() => {});
await page.waitForTimeout(2000);
await page.getByText('Podcasts', { exact: true }).last().click().catch(() => {});
await page.waitForTimeout(12000);
const pod = await page.locator('body').innerText();
const podHasSource = /Apple Podcasts directory|own RSS feed/i.test(pod);

console.log('Home source line removed  :', homeHasSource ? 'NO' : 'YES');
console.log('NowPlaying SOURCE removed :', npHasSource ? 'NO' : 'YES');
console.log('stats row still present   :', hasStats ? 'YES' : 'NO');
console.log('Podcasts source removed   :', podHasSource ? 'NO' : 'YES');
console.log('pageerrors                :', errors.length);
await browser.close();
