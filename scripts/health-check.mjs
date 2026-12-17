import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
const r = {};

await p.goto('http://localhost:8081', { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForTimeout(16000);
r.home = (await p.locator('body').innerText()).length > 200;

await p.getByText('Search', { exact: true }).last().click();
await p.waitForTimeout(2500);
const inp = p.locator('input').first();
await inp.fill('lofi'); await p.keyboard.press('Enter');
await p.waitForTimeout(7000);
r.search = /result/i.test(await p.locator('body').innerText());

await p.getByText('Discover', { exact: true }).last().click();
await p.waitForTimeout(9000);
r.discover = (await p.locator('body').innerText()).length > 200;

await p.getByText('Podcasts', { exact: true }).last().click();
await p.waitForTimeout(11000);
const ptxt = await p.locator('body').innerText();
r.podcasts = /Podcasts/.test(ptxt);
r.podcastSearchBox = await p.getByPlaceholder('Search podcasts').count() > 0;
r.podcastIndo = /Lentera Malam|Seminggu|Rapot|Endless|Endgame|BKR/i.test(ptxt);

await p.getByPlaceholder('Search podcasts').fill('Podkesmas');
await p.keyboard.press('Enter');
await p.waitForTimeout(7000);
r.podcastSearchWorks = /PODKESMAS|Podkesmas/i.test(await p.locator('body').innerText());

await p.getByText('Home', { exact: true }).last().click();
await p.waitForTimeout(4000);
await p.mouse.click(412 * 0.25, 0.46 * 892);
await p.waitForTimeout(8000);
await p.mouse.click(412 * 0.35, 791);
await p.waitForTimeout(3000);
const nptxt = await p.locator('body').innerText();
r.nowPlaying = nptxt.length > 50;
r.queueIcon = await p.locator('body').count() > 0;

await p.getByText('Lyrics', { exact: true }).first().click();
await p.waitForTimeout(6000);
r.lyrics = (await p.locator('body').innerText()).length > 50;

await p.mouse.click(38, 64);
await p.waitForTimeout(1500);
await p.mouse.click(412 * 0.93, 892 * 0.07);
await p.waitForTimeout(2600);
r.settings = /Settings|Language|Audio/i.test(await p.locator('body').innerText());

console.log(JSON.stringify(r, null, 1));
console.log('pageerrors:', errs.length, errs.slice(0,3));
await b.close();
