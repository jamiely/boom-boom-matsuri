// Gameplay screenshots at the cabinet's 1050×1680, driven by the autoplay bot through the real judge.
// Usage: node scripts/capture.mjs <url> <outdir> [seconds,...] [song index] [tier index] [width] [height]
import { chromium } from 'playwright';
import { mkdir } from 'node:fs/promises';

const [url = 'http://127.0.0.1:5173/', out = 'captures', times = '6,17,27,52', song = '0', tier = '1', width = '1050', height = '1680'] = process.argv.slice(2);
await mkdir(out, { recursive: true });
// No sound output: screenshots don't need it, and a stalled host audio device would freeze the song clock.
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] });
const page = await browser.newPage({ viewport: { width: Number(width), height: Number(height) } });
const errors = [];
page.on('console', m => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', e => errors.push(String(e)));
await page.goto(new URL('?autoplay=1', url).href);
await page.waitForFunction(() => window.bbm?.ready, null, { timeout: 60_000 });
await page.screenshot({ path: `${out}/title.png` });
await page.keyboard.press('KeyJ');
for (let i = 0; i < Number(song); i++) await page.keyboard.press('KeyJ');
await page.waitForTimeout(200);
await page.screenshot({ path: `${out}/select.png` });
await page.keyboard.press('KeyC');
for (let i = 1; i !== Number(tier); i = (i + 1) % 3) await page.keyboard.press('KeyJ');
await page.screenshot({ path: `${out}/tier.png` });
await page.keyboard.press('KeyC');
for (const s of times.split(',').map(Number)) {
  await page.waitForFunction(t => window.bbm.heardTime() >= t || window.bbm.screen.name === 'results', s, { timeout: 120_000 });
  await page.screenshot({ path: `${out}/t${s}.png` });
}
console.log(JSON.stringify(await page.evaluate(() => {
  const g = window.bbm, p = g.session.play;
  return { song: g.session.song.id, tier: g.session.tier, screen: g.screen.name, score: Math.round(p.score), counts: p.counts, maxCombo: p.maxCombo, rolls: p.rollHits, popped: p.popped.size, singed: p.singed.size, rank: p.rank };
})));
if (errors.length) console.log('errors:', errors);
await browser.close();
