import { chromium } from 'playwright';
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));

await page.goto('http://localhost:8081', { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForTimeout(14000);

// Tap the Podcasts tab (4 tabs, Podcasts is 3rd)
await page.getByText('Podcasts', { exact: true }).last().click({ timeout: 10000 });
await page.waitForTimeout(14000);
await page.screenshot({ path: 'pod-1-browse.png' });
const browse = await page.locator('body').innerText();

// Tap the first show row
await page.getByText('Technology', { exact: true }).first().click({ timeout: 6000 }).catch(() => {});
await page.waitForTimeout(6000);

const rows = page.locator('div[role="button"], [tabindex="0"]');
const n = await rows.count();
await rows.nth(3).click({ timeout: 8000 }).catch(() => {});
await page.waitForTimeout(14000);
await page.screenshot({ path: 'pod-2-episodes.png' });
const detail = await page.locator('body').innerText();

const hasShows = /Technology|Comedy|Society|News/.test(browse);
const showCount = (browse.match(/chevron|Daily|Show/gi) || []).length;
const hasEpisodes = /episodes|Play latest|ago|hr|min/i.test(detail);

console.log('browse screen text length :', browse.length);
console.log('genre chips present       :', hasShows ? 'YES' : 'NO');
console.log('detail shows episodes     :', hasEpisodes ? 'YES' : 'NO');
console.log('rows clickable            :', n);
console.log('pageerrors                :', errors.length);
console.log('--- browse excerpt ---');
console.log(browse.slice(0, 260).replace(/\n+/g, ' | '));
console.log('--- detail excerpt ---');
console.log(detail.slice(0, 260).replace(/\n+/g, ' | '));
await browser.close();
