/** `?chefs=1`: every chef animation looping side by side, plus one big chef cycling them all. For judging the art. */
import { Chef } from './chef';
import { PALETTE as C } from './fx';

const W = 1050, H = 1680, BPM = 120;
const FONT = "'Dela Gothic One', 'Arial Black', sans-serif";

/** One looping demo: timed one-shot events plus continuous state, both as functions of time within the loop. */
interface Demo {
  label: string;
  loop: number;
  events: [number, (c: Chef, now: number) => void][];
  state?: (c: Chef, t: number) => void;
}

const every = (from: number, to: number, step: number, fn: (c: Chef, now: number, i: number) => void) => {
  const out: Demo['events'] = [];
  for (let t = from, i = 0; t < to - 1e-6; t += step, i++) { const k = i; out.push([t, (c, n) => fn(c, n, k)]); }
  return out;
};

const idle: Demo = { label: 'idle', loop: 2, events: [] };
const chop: Demo = {
  label: 'chop L/R', loop: 1.2,
  events: [...every(0, 0.5, 0.125, (c, n, i) => c.act('chop', i % 2 ? 1 : -1, n)), [0.75, (c, n) => c.act('chop', -1, n)], [0.95, (c, n) => c.act('chop', 1, n)]],
};
const flip: Demo = { label: 'flip', loop: 1.4, events: [[0, (c, n) => c.act('flip', 0, n)]] };
const whisk: Demo = {
  label: 'whisk', loop: 3.2,
  events: every(0, 2.4, 1 / 13, (c, n) => { c.act('whisk', 0, n); c.bowl = Math.min(1, c.bowl + 1 / 30); }),
  state: (c, t) => { c.whisking = t < 2.4; if (t >= 2.4) c.bowl = 0; },
};
const simmer: Demo = {
  label: 'simmer', loop: 3, events: [[0, (c, n) => c.act('simmer', 0, n)]],
  state: (c, t) => { c.simmering = t < 2; },
};
const knead: Demo = {
  label: 'knead', loop: 4.2,
  events: every(0, 2.5, 0.25, (c, n) => { c.act('knead', 0, n); c.dough = Math.min(1, c.dough + 0.1); }),
  state: (c, t) => { if (t > 4) c.dough = 0; },
};
const singed: Demo = { label: 'singed', loop: 1.6, events: [[0, (c, n) => c.act('singed', 0, n)]] };
const miss: Demo = { label: 'miss', loop: 1.2, events: [[0, (c, n) => c.act('miss', 0, n)]] };
const hype: Demo = {
  label: 'hype 3', loop: 1.2, events: every(0, 1.2, 0.3, (c, n, i) => c.act('chop', i % 2 ? 1 : -1, n)),
  state: c => { c.hype = 3; },
};

/** The big chef runs the demos back to back, with the combo hype climbing through the tour. */
const tour: { demo: Demo; reps: number; hype: number }[] = [
  { demo: idle, reps: 1, hype: 0 }, { demo: chop, reps: 2, hype: 1 }, { demo: flip, reps: 2, hype: 1 }, { demo: whisk, reps: 1, hype: 2 },
  { demo: simmer, reps: 1, hype: 2 }, { demo: knead, reps: 1, hype: 2 }, { demo: singed, reps: 1, hype: 0 }, { demo: miss, reps: 2, hype: 0 },
  { demo: hype, reps: 3, hype: 3 },
];

class Player {
  private start = -1;
  private prev = -1;
  constructor(private readonly demo: Demo, readonly chef = new Chef()) {}

  step(now: number, dt: number) {
    if (this.start < 0) this.start = now;
    const { loop, events, state } = this.demo;
    const t = (now - this.start) % loop;
    if (t < this.prev) this.prev = -1;
    for (const [at, fn] of events) if (at > this.prev && at <= t) fn(this.chef, now - t + at);
    this.prev = t;
    state?.(this.chef, t);
    this.chef.update(dt);
  }
}

class Tour {
  readonly chef = new Chef();
  private start = -1;
  private seg = -1;
  private player: Player | null = null;
  label = '';
  private readonly length = tour.reduce((a, s) => a + s.demo.loop * s.reps, 0);

