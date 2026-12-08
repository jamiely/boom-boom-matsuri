// Builds LaunchBox / Big Box media for the cabinet from the game itself: title and gameplay screenshots,
// a 30 s gameplay video snap, a transparent clear logo, a box front, a banner and a background fanart.
//
//   node scripts/launchbox-media.mjs [--ref latest] [--art-only]
//
// --art-only skips the game and recomposes the logo and posters from the screenshots already in docs/launchbox/.
//
// --ref picks the build to capture: a git ref (default `latest`, the release the cabinet runs) is checked out
// into a temporary worktree and built there; `--ref .` captures this checkout as it is. Needs Playwright's
// Chromium and ffmpeg. Output mirrors LaunchBox's own folders under docs/launchbox/, so install by copying that
// tree into your LaunchBox installation (see docs/launchbox/README.md).
import { chromium } from 'playwright';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// --- Per-game settings ----------------------------------------------------------------------------------------
const GAME = {
  title: 'Boom Boom Matsuri',
  tagline: 'BANG A DRUM TO COOK!',
  // The autoplay bot plays through the real judge; the song is Yakisoba Toss-Up (index 2) at Lunch.
  query: '?autoplay=1',
  song: 2,
  // The title screen's lettering (src/render/stage.ts label, src/render/fx.ts PALETTE): Dela Gothic One, inked.
  logo: { lines: [['BOOM BOOM', '#ff4f5e', -0.06], ['MATSURI', '#ffd166', 0.04]], ink: '#2b1533' },
  colors: { dark: '#2a2470', mid: '#4a2f8a', accent: '#ff9f43', text: '#fff1d6' },
  // Box key art: the lower highway, the drums at the hit line and the chef (cropTop, screen px), placed below the
  // poster logo (boxTop, poster px). focusY centres the fanart close-up on the highway's notes.
  scene: { cropTop: 560, boxTop: 470, focusY: 700 },
  // Gameplay still at this song time (s): a busy stretch with notes, a hot pan and the chef on fire.
  stillAt: 40,
};
// ---------------------------------------------------------------------------------------------------------------

const SCREEN = { width: 1050, height: 1680 };
const VIDEO_SECONDS = 30;
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';
const repo = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(repo, 'docs/launchbox');
const ref = process.argv.includes('--ref') ? process.argv[process.argv.indexOf('--ref') + 1] : 'latest';
const artOnly = process.argv.includes('--art-only');
const name = `${GAME.title}-01`;
const image = (type) => join(out, 'Images/Arcade', type, `${name}.png`);
const run = (cmd, args, cwd = repo) => execFileSync(cmd, args, { cwd, timeout: 120_000, stdio: ['ignore', 'pipe', 'inherit'] }).toString().trim();
const { dark, mid, accent, text } = GAME.colors;
const ink = GAME.logo.ink;
const FONT = `'Dela Gothic One', 'Arial Black', sans-serif`;
const fontFace = `@font-face{font-family:'Dela Gothic One';src:url(data:font/woff2;base64,${readFileSync(join(repo, 'src/fonts/DelaGothicOne-subset.woff2')).toString('base64')}) format('woff2')}`;

const work = mkdtempSync(join(tmpdir(), 'launchbox-media-'));
let source = repo;
if (ref !== '.' && !artOnly) {
  source = join(work, 'src');
  run('git', ['worktree', 'add', '--detach', source, ref]);
  symlinkSync(join(repo, 'node_modules'), join(source, 'node_modules'));
}
const commit = run('git', ['rev-parse', '--short', 'HEAD'], source);
if (!artOnly) {
  console.log(`capturing ${GAME.title} at ${ref} (${commit})`);
  run('npm', ['run', 'build'], source);
}
const url = `file://${join(source, 'dist/index.html')}${GAME.query}`;

