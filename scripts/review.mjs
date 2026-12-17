import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });

const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

await page.goto('http://localhost:8081', { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForTimeout(14000);

const bodyText = await page.locator('body').innerText();
await page.screenshot({ path: 'review-1-home.png' });

// Home should include the new developer credit
const hasCredit = /Vendy Rickyr/.test(bodyText) && /vendy\.rickyr/.test(bodyText);

// Podcasts tab
await page.getByText('Podcasts', { exact: true }).last().click({ timeout: 8000 }).catch(() => {});
await page.waitForTimeout(12000);
await page.screenshot({ path: 'review-2-podcasts.png' });
const podText = await page.locator('body').innerText();
const hasPodShows = /Technology|Comedy|Society/.test(podText);

// Open the first show to load episodes
await page.locator('div[role="button"], [tabindex="0"]').filter({ hasText: /./ }).nth(2).click({ timeout: 8000 }).catch(() => {});
await page.waitForTimeout(10000);
await page.screenshot({ path: 'review-3-episodes.png' });
const epText = await page.locator('body').innerText();
const hasEpisodes = /episodes|Play latest/i.test(epText);

// Old tabs still work?
await page.getByText('Search', { exact: true }).last().click({ timeout: 6000 }).catch(() => {});
await page.waitForTimeout(2500);
const searchOk = (await page.locator('body').innerText()).includes('Browse genres');

await page.getByText('Library', { exact: true }).last().click({ timeout: 6000 }).catch(() => {});
await page.waitForTimeout(2500);
const libOk = (await page.locator('body').innerText()).includes('Your Library');

console.log('developer credit on Home :', hasCredit ? 'YES' : 'NO');
console.log('podcast genre chips      :', hasPodShows ? 'YES' : 'NO');
console.log('episode list loaded      :', hasEpisodes ? 'YES' : 'NO');
console.log('Search tab still works   :', searchOk ? 'YES' : 'NO');
console.log('Library tab still works  :', libOk ? 'YES' : 'NO');
console.log('console errors           :', errors.length);
errors.slice(0, 6).forEach((e) => console.log('  -', e.slice(0, 160)));

await browser.close();