  step(now: number, dt: number) {
    if (this.start < 0) this.start = now;
    let t = (now - this.start) % this.length, i = 0;
    while (t >= tour[i]!.demo.loop * tour[i]!.reps) { t -= tour[i]!.demo.loop * tour[i]!.reps; i++; }
    const s = tour[i]!;
    if (i !== this.seg) {
      this.seg = i;
      this.chef.whisking = this.chef.simmering = false; this.chef.bowl = this.chef.dough = 0;
      this.player = new Player(s.demo, this.chef);
    }
    this.label = s.demo.label;
    this.chef.hype = s.hype;
    this.player!.step(now, dt);
    if (s.demo !== hype) this.chef.hype = s.hype;
  }
}

/** `&sheet=flip`: one loop of a move simulated at 60 fps, 16 evenly spaced frames in a grid, for frame-by-frame review. */
function contactSheet(g: CanvasRenderingContext2D, demo: Demo) {
  g.fillStyle = C.violet; g.fillRect(0, 0, W, H);
  const p = new Player(demo), frames = 16, dt = 1 / 60, steps = Math.round(demo.loop / dt);
  const shots = new Map(Array.from({ length: frames }, (_, f) => [Math.round((f / frames) * steps), f]));
  for (let i = 0; i <= steps; i++) {
    const now = 100 + i * dt;
    p.step(now, dt);
    const f = shots.get(i);
    if (f !== undefined) {
      const cx = (f % 4 + 0.5) * (W / 4), cy = 330 + Math.floor(f / 4) * 400;
      p.chef.draw(g, cx, cy, 0.55, now, now * BPM / 60);
      g.font = `22px ${FONT}`; g.fillStyle = C.cream; g.textAlign = 'center';
      g.fillText(`${(now - 100).toFixed(2)}s`, cx, cy + 40);
    }
  }
}

export function chefGallery(parent: HTMLElement) {
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = H;
  parent.append(canvas);
  const g = canvas.getContext('2d')!;
  const fit = () => {
    const s = Math.min(innerWidth / W, innerHeight / H);
    canvas.style.width = `${W * s}px`; canvas.style.height = `${H * s}px`;
  };
  fit(); addEventListener('resize', fit);

  const demos = [idle, chop, flip, whisk, simmer, knead, singed, miss, hype];
  const players = demos.map(d => new Player(d));
  const sheet = demos.find(d => d.label.startsWith(new URLSearchParams(location.search).get('sheet') ?? '-'));
  if (sheet) { contactSheet(g, sheet); return; }
  // For close inspection: `&move=flip` loops one move on the big chef, `&slow=0.25` slows the clock.
  const params = new URLSearchParams(location.search);
  const only = demos.find(d => d.label.startsWith(params.get('move') ?? '-'));
  const speed = Number(params.get('slow') ?? 1) || 1;
  const big = only ? Object.assign(new Player(only), { label: only.label }) : new Tour();
  const t0 = performance.now() / 1000;
  const clock = () => t0 + (performance.now() / 1000 - t0) * speed;
  const COLS = 3, CELL_W = W / COLS, ROW_Y = [370, 650, 930];
  let last = clock();

  const label = (text: string, x: number, y: number, size: number, color: string) => {
    g.font = `${size}px ${FONT}`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineJoin = 'round';
    g.strokeStyle = C.ink; g.lineWidth = Math.max(6, size * 0.22); g.strokeText(text, x, y);
    g.fillStyle = color; g.fillText(text, x, y);
  };

  const frame = () => {
    const now = clock(), dt = Math.min(0.05, now - last), beat = now * BPM / 60;
    last = now;
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, C.night); sky.addColorStop(0.6, C.violet); sky.addColorStop(1, '#b4508f');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    label('BONBON · CHEF MOVES', W / 2, 56, 46, C.gold);
    players.forEach((p, i) => {
      const cx = (i % COLS + 0.5) * CELL_W, y = ROW_Y[Math.floor(i / COLS)]!;
      g.fillStyle = 'rgba(43,21,51,0.28)';
      g.beginPath(); g.roundRect(cx - CELL_W / 2 + 10, y - 255, CELL_W - 20, 270, 22); g.fill();
      p.step(now, dt);
      p.chef.draw(g, cx, y, 0.5, now, beat);
      label(demos[i]!.label, cx, y - 228, 28, C.cream);
    });
    big.step(now, dt);
    g.fillStyle = 'rgba(43,21,51,0.28)';
    g.beginPath(); g.roundRect(20, 975, W - 40, H - 995, 28); g.fill();
    big.chef.draw(g, W / 2, 1620, 1, now, beat);
    label(big.label.toUpperCase(), W / 2, 1020, 44, C.lanternHot);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
}