// No sound output: the media is silent, and a stalled host audio device would freeze the song clock.
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-audio-output'] });
try {
  for (const type of ['Screenshot - Game Title', 'Screenshot - Gameplay', 'Clear Logo', 'Box - Front', 'Banner', 'Fanart - Background']) {
    mkdirSync(dirname(image(type)), { recursive: true });
  }
  mkdirSync(join(out, 'Videos/Arcade'), { recursive: true });
  if (!artOnly) await capture();

  // Artwork: the logo in the game's own lettering, then posters composed around the captured scene.
  const art = await browser.newPage({ viewport: { width: 2000, height: 2000 }, deviceScaleFactor: 1 });
  await art.setContent(`<style>${fontFace}</style><div style="font-family:'Dela Gothic One'">BOOM</div>`);
  await art.evaluate(() => document.fonts.load("100px 'Dela Gothic One'"));
  const logo = await art.evaluate(drawLogo, { ...GAME.logo, font: FONT });
  writeFileSync(image('Clear Logo'), Buffer.from(logo.split(',')[1], 'base64'));
  const dataUrl = (file) => `data:image/png;base64,${readFileSync(file).toString('base64')}`;
  const assets = { logo, play: dataUrl(image('Screenshot - Gameplay')) };
  await compose(art, image('Box - Front'), 1000, 1500, boxFront(assets));
  await compose(art, image('Banner'), 1000, 185, banner(assets));
  await compose(art, image('Fanart - Background'), SCREEN.width, SCREEN.height, fanart(assets));
  // Review-only overview outside the install tree: all six stills and six video frames.
  const contact = join(work, 'video-contact.png');
  run(FFMPEG, ['-nostdin', '-loglevel', 'error', '-y', '-i', join(out, 'Videos/Arcade', `${name}.mp4`),
    '-vf', 'fps=1/5,scale=160:-2,tile=6x1', '-frames:v', '1', contact]);
  const types = ['Screenshot - Game Title', 'Screenshot - Gameplay', 'Clear Logo', 'Box - Front', 'Banner', 'Fanart - Background'];
  await compose(art, join(tmpdir(), 'matsuri-launchbox-overview.png'), 1200, 1200,
    `<body style="background:${dark};color:${text};font:16px sans-serif;padding:20px"><h2>${GAME.title} · LaunchBox media</h2>
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:16px">${types.map(type =>
      `<div style="height:370px;background:${mid};padding:10px"><div>${type}</div><img src="${dataUrl(image(type))}" style="width:100%;height:325px;object-fit:contain"></div>`).join('')}</div>
    <p>Video · sampled every 5 seconds</p><img src="${dataUrl(contact)}" style="width:1160px;height:310px;object-fit:contain"></body>`);
  await art.close();
  console.log(`wrote ${out}`);
} finally {
  await browser.close();
  if (source !== repo) run('git', ['worktree', 'remove', '--force', source]);
  rmSync(work, { recursive: true, force: true });
}

/** Title → song select → tier → play, with the same taps and holds a player uses. */
async function startSong(page) {
  await page.waitForFunction(() => window.bbm?.ready, null, { timeout: 60_000 });
  await page.keyboard.press('KeyJ');
  for (let i = 0; i < GAME.song; i++) await page.keyboard.press('KeyJ');
  await page.keyboard.press('KeyC');
  await page.keyboard.press('KeyC');
  await page.waitForFunction(() => window.bbm.screen.name === 'play');
}

/** Title and gameplay screenshots, then the video snap, each from a fresh run of the built game. */
async function capture() {
  const errors = [];
  const page = await browser.newPage({ viewport: SCREEN, deviceScaleFactor: 1 });
  page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(url);
  await page.waitForFunction(() => window.bbm?.ready, null, { timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: image('Screenshot - Game Title') });
  await startSong(page);
  await page.waitForFunction((t) => window.bbm.heardTime() >= t, GAME.stillAt, { timeout: 120_000 });
  await page.screenshot({ path: image('Screenshot - Gameplay') });
  await page.close();
  if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);

  // Video snap: record a fresh run, then cut everything before the song starts off the front.
  const videoDir = join(work, 'video');
  const context = await browser.newContext({ viewport: SCREEN, deviceScaleFactor: 1, recordVideo: { dir: videoDir, size: SCREEN } });
  const started = Date.now();
  const vpage = await context.newPage();
  vpage.on('pageerror', (e) => errors.push(e.message));
  await vpage.goto(url);
  await startSong(vpage);
  const lead = (Date.now() - started) / 1000;
  const fps = await vpage.evaluate(() => new Promise((resolve) => {
    let frames = 0;
    const start = performance.now();
    (function tick(now) { frames++; if (now - start >= 1500) resolve(frames * 1000 / (now - start)); else requestAnimationFrame(tick); })(start);
  }));
  console.log(`video: ${fps.toFixed(1)} requestAnimationFrame fps`);
  await vpage.waitForTimeout(VIDEO_SECONDS * 1000);
  const play = await vpage.evaluate(() => ({ score: Math.round(window.bbm.session.play.score), counts: window.bbm.session.play.counts, screen: window.bbm.screen.name }));
  console.log('video run:', JSON.stringify(play));
  await context.close();
  if (errors.length) throw new Error(`page errors: ${errors.join('; ')}`);
  const webm = join(videoDir, readdirSync(videoDir)[0]);
  run(FFMPEG, ['-nostdin', '-loglevel', 'error', '-y', '-ss', lead.toFixed(2), '-i', webm, '-t', String(VIDEO_SECONDS),
    '-vf', 'scale=720:-2,fps=30', '-c:v', 'libx264', '-preset', 'slow', '-crf', '24', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', '-an',
    join(out, 'Videos/Arcade', `${name}.mp4`)]);
  writeFileSync(join(out, 'SOURCE.txt'), `${GAME.title} media captured from ${ref} (${commit}) by scripts/launchbox-media.mjs\n`);
}

