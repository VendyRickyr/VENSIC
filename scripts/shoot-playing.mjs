import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto('http://localhost:8081', { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForTimeout(15000);

// Start music from the first quick pick
await page.mouse.click(70, 150);
await page.waitForTimeout(7000);
await page.screenshot({ path: 'play-1-home-playing.png' });

// Find the mini player: it sits just above the tab bar. Tap the track TITLE in it.
const miniTitle = await page.locator('body').innerText();
console.log('mini player visible:', /Rat King|iLLPeTiLL|Space Fear/.test(miniTitle) ? 'YES' : 'NO');

// Click on the mini player text (the currently playing title appears twice: card + mini)
const titles = page.getByText(/Rat King|iLLPeTiLL|Space Fear/);
const count = await titles.count();
if (count > 0) {
  await titles.nth(count - 1).click({ timeout: 8000 }).catch(() => {});
}
await page.waitForTimeout(6000);
await page.screenshot({ path: 'play-2-nowplaying.png' });
const np = await page.locator('body').innerText();
console.log('now playing opened:', /Audius|320|Source/.test(np) ? 'YES' : 'NO');
console.log('  excerpt:', np.slice(0, 180).replace(/\n+/g, ' | '));

// Lyrics pane
const lyricsTab = page.getByText('Lyrics', { exact: true }).first();
if (await lyricsTab.count()) { await lyricsTab.click({ timeout: 6000 }).catch(() => {}); }
await page.waitForTimeout(10000);
await page.screenshot({ path: 'play-3-lyrics.png' });

console.log('pageerrors:', errors.length);
await browser.close();
