import { chromium } from 'playwright';

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(`PAGEERROR: ${e.message}`));

await page.goto('http://localhost:8081', { waitUntil: 'networkidle', timeout: 180000 });
await page.waitForTimeout(15000);

const homeText = await page.locator('body').innerText();
await page.screenshot({ path: 'final-1-home.png' });

const creditOnHome = /Vendy Rickyr|vendy\.rickyr/.test(homeText);

// Open Settings via the gear in the Home header
await page.mouse.click(412 * 0.93, 892 * 0.07).catch(() => {});
await page.waitForTimeout(4500);
await page.screenshot({ path: 'final-2-settings.png' });

const setText = await page.locator('body').innerText();
const inSettings = /Settings/.test(setText) && /Vendy Rickyr/.test(setText);
const hasIg = /vendy\.rickyr/.test(setText);
const hasAbout = /About/i.test(setText);

console.log('credit hidden from Home :', creditOnHome ? 'NO (still visible)' : 'YES');
console.log('Settings opened         :', /Settings/.test(setText) ? 'YES' : 'NO');
console.log('developer in Settings   :', inSettings ? 'YES' : 'NO');
console.log('instagram in Settings   :', hasIg ? 'YES' : 'NO');
console.log('About section           :', hasAbout ? 'YES' : 'NO');
console.log('errors                  :', errors.length);

await browser.close();
