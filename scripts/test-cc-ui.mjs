import { chromium } from 'playwright';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errs = []; p.on('pageerror', e => errs.push(String(e)));
await p.goto('http://localhost:8081', { waitUntil: 'domcontentloaded', timeout: 120000 });
await p.waitForTimeout(26000);
for (let i=0;i<12;i++){ await p.mouse.wheel(0,600); await p.waitForTimeout(350); }
await p.waitForTimeout(3000);
const t = await p.locator('body').innerText();
for (const s of ['Global Creative Commons','Free Music Archive','Archive Gems']) console.log(s+':', t.includes(s));
await p.screenshot({ path: 'screenshots/home-cc.png' });

// search test
await p.getByText('Search', { exact: true }).last().click();
await p.waitForTimeout(2500);
await p.locator('input').first().fill('jazz');
await p.keyboard.press('Enter');
await p.waitForTimeout(16000);
const st = await p.locator('body').innerText();
console.log('search jazz count line:', (st.match(/\d+ results?/i)||[])[0] || 'n/a');
await p.screenshot({ path: 'screenshots/search-cc.png' });
console.log('pageerrors:', errs.length, errs.slice(0,2));
await b.close();
