import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://localhost:8081', { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForTimeout(20000);

const home = await p.locator('body').innerText();
console.log('Home punya "Archive Gems":', /Archive Gems/i.test(home));
await p.screenshot({ path: 'screenshots/home-archive.png' });

await p.getByText('Search', { exact: true }).last().click();
await p.waitForTimeout(2500);
const inp = p.locator('input').first();
await inp.fill('jazz');
await p.keyboard.press('Enter');
await p.waitForTimeout(14000);
const st = await p.locator('body').innerText();
console.log('Search "jazz" hasil:', (st.match(/result/gi) || [])[0] || 'n/a');
console.log('Ada track Internet Archive:', /Internet Archive/i.test(st));
await p.screenshot({ path: 'screenshots/search-archive.png' });
console.log('pageerrors:', errs.length, errs.slice(0,2));
await b.close();
