import { chromium } from 'playwright';

const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 412, height: 892 }, deviceScaleFactor: 2 });
const errs = [];
p.on('pageerror', (e) => errs.push(String(e)));

await p.goto('http://localhost:8081', { waitUntil: 'domcontentloaded', timeout: 90000 });
await p.waitForTimeout(15000);
await p.getByText('Podcasts', { exact: true }).last().click();
await p.waitForTimeout(12000);
await p.screenshot({ path: 'screenshots/podcast-merged.png' });

const txt = await p.locator('body').innerText();
const local = [...new Set(txt.match(/Lentera Malam|Seminggu|Rapot|BKR|Endgame|Corbuzier|GJLS|Tentang Rasa|Hanan Attaki/gi) || [])];
const global = [...new Set(txt.match(/All-In|Acquired|Waveform|Huberman|TED|Rogan|Diary Of A CEO|MKBHD/gi) || [])];
console.log('LOKAL  :', local.length, local.slice(0,6));
console.log('GLOBAL :', global.length, global.slice(0,6));
console.log('chip negara masih ada?', /^Global$|^Indonesia$/m.test(txt));

const chip = await p.getByText('Technology', { exact: true }).first().boundingBox().catch(()=>null);
console.log('chip Technology visible:', !!chip);
console.log('pageerrors:', errs.length, errs.slice(0,2));
await b.close();