/** Runs in the page: the title screen's two tilted, inked lines on a transparent canvas, trimmed to the ink. */
function drawLogo({ lines, ink, font }) {
  const c = document.createElement('canvas');
  c.width = 2400;
  c.height = 1000;
  const g = c.getContext('2d');
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.lineJoin = 'round';
  const sizes = [200, 250];
  const ys = [330, 600];
  lines.forEach(([text, color, tilt], i) => {
    const size = sizes[i];
    g.save();
    g.translate(c.width / 2, ys[i]);
    g.rotate(tilt);
    g.font = `${size}px ${font}`;
    g.lineWidth = size * 0.22;
    g.strokeStyle = ink;
    g.fillStyle = ink;
    g.fillText(text, size * 0.06, size * 0.08);
    g.strokeText(text, size * 0.06, size * 0.08);
    g.strokeText(text, 0, 0);
    g.fillStyle = color;
    g.fillText(text, 0, 0);
    g.restore();
  });
  const { data } = g.getImageData(0, 0, c.width, c.height);
  let [l, t, r, b] = [c.width, c.height, 0, 0];
  for (let i = 3; i < data.length; i += 4) {
    if (!data[i]) continue;
    const p = (i - 3) / 4;
    const px = p % c.width;
    const py = (p - px) / c.width;
    l = Math.min(l, px); r = Math.max(r, px); t = Math.min(t, py); b = Math.max(b, py);
  }
  const pad = 12;
  const o = document.createElement('canvas');
  o.width = r - l + 1 + pad * 2;
  o.height = b - t + 1 + pad * 2;
  o.getContext('2d').drawImage(c, l, t, r - l + 1, b - t + 1, pad, pad, r - l + 1, b - t + 1);
  return o.toDataURL('image/png');
}

async function compose(page, file, width, height, html) {
  await page.setViewportSize({ width, height });
  await page.setContent(`<!doctype html><style>${fontFace}*{box-sizing:border-box}html,body{margin:0;width:${width}px;height:${height}px;overflow:hidden}</style>${html}`);
  await page.evaluate(() => Promise.all([document.fonts.ready, ...[...document.images].map((i) => i.decode())]));
  await page.screenshot({ path: file });
}

function boxFront({ logo, play }) {
  return `<div style="position:relative;width:1000px;height:1500px;background:${dark};overflow:hidden;border:14px solid ${ink}">
    <div style="position:absolute;left:-25px;top:${GAME.scene.boxTop}px;width:1050px;bottom:0;overflow:hidden">
      <img src="${play}" style="position:absolute;left:0;top:-${GAME.scene.cropTop}px;width:1050px;height:1680px">
    </div>
    <div style="position:absolute;inset:0;background:linear-gradient(${dark} 0%, ${dark}ee 31%, transparent 40%, transparent 92%, ${dark} 100%)"></div>
    <div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 60%, transparent 55%, ${dark}cc 100%)"></div>
    <img src="${logo}" style="position:absolute;left:50%;top:50px;width:880px;transform:translateX(-50%) rotate(-2deg);filter:drop-shadow(0 14px 0 ${ink}) drop-shadow(0 0 40px ${accent}aa)">
    <div style="position:absolute;left:0;right:0;top:385px;text-align:center;font:56px ${FONT};white-space:nowrap;color:${text};-webkit-text-stroke:12px ${ink};paint-order:stroke fill">${GAME.tagline}</div>
  </div>`;
}

function banner({ logo, play }) {
  return `<div style="position:relative;width:1000px;height:185px;background:${dark};overflow:hidden">
    <img src="${play}" style="position:absolute;left:0;top:-560px;width:1000px;filter:saturate(1.1)">
    <div style="position:absolute;inset:0;background:linear-gradient(90deg, ${dark}f2 0%, ${dark}c0 45%, transparent 100%)"></div>
    <img src="${logo}" style="position:absolute;left:36px;top:50%;height:160px;transform:translateY(-50%);filter:drop-shadow(0 6px 0 ${ink})">
  </div>`;
}

function fanart({ play }) {
  return `<div style="position:relative;width:${SCREEN.width}px;height:${SCREEN.height}px;background:${dark};overflow:hidden">
    <img src="${play}" style="position:absolute;width:${SCREEN.width * 1.9}px;height:${SCREEN.height * 1.9}px;left:${-(SCREEN.width * 0.95 - SCREEN.width / 2)}px;top:${-(GAME.scene.focusY * 1.9 - SCREEN.height / 2)}px;filter:blur(3px) saturate(1.2) brightness(0.72)">
    <div style="position:absolute;inset:0;background:radial-gradient(ellipse at 50% 50%, transparent 30%, ${dark}d9 95%)"></div>
  </div>`;
}
