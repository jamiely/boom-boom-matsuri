import { app } from 'electron';
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const pause = ms => new Promise(resolve => setTimeout(resolve, ms));

/** Real protocol, real Web Audio, real key events (F, J, C) through Electron's input pipeline. */
export function prepareSmoke(win, projectRoot) {
  const failures = [];
  win.webContents.on('console-message', details => { if (details.level === 'error') failures.push(details.message); });
  win.webContents.on('did-fail-load', (_event, code, description) => failures.push(`Page load failed: ${code} ${description}`));
  const evaluate = code => win.webContents.executeJavaScript(code, true);
  const screenshot = async name => {
    const file = path.join(projectRoot, 'dist_electron', name);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, (await win.webContents.capturePage()).toPNG());
    return file;
  };
  async function waitFor(check, description, timeout = 30_000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) { if (await check()) return; await pause(50); }
    const file = await screenshot('electron-smoke-failure.png');
    throw new Error(`Timed out waiting for ${description}; failures=${JSON.stringify(failures)}; screenshot=${file}`);
  }
  const press = async keyCode => {
    win.webContents.sendInputEvent({ type: 'keyDown', keyCode });
    await pause(40);
    win.webContents.sendInputEvent({ type: 'keyUp', keyCode });
    await pause(60);
  };
  return async () => {
    await win.loadURL('bbm://app/index.html?test');
    win.show();
    await waitFor(() => evaluate('Boolean(window.bbm?.ready)'), 'songs rendered', 60_000);
    await press('J');
    await waitFor(async () => (await evaluate('window.bbm.screen.name')) === 'select', 'a drum opens song select');
    // Start picks the song (the first one), then the tier, which begins it.
    await press('C');
    await waitFor(async () => (await evaluate('window.bbm.screen.pick')) === 'tier', 'start picks the song');
    await press('C');
    await waitFor(async () => (await evaluate('window.bbm.screen.name')) === 'play', 'start begins the song');
    assert.equal(await evaluate('window.bbm.audio.ctx.state'), 'running');
    // Press the first notes on time through the real key pipeline; at least some must be judged, none ignored.
    const notes = await evaluate('window.bbm.session.play.notes.slice(0, 6).map(n => ({ time: n.time, side: n.side ?? "left" }))');
    for (const n of notes) {
      await waitFor(async () => (await evaluate('window.bbm.heardTime()')) >= n.time - 0.02, `note at ${n.time}`, 20_000);
      await press(n.side === 'left' ? 'F' : 'J');
    }
    const result = await evaluate('(() => { const p = window.bbm.session.play; return { judged: p.counts.great + p.counts.good + p.counts.miss, hits: p.counts.great + p.counts.good, score: p.score } })()');
    assert.ok(result.judged >= 5, `presses were judged: ${JSON.stringify(result)}`);
    assert.ok(result.hits >= 3, `most on-time presses hit: ${JSON.stringify(result)}`);
    const file = await screenshot('electron-smoke.png');
    assert.deepEqual(failures, []);
    console.log(`[electron-smoke] passed: local assets, offline song render, audio running, real F/J/C key events judged ${JSON.stringify(result)}; screenshot=${file}`);
    app.quit();
  };
}
