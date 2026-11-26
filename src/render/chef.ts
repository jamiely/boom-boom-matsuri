/**
 * Bonbon, the tomato chef, with one distinct animation per cooking action. Self-contained: poses, props, smears and
 * particles all live here and are drawn in `draw`. Times are real seconds (performance clock).
 *
 * Local space: (0, 0) is the counter centre at the chef's feet, x right, y down; at scale 1 the chef is about 440 wide
 * and 380 tall. The pose of each frame is a pure function of time: a base pose (idle, then the continuous whisk /
 * simmer / knead states blended in by weight) with the one-shot acts layered on top in start order. A newer act fades
 * older ones out over 0.1 s, so interruptions never pop. Smears re-evaluate the pose a few milliseconds back.
 */
import { PALETTE as C, easeOutBack } from './fx';

export type ChefMove = 'chop' | 'flip' | 'whisk' | 'simmer' | 'knead' | 'singed' | 'miss';
type Slot = ChefMove | 'puff' | 'pop';
type Tool = 'knife' | 'spatula' | 'whisk' | 'ladle' | 'pan' | 'fist' | 'open';
type Eyes = 'dot' | 'closed' | 'happy' | 'squeeze' | 'shock' | 'determined' | 'sparkle' | 'wide';
type Mouth = 'smile' | 'grin' | 'o' | 'wavy' | 'grit' | 'ahh' | 'cough';
interface Hand { x: number; y: number; a: number; tool: Tool }
interface Pose {
  y: number; sx: number; sy: number; rot: number; l: Hand; r: Hand;
  eyes: Eyes; mouth: Mouth; lookX: number; lookY: number; soot: number; sweat: number; shades: number;
}
type BitKind = 'slice' | 'fleck' | 'steam' | 'smoke' | 'flour' | 'spark' | 'sweat' | 'ring';
interface Bit { kind: BitKind; x: number; y: number; vx: number; vy: number; grav: number; drag: number; size: number; grow: number; spin: number; ang: number; color: string; born: number; life: number }

const clamp01 = (u: number) => Math.max(0, Math.min(1, u));
const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const smooth = (u: number) => { const v = clamp01(u); return v * v * (3 - 2 * v); };
const easeIn = (u: number) => clamp01(u) ** 2;
const rand = (a: number, b: number) => a + Math.random() * (b - a);
/** Weight of a one-shot of length `dur`, `t` seconds in: quick fade in, eased fade out. */
const env = (t: number, dur: number, fin = 0.04, fout = 0.15) => t < 0 || t > dur ? 0 : smooth(t / fin) * (1 - smooth((t - dur + fout) / fout));
/** Unit vector of a tool angle: 0 points up, positive turns clockwise. */
const dirOf = (a: number) => ({ x: Math.sin(a), y: -Math.cos(a) });
const wobble = (t: number, freq: number, decay: number) => t < 0 ? 0 : Math.exp(-t * decay) * Math.cos(t * freq);

const DUR: Record<Slot, number> = { chop: 0.42, flip: 1.15, whisk: 0.16, simmer: 0.45, knead: 0.4, singed: 1.25, miss: 0.62, puff: 0.75, pop: 0.95 };
const SLOTS = Object.keys(DUR) as Slot[];
const TOP = -40;            // counter top
const PIVOT = -34;          // body squash pivot (bottom of the tomato, just behind the counter)
const FACE_Y = -110;        // face centre in body space
const BOWL_X = -100, POT_X = 0;
const FLIP_LAUNCH = 0.17, FLIP_CATCH = 0.8;
const TOOL_LEN: Record<Tool, number> = { knife: 132, spatula: 140, whisk: 120, ladle: 150, pan: 160, fist: 0, open: 0 };
const INK = C.ink, STEEL = '#dfe6f0', WOOD = '#9a5a33', DOUGH = '#f6dca6', SOOT = '#3b2b3a';

const clonePose = (p: Pose): Pose => ({ ...p, l: { ...p.l }, r: { ...p.r } });
function mix(p: Pose, q: Pose, w: number): Pose {
  if (w <= 0) return p;
  if (w >= 1) return q;
  const hand = (a: Hand, b: Hand): Hand => ({ x: lerp(a.x, b.x, w), y: lerp(a.y, b.y, w), a: lerp(a.a, b.a, w), tool: w > 0.5 ? b.tool : a.tool });
  const pick = w > 0.5 ? q : p;
  return {
    y: lerp(p.y, q.y, w), sx: lerp(p.sx, q.sx, w), sy: lerp(p.sy, q.sy, w), rot: lerp(p.rot, q.rot, w), l: hand(p.l, q.l), r: hand(p.r, q.r),
    eyes: pick.eyes, mouth: pick.mouth, lookX: lerp(p.lookX, q.lookX, w), lookY: lerp(p.lookY, q.lookY, w),
    soot: lerp(p.soot, q.soot, w), sweat: lerp(p.sweat, q.sweat, w), shades: lerp(p.shades, q.shades, w),
  };
}

/** Where the right hand holds the pan during a flip, `t` seconds in: dip, flick, sweep across, catch. */
function flipHand(t: number) {
  const dip = smooth(t / 0.1) * (1 - smooth((t - 0.1) / 0.07));
  const flick = smooth((t - 0.09) / 0.08) * (1 - smooth((t - 0.3) / 0.25));
  const sweep = smooth((t - 0.3) / 0.42) * (1 - smooth((t - FLIP_CATCH - 0.1) / 0.25));
  const caught = t > FLIP_CATCH ? Math.sin((t - FLIP_CATCH) * 16) * Math.exp(-(t - FLIP_CATCH) * 7) : 0;
  return { x: 112 - sweep * 12, y: -110 + dip * 26 - flick * 80 - sweep * 30 + caught * 30, a: Math.PI / 2 - flick * 0.5 + dip * 0.25 + caught * 0.3, dip, flick, sweep, caught };
}
const panCentre = (h: { x: number; y: number; a: number }) => { const d = dirOf(h.a); return { x: h.x + d.x * 100, y: h.y + d.y * 100 }; };
const LAUNCH = panCentre(flipHand(FLIP_LAUNCH)), CATCH = panCentre(flipHand(FLIP_CATCH));
/** The airborne pancake, u = 0..1 of its flight. */
const pancakeAt = (u: number) => ({ x: lerp(LAUNCH.x, CATCH.x, u) - Math.sin(u * Math.PI) * 190, y: lerp(LAUNCH.y, CATCH.y, u) - 450 * 4 * u * (1 - u), spin: u * Math.PI * 4 });
/** Dough press: 0 rest, 1 fully pushed, negative springs taller. */
const press = (t: number) => t < 0 ? 0 : t < 0.05 ? smooth(t / 0.05) : wobble(t - 0.05, 22, 9);

export class Chef {
  /** A hold note is being held. */
  simmering = false;
  /** A drumroll is running. */
  whisking = false;
  /** 0..1 how full the whisk bowl is. */
  bowl = 0;
  /** 0..1 how puffed the knead dough is; 1 pops it out as a loaf. */
  dough = 0;
  /** 0 none, 1..3 combo tier. */
  hype = 0;

  private now = 0;
  private beat = 0;
  private last = {} as Record<Slot, number>;
  private chopL = -99;
  private chopR = -99;
  private wWhisk = 0;
  private wSimmer = 0;
  private wKnead = 0;
  private hypeW = 0;
  private phase = 0;
  private phaseTarget = 0;
  private phaseHist: [number, number][] = [];
  private wasSimmering = false;
  private prevDough = 0;
  private popAt = -99;
  private hatA = 0; private hatV = 0; private hatS = 0; private hatSV = 0; private jig = 0; private jigV = 0;
  private kicks: { at: number; hat: number; hatS: number; jig: number }[] = [];
  private bits: Bit[] = [];
  private held = { l: { tool: 'knife' as Tool, at: -99 }, r: { tool: 'spatula' as Tool, at: -99 } };

  constructor() { this.reset(); }

  reset() {
    this.simmering = false; this.whisking = false; this.bowl = 0; this.dough = 0; this.hype = 0;
    for (const s of SLOTS) this.last[s] = -99;
    this.chopL = this.chopR = this.popAt = -99;
    this.wWhisk = this.wSimmer = this.wKnead = this.hypeW = 0;
    this.phase = this.phaseTarget = 0; this.phaseHist = [];
    this.wasSimmering = false; this.prevDough = 0;
    this.hatA = this.hatV = this.hatS = this.hatSV = this.jig = this.jigV = 0;
    this.kicks = []; this.bits = [];
    this.held = { l: { tool: 'knife', at: -99 }, r: { tool: 'spatula', at: -99 } };
  }

  act(move: ChefMove, side: -1 | 0 | 1, now: number) {
    this.now = Math.max(this.now, now);
    this.last[move] = now;
    switch (move) {
      case 'chop':
        for (const h of side === 0 ? [-1, 1] as const : [side]) {
          if (h < 0) this.chopL = now; else this.chopR = now;
          const hit = now + 0.035, veg = h < 0 ? '#ff8a3d' : '#7ccf52';
          for (let i = 0; i < 2; i++) this.bit('slice', h * 40, -66, h * rand(260, 460), -rand(420, 640), { born: hit, size: rand(10, 14), color: veg, grav: 1900, spin: rand(-20, 20), life: 0.75 });
          for (let i = 0; i < 3; i++) this.bit('fleck', h * 30, -62, rand(-160, 160), -rand(200, 420), { born: hit, size: rand(3, 6), color: C.cream, grav: 1600, life: 0.4 });
          this.kick(hit, -h * 1.6, -1.2, 0.7);
        }
        break;
      case 'flip':
        this.kick(now, 0, -1.2, 1);
        this.kick(now + FLIP_LAUNCH, 2.6, 2.4, -1.6);
        this.kick(now + FLIP_CATCH, -2, -2.2, 1.8);
        for (let i = 0; i < 5; i++) this.bit('steam', LAUNCH.x, LAUNCH.y, rand(-120, 120), rand(-160, -40), { born: now + FLIP_LAUNCH, size: rand(10, 16), grow: 2.2, life: 0.5, drag: 3 });
        this.bit('ring', CATCH.x, CATCH.y, 0, 0, { born: now + FLIP_CATCH, size: 40, color: C.gold, life: 0.35 });
        for (let i = 0; i < 8; i++) this.bit('spark', CATCH.x, CATCH.y - 10, rand(-320, 320), -rand(150, 520), { born: now + FLIP_CATCH, size: rand(7, 12), color: i % 2 ? C.gold : C.cream, grav: 900, life: 0.6 });
        break;
      case 'whisk': {
        this.phaseTarget += 2.3;
        const bs = this.bowlScale(), rimY = TOP - 50 * bs;
        for (let i = 0; i < 2; i++) this.bit('fleck', BOWL_X + rand(-40, 40) * bs, rimY - 6, rand(-340, 340), -rand(320, 640), { size: rand(5, 9), color: C.cream, grav: 1700, life: 0.6 });
        this.kick(now, (Math.random() - 0.5) * 2, 0.3, 0.3);
        break;
      }
      case 'simmer':
        this.kick(now, 1.2, 1, 0.6);
        for (let i = 0; i < 4; i++) this.bit('spark', POT_X + rand(-60, 60), TOP - 90, rand(-200, 200), -rand(200, 380), { size: rand(6, 9), color: C.lanternHot, grav: 900, life: 0.4 });
        break;
      case 'knead': {
        const R = this.doughR();
        for (const s of [-1, 1]) for (let i = 0; i < 2; i++) this.bit('flour', s * R * 1.25, TOP - 12, s * rand(80, 220), -rand(30, 140), { born: now + 0.04, size: rand(8, 13), grow: 1.8, drag: 4, life: 0.55, grav: -40 });
        this.kick(now + 0.04, (Math.random() - 0.5) * 1.6, -1, 0.9);
        break;
      }
      case 'singed':
        this.kick(now, 3.4, 2.2, -1.4);
        this.bit('ring', 0, -150, 0, 0, { size: 70, color: C.lantern, life: 0.35 });
        for (let i = 0; i < 10; i++) this.bit('spark', rand(-60, 60), -200, rand(-420, 420), -rand(250, 620), { size: rand(6, 11), color: i % 2 ? C.lantern : C.lanternHot, grav: 1200, life: 0.5 });
        for (let i = 0; i < 6; i++) this.bit('smoke', rand(-80, 80), rand(-260, -120), rand(-90, 90), -rand(60, 160), { size: rand(14, 22), grow: 1.4, drag: 2, life: 0.9 });
        for (const c of [0.55, 0.85]) for (let i = 0; i < 3; i++) this.bit('smoke', 30, -128, rand(60, 200), rand(-90, 10), { born: now + c, size: rand(9, 14), grow: 1.6, drag: 3, life: 0.6 });
        break;
      case 'miss':
        this.kick(now, (Math.random() < 0.5 ? -1 : 1) * 2.4, -1, 1.2);
        this.bit('sweat', 66, -215, rand(130, 200), -rand(260, 340), { size: 9, color: '#9fe3ff', grav: 1500, life: 0.6 });
        break;
    }
  }

  update(dt: number) {
    this.now += dt;
    const now = this.now, k = 1 - Math.exp(-dt * 14);
    for (const kk of this.kicks) if (kk.at <= now) { this.hatV += kk.hat; this.hatSV += kk.hatS; this.jigV += kk.jig; }
    this.kicks = this.kicks.filter(kk => kk.at > now);
    this.hatV += (-170 * this.hatA - 9 * this.hatV) * dt; this.hatA += this.hatV * dt;
    this.hatSV += (-260 * this.hatS - 12 * this.hatSV) * dt; this.hatS += this.hatSV * dt;
    this.jigV += (-320 * this.jig - 13 * this.jigV) * dt; this.jig += this.jigV * dt;

    const popped = this.dough >= 0.999 && now - this.popAt < 30;
    const kneading = now - this.last.knead < 1 && !popped;
    this.wWhisk += ((this.whisking ? 1 : 0) - this.wWhisk) * k;
    this.wSimmer += ((this.simmering ? 1 : 0) - this.wSimmer) * k;
    this.wKnead += ((kneading ? 1 : 0) - this.wKnead) * (popped ? 1 - Math.exp(-dt * 40) : k);
    this.hypeW += (Math.max(0, Math.min(3, this.hype)) - this.hypeW) * (1 - Math.exp(-dt * 6));

    if (this.whisking) this.phaseTarget += dt * 4;
    this.phase += (this.phaseTarget - this.phase) * (1 - Math.exp(-dt * 28));
    this.phaseHist.push([now, this.phase]);
    this.phaseHist = this.phaseHist.filter(([t]) => now - t < 0.3);

    if (this.wasSimmering && !this.simmering) {
      this.last.puff = now; this.kick(now, 1, 1.6, -0.8);
      for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1; this.bit('steam', POT_X + s * rand(60, 90), TOP - 80, s * rand(80, 300), -rand(160, 380), { size: rand(10, 16), grow: 1.5, drag: 2.5, life: 0.8 }); }
    }
    this.wasSimmering = this.simmering;
    if (this.dough >= 0.999 && this.prevDough < 0.999) {
      const R = this.doughR();
      this.popAt = now; this.last.pop = now; this.kick(now, 2, 2, -1.4);
      this.bit('ring', 0, TOP - R, 0, 0, { size: R, color: C.gold, life: 0.35 });
      for (let i = 0; i < 12; i++) this.bit('spark', rand(-R, R), TOP - R, rand(-420, 420), -rand(260, 700), { size: rand(7, 12), color: i % 3 ? C.gold : C.cream, grav: 1100, life: 0.7 });
      for (let i = 0; i < 8; i++) this.bit('flour', rand(-R, R), TOP - R * 0.6, rand(-260, 260), -rand(40, 220), { size: rand(12, 18), grow: 1.6, drag: 3, life: 0.7 });
    }
    this.prevDough = this.dough;

    // Continuous emitters.
    const emit = (rate: number) => Math.random() < rate * dt;
    if (this.wSimmer > 0.5 && emit(10)) this.bit('steam', POT_X + rand(78, 96), TOP - 92, rand(20, 70), -rand(80, 130), { size: rand(9, 14), grow: 1.8, drag: 0.5, life: 1.2 });
    const singedT = now - this.last.singed;
    if (singedT < 1.6 && emit(14 * (1 - singedT / 1.6))) this.bit('smoke', rand(-40, 40), -350, rand(-30, 30), -rand(70, 130), { size: rand(10, 16), grow: 1.5, drag: 0.5, life: 1 });
    const h1 = clamp01(this.hypeW), h3 = clamp01(this.hypeW - 2);
    if (h1 > 0.5 && emit(2 + h3 * 14)) {
      const a = rand(0, Math.PI * 2), r = rand(120, 210);
      this.bit('spark', Math.cos(a) * r, -170 + Math.sin(a) * r * 0.9, 0, -rand(20, 80), { size: rand(6, 12), color: Math.random() < 0.5 ? C.gold : C.cream, grav: 0, life: 0.7 });
    }

    const keep: Bit[] = [];
    for (const b of this.bits) {
      if (now < b.born) { keep.push(b); continue; }
      if (now - b.born > b.life) continue;
      b.vy += b.grav * dt;
      const d = Math.exp(-b.drag * dt);
      b.vx *= d; b.vy *= d;
      b.x += b.vx * dt; b.y += b.vy * dt; b.ang += b.spin * dt;
      keep.push(b);
    }
    this.bits = keep.length > 400 ? keep.slice(-400) : keep;
  }

  draw(g: CanvasRenderingContext2D, x: number, y: number, scale: number, now: number, beat: number) {
    this.now = now; this.beat = beat;
    const P = this.pose(now);
    for (const side of ['l', 'r'] as const) if (P[side].tool !== this.held[side].tool) this.held[side] = { tool: P[side].tool, at: now };
    g.save();
    g.translate(x, y); g.scale(scale, scale);
    g.lineJoin = 'round'; g.lineCap = 'round';
    this.drawFlames(g, P, now);
    this.drawBody(g, P, now);
    this.drawCounter(g);
    this.drawBoard(g, now);
    this.drawPropsBack(g, now);
    this.drawSmears(g, now);
    this.drawArms(g, P, now);
    this.drawPropsFront(g, now);
    this.drawAirborne(g, now);
    this.drawBits(g, now);
    g.restore();
  }

  // ---------------------------------------------------------------- pose

  private pose(t: number): Pose {
    let p = this.basePose(t);
    if (this.wKnead > 0.001) p = mix(p, this.kneadPose(t, p), this.wKnead);
    if (this.wSimmer > 0.001) p = mix(p, this.simmerPose(t, p), this.wSimmer);
    if (this.wWhisk > 0.001) p = mix(p, this.whiskPose(t, p), this.wWhisk);
    const order = SLOTS.filter(s => t - this.last[s] < DUR[s] && t >= this.last[s]).sort((a, b) => this.last[a] - this.last[b]);
    for (const s of order) {
      let w = s === 'chop' ? 1 : env(t - this.last[s], DUR[s]);
      for (const n of SLOTS) if (n !== s && this.last[n] > this.last[s]) w *= 1 - smooth((t - this.last[n]) / 0.1);
      if (w > 0.001) p = this.layer(s, t, p, w);
    }
    return p;
  }

  private basePose(t: number): Pose {
    const beat = this.beat, ph = ((beat % 1) + 1) % 1;
    const h1 = clamp01(this.hypeW), h2 = clamp01(this.hypeW - 1), h3 = clamp01(this.hypeW - 2);
    const hop = Math.sin(ph * Math.PI) * 9 * (1 + h2 * 1.4 + h3 * 0.5);
    const land = Math.exp(-ph * 10) * (0.06 + h2 * 0.05);
    const breath = Math.sin(t * 2.3) * 0.018;
    const blink = t % 3.3 < 0.11 || (t % 7.1 > 0.2 && t % 7.1 < 0.3);
    const pump = Math.sin(beat * Math.PI);
    const l: Hand = { x: lerp(-150, -180, h2), y: lerp(-84 - hop * 0.5, -250 - Math.max(0, pump) * 45, h2), a: lerp(-0.25 + Math.sin(t * 2.3) * 0.05, -0.5 - Math.max(0, pump) * 0.3, h2), tool: 'knife' };
    const r: Hand = { x: lerp(150, 180, h2), y: lerp(-84 - hop * 0.5, -250 - Math.max(0, -pump) * 45, h2), a: lerp(0.25 - Math.sin(t * 2.3) * 0.05, 0.5 + Math.max(0, -pump) * 0.3, h2), tool: 'spatula' };
    return {
      y: -hop, sx: 1 + land - breath + this.jig, sy: 1 - land + breath - this.jig, rot: Math.sin(beat * Math.PI) * 0.035 * (1 + h2), l, r,
      eyes: blink ? 'closed' : h1 > 0.5 ? 'sparkle' : 'dot', mouth: h2 > 0.5 ? 'grin' : 'smile',
      lookX: Math.sin(t * 0.7) * 0.3, lookY: 0, soot: 0, sweat: 0, shades: h3,
    };
  }

  private phaseAt(t: number) {
    const h = this.phaseHist;
    if (!h.length || t >= h[h.length - 1]![0]) return this.phase;
    for (let i = h.length - 1; i > 0; i--) {
      const [t1, p1] = h[i]!, [t0, p0] = h[i - 1]!;
      if (t >= t0) return lerp(p0, p1, (t - t0) / Math.max(1e-6, t1 - t0));
    }
    return h[0]![1];
  }

  private bowlScale() { return 0.9 + clamp01(this.bowl) * 0.45; }
  private doughR() { return 34 + clamp01(this.dough) * 52; }

  private whiskPose(t: number, p: Pose): Pose {
    const q = clonePose(p), ph = this.phaseAt(t), bs = this.bowlScale(), rimY = TOP - 50 * bs;
    q.l = { x: BOWL_X - 52 + Math.cos(ph) * 34 * bs, y: rimY - 96 + Math.sin(ph) * 10, a: Math.PI - 0.5 + Math.cos(ph) * 0.4, tool: 'whisk' };
    q.r = { x: BOWL_X + 72 * bs, y: rimY + 6, a: 0.9, tool: 'open' };
    q.y = 8 + Math.sin(t * 61) * 2; q.rot = -0.05 + Math.sin(ph) * 0.035; q.sx = p.sx + 0.03; q.sy = p.sy - 0.04;
    q.eyes = 'determined'; q.mouth = 'grit'; q.lookX = -0.4; q.lookY = 0.8;
    return q;
  }

  private simmerPose(t: number, p: Pose): Pose {
    const q = clonePose(p), sp = t * 4.6;
    q.r = { x: 112 + Math.cos(sp) * 22, y: -196 + Math.sin(sp) * 8, a: Math.PI + 0.38 + Math.cos(sp) * 0.14, tool: 'ladle' };
    q.l = { x: -122, y: -86, a: -0.4, tool: 'open' };
    q.y = 10 + Math.sin(sp) * 2; q.rot = 0.05 + Math.sin(sp) * 0.025; q.sx = 1.03 + this.jig; q.sy = 0.96 - this.jig;
    q.eyes = 'happy'; q.mouth = 'smile'; q.lookX = 0.3; q.lookY = 0.6;
    return q;
  }

  private kneadPose(t: number, p: Pose): Pose {
    const q = clonePose(p), R = this.doughR(), pr = press(t - this.last.knead);
    const top = TOP - 2 * R * 0.45 * (1 - 0.3 * pr);
    q.l = { x: -R * 0.55 * (1 + 0.25 * pr), y: top - 6, a: -0.15, tool: 'fist' };
    q.r = { x: R * 0.55 * (1 + 0.25 * pr), y: top - 6, a: 0.15, tool: 'fist' };
    q.y = 4 + pr * 10 - clamp01(this.dough) * 26; q.sx = 1.03 + pr * 0.06 + this.jig; q.sy = 0.96 - pr * 0.08 - this.jig;
    q.eyes = pr > 0.25 ? 'squeeze' : 'determined'; q.mouth = 'grit'; q.lookY = 0.7; q.lookX = 0;
    return q;
  }

  private layer(s: Slot, t: number, p: Pose, w: number): Pose {
    const u = t - this.last[s];
    let q = clonePose(p);
    switch (s) {
      case 'chop': {
        let impact = 0, newest = -1 as -1 | 1;
        for (const h of [-1, 1] as const) {
          const th = t - (h < 0 ? this.chopL : this.chopR), wh = env(th, DUR.chop) * w;
          if (wh <= 0.001) continue;
          const L = th < 0.035 ? 1 - easeIn(th / 0.035) : th < 0.07 ? 0 : easeOutBack(Math.min(1, (th - 0.07) / 0.22));
          const hand: Hand = { x: lerp(h * 110, h * 150, L), y: lerp(TOP - 22, -235, L), a: lerp(-h * 1.45, h * 0.55, L), tool: h < 0 ? 'knife' : 'spatula' };
          if (h < 0) q.l = mix(p, { ...p, l: hand }, wh).l; else q.r = mix(p, { ...p, r: hand }, wh).r;
          const hit = th > 0.035 ? Math.exp(-(th - 0.035) * 14) : 0;
          if (hit > impact) { impact = hit; newest = h; }
        }
        q.y = p.y + impact * 9; q.sy = p.sy - impact * 0.07; q.sx = p.sx + impact * 0.05; q.rot = p.rot + newest * impact * 0.07;
        if (impact > 0.4) { q.eyes = 'determined'; q.mouth = 'grin'; }
        return mix(p, q, Math.min(1, w * 3));
      }
      case 'flip': {
        const f = flipHand(u), land = u > FLIP_CATCH ? wobble(u - FLIP_CATCH, 18, 8) : 0;
        q.r = { x: f.x, y: f.y, a: f.a, tool: 'pan' };
        const cheer = smooth((u - FLIP_LAUNCH) / 0.15) * (1 - smooth((u - FLIP_CATCH - 0.1) / 0.25));
        q.l = { x: lerp(-140, -175, cheer), y: lerp(-90, -250 + Math.sin(u * 26) * 8, cheer), a: lerp(-0.3, -0.5, cheer), tool: 'open' };
        q.y = f.dip * 18 - f.flick * 36 + land * 16;
        q.sx = 1 + f.dip * 0.14 - f.flick * 0.13 + land * 0.15; q.sy = 1 - f.dip * 0.16 + f.flick * 0.22 - land * 0.17;
        q.rot = f.flick * 0.08 - f.sweep * 0.08;
        if (u < FLIP_LAUNCH) { q.eyes = 'determined'; q.mouth = 'grit'; }
        else if (u < FLIP_CATCH) {
          const c = pancakeAt((u - FLIP_LAUNCH) / (FLIP_CATCH - FLIP_LAUNCH));
          q.eyes = 'wide'; q.mouth = 'o'; q.lookX = clamp01((c.x + 200) / 400) * 2 - 1; q.lookY = Math.max(-1, Math.min(1, (c.y + 150) / 200));
        } else { q.eyes = 'happy'; q.mouth = 'ahh'; q.lookX = -0.2; q.lookY = 0.2; }
        break;
      }
      case 'whisk': {
        const j = Math.exp(-u * 20);
        q.y = p.y + j * 4; q.sy = p.sy - j * 0.03; q.sx = p.sx + j * 0.02;
        break;
      }
      case 'simmer': {
        q = this.simmerPose(t, p);
        const hop = Math.sin(clamp01(u / 0.3) * Math.PI);
        q.y -= hop * 14; q.sy += hop * 0.06; q.sx -= hop * 0.04; q.eyes = 'dot'; q.mouth = 'grin';
        break;
      }
      case 'knead': q = this.kneadPose(t, p); break;
      case 'puff': {
        const h = Math.sin(clamp01(u / 0.4) * Math.PI) * (1 - smooth((u - 0.4) / 0.35));
        q.y = p.y - h * 16; q.sy = p.sy + h * 0.08; q.sx = p.sx - h * 0.05; q.eyes = 'happy'; q.mouth = 'ahh'; q.lookY = -0.4;
        q.l = { x: -170, y: -150, a: -0.6, tool: p.l.tool }; q.r = { x: 170, y: -150, a: 0.6, tool: p.r.tool };
        break;
      }
      case 'pop': {
        const h = Math.sin(clamp01(u / 0.35) * Math.PI), land = u > 0.35 ? wobble(u - 0.35, 18, 8) : 0;
        q.y = p.y - h * 30 + land * 10; q.sy = p.sy + h * 0.12 - land * 0.1; q.sx = p.sx - h * 0.08 + land * 0.08;
        q.l = { x: -185, y: -265 + Math.sin(u * 30) * 6, a: -0.5, tool: 'open' }; q.r = { x: 185, y: -265 - Math.sin(u * 30) * 6, a: 0.5, tool: 'open' };
        q.eyes = 'happy'; q.mouth = 'ahh'; q.lookX = 0.6; q.lookY = 0.3;
        break;
      }
      case 'singed': {
        const hop = u < 0.3 ? Math.sin(u / 0.3 * Math.PI) : 0, land = u > 0.3 ? wobble(u - 0.3, 20, 9) : 0;
        const cough = [0.55, 0.85].reduce((a, c) => a + (u > c ? Math.exp(-(u - c) * 10) : 0), 0);
        const flail = 1 - smooth((u - 0.45) / 0.15);
        q.y = -hop * 50 + land * 12 + cough * 10; q.sy = 1 + hop * 0.2 - land * 0.14 - cough * 0.08; q.sx = 1 - hop * 0.12 + land * 0.12 + cough * 0.05;
        q.rot = Math.sin(u * 50) * 0.05 * flail + cough * 0.06;
        q.l = { x: lerp(-150, -195, flail), y: lerp(-90, -255 + Math.sin(u * 55) * 10, flail), a: lerp(-0.3, -0.7 + Math.sin(u * 45) * 0.4, flail), tool: p.l.tool };
        q.r = { x: lerp(lerp(150, 40, smooth((u - 0.45) / 0.1)), 195, flail), y: lerp(lerp(-90, -128, smooth((u - 0.45) / 0.1)), -255 - Math.sin(u * 55) * 10, flail), a: lerp(-0.6, 0.7 - Math.sin(u * 45) * 0.4, flail), tool: p.r.tool };
        q.eyes = u < 0.5 ? 'shock' : cough > 0.3 ? 'squeeze' : 'shock'; q.mouth = u < 0.5 ? 'o' : cough > 0.3 ? 'cough' : 'wavy';
        q.soot = 1; q.shades = 0; q.lookX = 0; q.lookY = 0;
        break;
      }
      case 'miss': {
        const wob = Math.sin(u * 28) * Math.exp(-u * 5), flinch = Math.exp(-u * 9) * smooth(u / 0.04);
        q.rot = wob * 0.2; q.y = 6 + Math.abs(wob) * 4 + flinch * 14; q.sx = 1 + wob * 0.05 + flinch * 0.12; q.sy = 0.95 - wob * 0.04 - flinch * 0.12;
        q.l = { x: -140, y: -60, a: -1.1 + wob * 0.2, tool: p.l.tool }; q.r = { x: 140, y: -60, a: 1.1 + wob * 0.2, tool: p.r.tool };
        q.eyes = 'squeeze'; q.mouth = 'wavy'; q.sweat = 1; q.shades = 0; q.lookX = 0; q.lookY = 0.2;
        break;
      }
    }
    return mix(p, q, w);
  }

  // ---------------------------------------------------------------- helpers

  private kick(at: number, hat: number, hatS: number, jig: number) { this.kicks.push({ at, hat, hatS, jig }); }

  private bit(kind: BitKind, x: number, y: number, vx: number, vy: number, o: Partial<Bit> = {}) {
    this.bits.push({ kind, x, y, vx, vy, grav: 0, drag: 0, size: 10, grow: 0, spin: 0, ang: Math.random() * 6, color: C.cream, born: this.now, life: 0.6, ...o });
  }

  private toWorld(P: Pose, lx: number, ly: number) {
    const c = Math.cos(P.rot), s = Math.sin(P.rot), X = lx * P.sx, Y = ly * P.sy;
    return { x: X * c - Y * s, y: PIVOT + P.y + X * s + Y * c };
  }

  // ---------------------------------------------------------------- drawing

  private drawFlames(g: CanvasRenderingContext2D, P: Pose, now: number) {
    const h3 = clamp01(this.hypeW - 2);
    if (h3 < 0.02) return;
    g.save(); g.translate(0, PIVOT + P.y); g.rotate(P.rot); g.scale(P.sx, P.sy);
    const n = 11;
    for (const [color, k, lw] of [[C.boom, 1, 8], [C.lantern, 0.72, 0], [C.lanternHot, 0.45, 0]] as const) {
      for (let i = 0; i < n; i++) {
        const th = Math.PI * (0.92 + (i / (n - 1)) * 1.16), ex = Math.cos(th) * 112, ey = -100 + Math.sin(th) * 104;
        const flick = Math.sin(now * 13 + i * 1.9) * 0.5 + 0.5, len = (70 + flick * 60) * h3 * k * (i % 2 ? 0.8 : 1);
        const nx = Math.cos(th) * 0.55, ny = Math.sin(th) * 0.4 - 0.75, nl = Math.hypot(nx, ny);
        const tx = ex + (nx / nl) * len + Math.sin(now * 9 + i) * 10, ty = ey + (ny / nl) * len, bw = 26 * k + 8;
        g.beginPath();
        g.moveTo(ex - (ny / nl) * bw, ey + (nx / nl) * bw);
        g.quadraticCurveTo(ex + (nx / nl) * len * 0.5 - (ny / nl) * bw, ey + (ny / nl) * len * 0.5 + (nx / nl) * bw, tx, ty);
        g.quadraticCurveTo(ex + (nx / nl) * len * 0.5 + (ny / nl) * bw, ey + (ny / nl) * len * 0.5 - (nx / nl) * bw, ex + (ny / nl) * bw, ey - (nx / nl) * bw);
        g.closePath(); g.fillStyle = color; g.fill();
        if (lw) { g.strokeStyle = INK; g.lineWidth = lw; g.stroke(); }
      }
    }
    g.restore();
  }

  private drawBody(g: CanvasRenderingContext2D, P: Pose, now: number) {
    g.save(); g.translate(0, PIVOT + P.y); g.rotate(P.rot); g.scale(P.sx, P.sy);
    // Leaves peeking out under the hat
    g.fillStyle = '#5fbf4a'; g.strokeStyle = INK; g.lineWidth = 6;
    for (const s of [-1, 1]) { g.beginPath(); g.ellipse(s * 62, -186, 26, 10, s * -0.5 + (P.soot > 0.5 ? s * 0.6 : 0), 0, 7); g.fill(); g.stroke(); }
    // Tomato
    g.beginPath(); g.ellipse(0, -100, 106, 100, 0, 0, 7);
    g.fillStyle = C.boom; g.fill();
    g.save(); g.clip();
    g.fillStyle = 'rgba(120,20,60,0.22)'; g.beginPath(); g.ellipse(26, -40, 120, 90, 0, 0, 7); g.fill();
    if (P.soot > 0.02) { g.fillStyle = `rgba(59,43,58,${P.soot * 0.35})`; g.fillRect(-120, -210, 240, 220); }
    g.restore();
    g.strokeStyle = INK; g.lineWidth = 10; g.beginPath(); g.ellipse(0, -100, 106, 100, 0, 0, 7); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.beginPath(); g.ellipse(-56, -150, 24, 12, -0.7, 0, 7); g.fill();
    this.drawFace(g, P, now);
    this.drawHat(g, P, now);
    g.restore();
  }

  private drawHat(g: CanvasRenderingContext2D, P: Pose, now: number) {
    const frazzle = P.soot;
    g.save(); g.translate(0, -172);
    g.rotate(this.hatA + Math.sin(now * 2.8) * 0.04 - P.rot * 0.7);
    g.scale(1 - this.hatS * 0.4, 1 + this.hatS);
    const fill = frazzle > 0.5 ? '#a8999f' : C.cream;
    g.fillStyle = fill; g.strokeStyle = INK; g.lineWidth = 8;
    g.beginPath(); g.roundRect(-52, -86, 104, 96, 12); g.fill(); g.stroke();
    const puffs: [number, number, number][] = [[-40, -92, 32], [40, -92, 32], [-17, -118, 34], [20, -122, 33]];
    puffs.forEach(([px, py, r], i) => {
      const rr = r + Math.sin(now * 3 + i * 1.7) * 2;
      g.beginPath();
      if (frazzle > 0.3) {
        for (let k = 0; k <= 16; k++) { const a = (k / 16) * Math.PI * 2, j = k % 2 ? rr * 0.78 : rr * 1.08; g.lineTo(px + Math.cos(a) * j, py + Math.sin(a) * j); }
        g.closePath();
      } else g.arc(px, py, rr, 0, 7);
      g.fill(); g.stroke();
    });
    if (frazzle > 0.3) {
      g.fillStyle = SOOT; g.globalAlpha = frazzle;
      for (const [sx, sy, r] of [[-30, -100, 12], [24, -130, 9], [10, -40, 14], [-28, -50, 8]] as const) { g.beginPath(); g.arc(sx, sy, r, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    // Headband with a knot whose tails flap
    g.fillStyle = C.pik; g.lineWidth = 6;
    g.beginPath(); g.rect(-55, -16, 110, 22); g.fill(); g.stroke();
    const flap = Math.sin(now * 7) * 0.25 + this.hatV * 0.05;
    for (const k of [0, 1]) {
      g.save(); g.translate(52, -6); g.rotate(0.5 + k * 0.6 + flap * (k ? 1.3 : 1));
      g.beginPath(); g.moveTo(0, -6); g.lineTo(34, -12); g.lineTo(28, 2); g.lineTo(34, 12); g.lineTo(0, 6); g.closePath(); g.fill(); g.stroke();
      g.restore();
    }
    g.restore();
  }

  private drawFace(g: CanvasRenderingContext2D, P: Pose, now: number) {
    const s = 68, ex = s * 0.38, ey = -s * 0.16, er = s * 0.13;
    g.save(); g.translate(P.lookX * 10, FACE_Y + P.lookY * 8);
    g.fillStyle = 'rgba(255,190,200,0.75)';
    for (const sx of [-1, 1]) { g.beginPath(); g.ellipse(sx * s * 0.8, s * 0.2, 15, 9, 0, 0, 7); g.fill(); }
    if (P.soot > 0.02) {
      g.globalAlpha = P.soot * 0.92; g.fillStyle = SOOT;
      for (const [x, y, rx, ry] of [[-30, -8, 32, 21], [28, 6, 34, 23], [2, -30, 24, 14], [-6, 28, 28, 14], [-60, 16, 14, 10]] as const) { g.beginPath(); g.ellipse(x, y, rx, ry, 0.3, 0, 7); g.fill(); }
      g.globalAlpha = 1;
    }
    const covered = P.shades > 0.6 && (P.eyes === 'dot' || P.eyes === 'sparkle' || P.eyes === 'closed');
    g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 5;
    const px = P.lookX * er * 0.5, py = P.lookY * er * 0.5;
    if (!covered) for (const sx of [-1, 1]) {
      const x = sx * ex, y = ey;
      g.beginPath();
      switch (P.eyes) {
        case 'dot':
          g.arc(x + px, y + py, er, 0, 7); g.fill();
          g.fillStyle = C.cream; g.beginPath(); g.arc(x + px - er * 0.3, y + py - er * 0.35, er * 0.32, 0, 7); g.fill(); g.fillStyle = INK;
          break;
        case 'closed': g.moveTo(x - er, y); g.lineTo(x + er, y); g.stroke(); break;
        case 'happy': g.arc(x, y + er * 0.6, er * 1.15, Math.PI + 0.35, Math.PI * 2 - 0.35); g.stroke(); break;
        case 'squeeze': g.moveTo(x - sx * er, y - er); g.lineTo(x + sx * er * 0.8, y); g.lineTo(x - sx * er, y + er); g.stroke(); break;
        case 'shock':
          g.fillStyle = C.cream; g.arc(x, y, er * 1.55, 0, 7); g.fill(); g.lineWidth = 4; g.stroke();
          g.fillStyle = INK; g.beginPath(); g.arc(x, y, er * 0.42, 0, 7); g.fill(); g.lineWidth = 5;
          break;
        case 'determined':
          g.arc(x + px, y + py, er, 0, 7); g.fill();
          g.beginPath(); g.moveTo(x + sx * er * 1.5, y - er * 2.4); g.lineTo(x - sx * er * 1.1, y - er * 1.3); g.stroke();
          break;
        case 'sparkle':
          g.arc(x, y, er * 1.5, 0, 7); g.fill();
          g.fillStyle = C.cream;
          g.beginPath(); g.arc(x - er * 0.4, y - er * 0.45, er * 0.55, 0, 7); g.fill();
          g.beginPath(); g.arc(x + er * 0.5, y + er * 0.45, er * 0.25, 0, 7); g.fill();
          g.fillStyle = INK;
          break;
        case 'wide':
          g.fillStyle = C.cream; g.arc(x, y, er * 1.5, 0, 7); g.fill(); g.lineWidth = 4; g.stroke();
          g.fillStyle = INK; g.beginPath(); g.arc(x + px * 1.6, y + py * 1.6, er * 0.7, 0, 7); g.fill(); g.lineWidth = 5;
          break;
      }
    }
    if (P.eyes === 'sparkle' && !covered) {
      const tw = 0.6 + Math.sin(now * 8) * 0.4;
      this.twinkle(g, ex + er * 2.2, ey - er * 1.6, 9 * tw, C.cream);
      this.twinkle(g, -ex - er * 2.4, ey - er * 0.6, 7 * (1.2 - tw), C.cream);
    }
    // Mouth
    const my = s * 0.24;
    g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 5;
    g.beginPath();
    switch (P.mouth) {
      case 'smile': g.arc(0, my - s * 0.14, s * 0.24, 0.3, Math.PI - 0.3); g.stroke(); break;
      case 'grin': case 'ahh': {
        const r = P.mouth === 'ahh' ? s * 0.33 : s * 0.27;
        g.arc(0, my - 6, r, 0, Math.PI); g.closePath(); g.fill(); g.stroke();
        g.save(); g.clip(); g.fillStyle = C.pink; g.beginPath(); g.ellipse(0, my - 6 + r * 0.85, r * 0.55, r * 0.4, 0, 0, 7); g.fill(); g.restore();
        break;
      }
      case 'o': g.ellipse(0, my, s * 0.1, s * 0.13, 0, 0, 7); g.fill(); break;
      case 'cough': g.ellipse(s * 0.06, my, s * 0.16, s * 0.09, 0, 0, 7); g.fill(); break;
      case 'wavy':
        for (let i = 0; i <= 6; i++) g.lineTo(-s * 0.27 + (i / 6) * s * 0.54, my - 4 + (i % 2 ? -5 : 5));
        g.stroke(); break;
      case 'grit':
        g.fillStyle = C.cream; g.roundRect(-s * 0.27, my - 12, s * 0.54, 20, 6); g.fill(); g.lineWidth = 4; g.stroke();
        g.beginPath(); g.moveTo(-s * 0.27, my - 2); g.lineTo(s * 0.27, my - 2); g.moveTo(-s * 0.09, my - 12); g.lineTo(-s * 0.09, my + 8); g.moveTo(s * 0.09, my - 12); g.lineTo(s * 0.09, my + 8); g.stroke();
        break;
    }
    if (P.sweat > 0.05) {
      g.save(); g.translate(s * 0.95, -s * 0.5 + (1 - P.sweat) * 10); g.scale(P.sweat, P.sweat);
      g.fillStyle = '#9fe3ff'; g.strokeStyle = INK; g.lineWidth = 4;
      g.beginPath(); g.moveTo(0, -18); g.bezierCurveTo(13, 0, 11, 11, 0, 11); g.bezierCurveTo(-11, 11, -13, 0, 0, -18); g.fill(); g.stroke();
      g.restore();
      g.strokeStyle = INK; g.lineWidth = 4; g.globalAlpha = P.sweat;
      for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(-s * 0.55 + k * 16, -s * 0.95); g.lineTo(-s * 0.5 + k * 16, -s * 0.75); g.stroke(); }
      g.globalAlpha = 1;
    }
    if (P.shades > 0.02) {
      const k = easeOutBack(clamp01(P.shades));
      g.save(); g.translate(0, ey); g.scale(k, k);
      g.fillStyle = INK; g.strokeStyle = INK; g.lineWidth = 5;
      g.beginPath(); g.moveTo(-ex - 46, -12); g.lineTo(ex + 46, -12); g.stroke();
      for (const sx of [-1, 1]) {
        g.beginPath(); g.moveTo(sx * 6, -14); g.lineTo(sx * (ex + 24), -14); g.lineTo(sx * (ex + 18), 10); g.quadraticCurveTo(sx * ex, 20, sx * 10, 6); g.closePath(); g.fill();
        const glint = ((now * 0.9 + (sx > 0 ? 0.15 : 0)) % 1.6) - 0.3;
        g.save(); g.clip(); g.strokeStyle = 'rgba(255,241,214,0.85)'; g.lineWidth = 6;
        g.beginPath(); g.moveTo(sx * (8 + glint * 60), 22); g.lineTo(sx * (22 + glint * 60), -18); g.stroke(); g.restore();
      }
      g.restore();
    }
    g.restore();
  }

  private twinkle(g: CanvasRenderingContext2D, x: number, y: number, r: number, color: string) {
    if (r <= 0.5) return;
    g.save(); g.translate(x, y); g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4, rr = i % 2 ? r * 0.28 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.restore();
  }

  private drawCounter(g: CanvasRenderingContext2D) {
    g.fillStyle = '#c0613a'; g.strokeStyle = INK; g.lineWidth = 8;
    g.beginPath(); g.roundRect(-225, TOP - 6, 450, 52, 12); g.fill(); g.stroke();
    g.fillStyle = '#e48a52'; g.fillRect(-219, TOP - 1, 438, 8);
  }

  private propPop(w: number) { return w < 0.01 ? 0 : easeOutBack(clamp01(w)); }

  private drawBoard(g: CanvasRenderingContext2D, now: number) {
    const k = this.propPop(1 - Math.max(this.wWhisk, this.wSimmer, this.wKnead));
    if (k <= 0) return;
    let thwack = 0;
    for (const at of [this.chopL, this.chopR]) { const t = now - at - 0.035; if (t > 0) thwack = Math.max(thwack, Math.exp(-t * 22)); }
    g.save(); g.translate(0, TOP); g.scale(k * (1 + thwack * 0.05), k * (1 - thwack * 0.3));
    g.fillStyle = '#e8b77a'; g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.roundRect(-118, -16, 236, 18, 6); g.fill(); g.stroke();
    g.fillStyle = '#c98f52'; g.fillRect(-112, -5, 224, 5);
    // A carrot (BOOM side) and a cucumber (PIK side), stubbier with each chop
    g.lineWidth = 5;
    g.fillStyle = '#ff8a3d'; g.beginPath(); g.ellipse(-62, -26, 40, 11, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#5fbf4a'; g.beginPath(); g.ellipse(-104, -28, 9, 6, -0.4, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#7ccf52'; g.beginPath(); g.ellipse(62, -26, 40, 12, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#c9f0a8'; g.beginPath(); g.ellipse(24, -26, 5, 9, 0, 0, 7); g.fill(); g.stroke();
    g.restore();
    // Impact burst where the blade lands
    for (const [h, at] of [[-1, this.chopL], [1, this.chopR]] as const) {
      const t = now - at - 0.035;
      if (t < 0 || t > 0.12) continue;
      const u = t / 0.12, cx = h * 30, cy = -60;
      g.strokeStyle = INK; g.lineWidth = 6 * (1 - u) + 1;
      for (let i = 0; i < 6; i++) {
        const a = Math.PI + (i / 5) * Math.PI, r0 = 26 + u * 30, r1 = 46 + u * 50;
        g.beginPath(); g.moveTo(cx + Math.cos(a) * r0, cy + Math.sin(a) * r0 * 0.7); g.lineTo(cx + Math.cos(a) * r1, cy + Math.sin(a) * r1 * 0.7); g.stroke();
      }
    }
  }

  private drawPropsBack(g: CanvasRenderingContext2D, now: number) {
    // Bowl interior and cream
    const kb = this.propPop(this.wWhisk);
    if (kb > 0) {
      const bs = this.bowlScale(), wob = Math.exp(-(now - this.last.whisk) * 18) * 0.07;
      g.save(); g.translate(BOWL_X, TOP); g.scale(kb * (1 + wob), kb * (1 - wob));
      const rx = 76 * bs, rim = -50 * bs;
      g.fillStyle = '#1e8f95'; g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.ellipse(0, rim, rx, rx * 0.26, 0, 0, 7); g.fill(); g.stroke();
      const mh = 6 + clamp01(this.bowl) * 80 * bs, sw = Math.sin(this.phase) * 8;
      g.fillStyle = C.cream; g.lineWidth = 6;
      g.beginPath(); g.moveTo(-rx * 0.88, rim);
      g.bezierCurveTo(-rx * 0.7, rim - mh * 0.9, -rx * 0.2, rim - mh, sw, rim - mh * 1.05);
      g.quadraticCurveTo(sw + 16, rim - mh * 1.25, sw + 4, rim - mh * 1.32);
      g.quadraticCurveTo(sw + 30, rim - mh * 1.05, rx * 0.3, rim - mh * 0.85);
      g.bezierCurveTo(rx * 0.6, rim - mh * 0.7, rx * 0.8, rim - mh * 0.3, rx * 0.88, rim);
      g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(43,21,51,0.3)'; g.lineWidth = 4;
      g.beginPath(); g.arc(sw * 0.5, rim - mh * 0.45, rx * 0.35, Math.PI * 1.1, Math.PI * 1.85); g.stroke();
      g.restore();
    }
    // Pot interior: bubbling broth
    const kp = this.propPop(this.wSimmer);
    if (kp > 0) {
      g.save(); g.translate(POT_X, TOP); g.scale(kp, kp);
      g.fillStyle = '#8a3b2c'; g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.ellipse(0, -72, 84, 18, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#c4613f';
      for (let i = 0; i < 4; i++) {
        const u = (now * 1.4 + i * 0.27) % 1, bx = -50 + i * 32;
        g.globalAlpha = 1 - u; g.beginPath(); g.arc(bx, -72, 4 + u * 7, 0, 7); g.fill();
      }
      g.globalAlpha = 1; g.restore();
    }
    // Dough ball
    const kd = this.propPop(this.wKnead), popped = this.dough >= 0.999 && now - this.popAt < 30;
    if (kd > 0 && !popped) {
      const R = this.doughR(), pr = press(now - this.last.knead), puff = Math.sin(now * 9) * 0.03 * this.dough;
      const sx = (1 + 0.25 * pr + puff) * kd, sy = (1 - 0.3 * pr - puff) * kd;
      g.save(); g.translate(0, TOP); g.scale(sx, sy);
      g.fillStyle = DOUGH; g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.ellipse(0, -R * 0.45, R * 1.6, R * 0.45, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.6)'; g.beginPath(); g.ellipse(-R * 0.7, -R * 0.68, R * 0.38, R * 0.1, -0.15, 0, 7); g.fill();
      g.fillStyle = 'rgba(201,143,82,0.5)';
      for (const [dx, dy] of [[0.3, -0.5], [-0.2, -0.3], [0.9, -0.35], [-1, -0.45]] as const) { g.beginPath(); g.arc(dx * R, dy * R, 3, 0, 7); g.fill(); }
      // Strain lines when it is nearly full
      if (this.dough > 0.7) {
        g.strokeStyle = INK; g.lineWidth = 4; g.globalAlpha = (this.dough - 0.7) / 0.3;
        for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * R * 1.62, -R * 0.75); g.lineTo(s * R * 1.82, -R * 0.95); g.moveTo(s * R * 1.7, -R * 0.4); g.lineTo(s * R * 1.95, -R * 0.42); g.stroke(); }
        g.globalAlpha = 1;
      }
      g.restore();
    }
  }

  private drawPropsFront(g: CanvasRenderingContext2D, now: number) {
    const kb = this.propPop(this.wWhisk);
    if (kb > 0) {
      const bs = this.bowlScale(), wob = Math.exp(-(now - this.last.whisk) * 18) * 0.07;
      g.save(); g.translate(BOWL_X, TOP); g.scale(kb * (1 + wob), kb * (1 - wob));
      const rx = 76 * bs, rim = -50 * bs;
      g.fillStyle = C.pik; g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.ellipse(0, rim, rx, -rim, 0, 0, Math.PI); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = C.cream; g.beginPath(); g.ellipse(0, rim + 2, rx - 4, -rim * 0.32, 0, 0.1, Math.PI - 0.1); g.ellipse(0, rim + 2, rx - 4, -rim * 0.18, 0, Math.PI - 0.1, 0.1, true); g.fill();
      g.fillStyle = 'rgba(255,255,255,0.4)'; g.beginPath(); g.ellipse(-rx * 0.5, rim * 0.35, rx * 0.14, -rim * 0.12, -0.4, 0, 7); g.fill();
      g.restore();
    }
    const kp = this.propPop(this.wSimmer);
    if (kp > 0) {
      g.save(); g.translate(POT_X, TOP); g.scale(kp, kp);
      // Flames licking the pot
      for (let i = 0; i < 5; i++) {
        const fx = -64 + i * 32, fh = 16 + Math.sin(now * 17 + i * 2.1) * 6;
        g.fillStyle = i % 2 ? C.lantern : C.lanternHot; g.strokeStyle = INK; g.lineWidth = 4;
        g.beginPath(); g.moveTo(fx - 11, 2); g.quadraticCurveTo(fx - 8, -fh * 0.6, fx, -fh); g.quadraticCurveTo(fx + 8, -fh * 0.6, fx + 11, 2); g.closePath(); g.fill(); g.stroke();
      }
      g.fillStyle = '#45385e'; g.strokeStyle = INK; g.lineWidth = 8;
      for (const s of [-1, 1]) { g.beginPath(); g.roundRect(s > 0 ? 80 : -104, -62, 24, 14, 6); g.fill(); g.stroke(); }
      g.beginPath(); g.moveTo(-90, -72); g.lineTo(-86, -10); g.quadraticCurveTo(-84, 0, -70, 0); g.lineTo(70, 0); g.quadraticCurveTo(84, 0, 86, -10); g.lineTo(90, -72);
      g.ellipse(0, -72, 90, 18, 0, 0, Math.PI); g.closePath(); g.fill(); g.stroke();
      g.strokeStyle = 'rgba(255,255,255,0.25)'; g.lineWidth = 6; g.beginPath(); g.moveTo(-66, -46); g.lineTo(-64, -16); g.stroke();
      // Lid: hinged on the left rim, the right edge rattling up and down
      const clank = Math.exp(-(now - this.last.simmer) * 7) * Math.abs(Math.sin((now - this.last.simmer) * 30));
      const rattle = Math.abs(Math.sin(now * 23)) * 0.08 + clank * 0.4;
      g.save(); g.translate(-86, -78); g.rotate(-0.12 - rattle);
      g.fillStyle = '#5a4b78'; g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.ellipse(82, 0, 86, 14, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
      g.beginPath(); g.ellipse(82, -16, 14, 8, 0, 0, 7); g.fill(); g.stroke();
      g.restore();
      if (rattle > 0.05) {
        g.strokeStyle = INK; g.lineWidth = 4;
        for (const k of [0, 1]) { g.beginPath(); g.moveTo(96 + k * 12, -104 - k * 8); g.lineTo(110 + k * 14, -112 - k * 10); g.stroke(); }
      }
      g.restore();
    }
  }

  /** The flipped pancake in flight and the popped loaf. */
  private drawAirborne(g: CanvasRenderingContext2D, now: number) {
    const u = now - this.last.flip;
    if (u > FLIP_LAUNCH && u < FLIP_CATCH) {
      const f = (u - FLIP_LAUNCH) / (FLIP_CATCH - FLIP_LAUNCH);
      for (let k = 4; k >= 0; k--) {
        const c = pancakeAt(Math.max(0, f - k * 0.035));
        g.globalAlpha = k ? 0.18 * (5 - k) / 5 : 1;
        this.pancake(g, c.x, c.y, c.spin, 1, 1);
      }
      g.globalAlpha = 1;
    }
    const t = now - this.popAt;
    if (t >= 0 && t < 1.9) {
      const fly = clamp01(t / 0.5), bounce = t > 0.5 ? Math.abs(Math.sin((t - 0.5) * 9)) * Math.exp(-(t - 0.5) * 5) : 0;
      const x = lerp(0, 150, fly), y = lerp(TOP - 60, TOP, fly) - 260 * 4 * fly * (1 - fly) - bounce * 50;
      const land = t > 0.5 ? wobble(t - 0.5, 20, 7) * 0.25 : 0, fade = 1 - smooth((t - 1.55) / 0.35);
      g.save(); g.translate(x, y); g.rotate(fly < 1 ? fly * Math.PI * 3 : 0); g.scale((1 + land) * fade, (1 - land) * fade);
      g.fillStyle = '#d98a3a'; g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.ellipse(0, -30, 62, 32, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = '#f2c46d'; g.beginPath(); g.ellipse(-6, -40, 46, 16, 0, 0, 7); g.fill();
      g.strokeStyle = '#8f4f1c'; g.lineWidth = 5;
      for (const k of [-24, 0, 24]) { g.beginPath(); g.moveTo(k - 8, -50); g.lineTo(k + 8, -30); g.stroke(); }
      g.restore();
    }
  }

  private pancake(g: CanvasRenderingContext2D, x: number, y: number, spin: number, sx: number, sy: number) {
    const face = Math.cos(spin);
    g.save(); g.translate(x, y); g.rotate(Math.sin(spin * 0.5) * 0.4); g.scale(sx, sy);
    g.fillStyle = face > 0 ? '#e8a54b' : '#f6cf7a'; g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.ellipse(0, 0, 50, 6 + 14 * Math.abs(face), 0, 0, 7); g.fill(); g.stroke();
    if (Math.abs(face) > 0.4) { g.fillStyle = face > 0 ? '#c7782c' : '#ffe6a6'; g.beginPath(); g.ellipse(-10, -2 * Math.sign(face), 20, 5 * Math.abs(face), 0, 0, 7); g.fill(); }
    g.restore();
  }

  /** Swooshes and ghost arms behind any fast-moving hand. */
  private drawSmears(g: CanvasRenderingContext2D, now: number) {
    const step = 0.009, samples = [0, 1, 2, 3, 4, 5].map(k => this.pose(now - k * step));
    const whisking = this.wWhisk > 0.5;
    for (const side of ['l', 'r'] as const) {
      const hands = samples.map(p => p[side]);
      const tips = hands.map(h => { const d = dirOf(h.a), len = Math.max(30, TOOL_LEN[h.tool]); return { x: h.x + d.x * len, y: h.y + d.y * len }; });
      let path = 0;
      for (let i = 1; i < tips.length; i++) path += Math.hypot(tips[i]!.x - tips[i - 1]!.x, tips[i]!.y - tips[i - 1]!.y);
      if (path < 45) continue;
      const a = clamp01((path - 45) / 120);
      g.fillStyle = `rgba(255,241,214,${0.55 * a})`;
      g.beginPath();
      tips.forEach((p, i) => i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y));
      for (let i = hands.length - 1; i >= 0; i--) { const h = hands[i]!, d = dirOf(h.a); g.lineTo(h.x + d.x * 30, h.y + d.y * 30); }
      g.closePath(); g.fill();
      // Ghost arms: more of them the faster it goes, many while whisking
      const n = whisking && side === 'l' ? 5 : Math.min(3, Math.floor(path / 60));
      for (let k = n; k >= 1; k--) {
        const P = whisking && side === 'l' ? this.pose(now - k * 0.014) : samples[Math.min(5, k + 1)]!;
        g.globalAlpha = 0.16 + 0.1 * (n - k) / n;
        this.arm(g, P, side === 'l' ? -1 : 1, '#ff8a94');
        this.tool(g, P[side], 1);
        this.glove(g, P[side]);
      }
      g.globalAlpha = 1;
      // Speed lines off the tip
      g.strokeStyle = `rgba(255,241,214,${0.8 * a})`; g.lineWidth = 4;
      const t0 = tips[0]!, t3 = tips[3]!;
      const dx = t0.x - t3.x, dy = t0.y - t3.y, l = Math.hypot(dx, dy) || 1;
      for (const o of [-14, 0, 14]) { g.beginPath(); g.moveTo(t3.x - (dy / l) * o, t3.y + (dx / l) * o); g.lineTo(t3.x - (dx / l) * 40 - (dy / l) * o, t3.y - (dy / l) * 40 + (dx / l) * o); g.stroke(); }
    }
  }

  private arm(g: CanvasRenderingContext2D, P: Pose, side: -1 | 1, color: string) {
    const H = side < 0 ? P.l : P.r, S = this.toWorld(P, side * 92, -90);
    const cx = (S.x + H.x) / 2 + side * 34, cy = (S.y + H.y) / 2 + 30;
    g.lineCap = 'round';
    g.strokeStyle = INK; g.lineWidth = 26; g.beginPath(); g.moveTo(S.x, S.y); g.quadraticCurveTo(cx, cy, H.x, H.y); g.stroke();
    g.strokeStyle = color; g.lineWidth = 14; g.beginPath(); g.moveTo(S.x, S.y); g.quadraticCurveTo(cx, cy, H.x, H.y); g.stroke();
  }

  private drawArms(g: CanvasRenderingContext2D, P: Pose, now: number) {
    const armColor = P.soot > 0.5 ? '#b8414d' : C.boom;
    this.arm(g, P, -1, armColor); this.arm(g, P, 1, armColor);
    for (const side of ['l', 'r'] as const) this.tool(g, P[side], easeOutBack(clamp01((now - this.held[side].at) / 0.18)));
    this.glove(g, P.l); this.glove(g, P.r);
  }

  private glove(g: CanvasRenderingContext2D, h: Hand) {
    const r = h.tool === 'fist' ? 25 : 19;
    g.fillStyle = C.cream; g.strokeStyle = INK; g.lineWidth = 6;
    g.beginPath(); g.arc(h.x, h.y, r, 0, 7); g.fill(); g.stroke();
    if (h.tool === 'fist') {
      g.lineWidth = 4;
      for (const k of [-8, 4]) { g.beginPath(); g.moveTo(h.x + k, h.y + 4); g.lineTo(h.x + k + 4, h.y + 16); g.stroke(); }
    }
  }

  private tool(g: CanvasRenderingContext2D, h: Hand, k: number) {
    if (h.tool === 'fist' || h.tool === 'open' || k <= 0) return;
    g.save(); g.translate(h.x, h.y);
    g.strokeStyle = INK; g.lineWidth = 6;
    if (h.tool === 'pan') {
      const d = dirOf(h.a), cx = d.x * 100, cy = d.y * 100;
      g.scale(k, k);
      g.strokeStyle = INK; g.lineWidth = 16; g.beginPath(); g.moveTo(-d.x * 10, -d.y * 10); g.lineTo(cx * 0.6, cy * 0.6); g.stroke();
      g.strokeStyle = '#6b5b7b'; g.lineWidth = 7; g.beginPath(); g.moveTo(-d.x * 10, -d.y * 10); g.lineTo(cx * 0.6, cy * 0.6); g.stroke();
      g.translate(cx, cy); g.rotate(h.a - Math.PI / 2);
      g.fillStyle = '#3a3346'; g.strokeStyle = INK; g.lineWidth = 7;
      g.beginPath(); g.ellipse(0, 6, 64, 24, 0, 0, Math.PI); g.lineTo(-64, 0); g.ellipse(0, 0, 64, 18, 0, Math.PI, 0); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#5a5068'; g.beginPath(); g.ellipse(0, 0, 54, 13, 0, 0, 7); g.fill();
      const u = this.now - this.last.flip;
      if (u <= FLIP_LAUNCH || u >= FLIP_CATCH) {
        const s = u >= FLIP_CATCH ? wobble(u - FLIP_CATCH, 24, 8) * 0.45 : 0;
        g.rotate(-(h.a - Math.PI / 2));
        this.pancake(g, 0, -6, 0, 0.9 * (1 + s), 0.9 * (1 - s));
      }
      g.restore();
      return;
    }
    g.rotate(h.a); g.scale(k, k);
    switch (h.tool) {
      case 'knife':
        g.fillStyle = WOOD; g.beginPath(); g.roundRect(-8, -40, 16, 46, 5); g.fill(); g.stroke();
        g.fillStyle = STEEL; g.beginPath(); g.moveTo(-9, -38); g.lineTo(-9, -116); g.quadraticCurveTo(-6, -134, 16, -132); g.lineTo(18, -38); g.closePath(); g.fill(); g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 4; g.beginPath(); g.moveTo(-1, -50); g.lineTo(-1, -110); g.stroke();
        break;
      case 'spatula':
        g.fillStyle = WOOD; g.beginPath(); g.roundRect(-7, -60, 14, 66, 5); g.fill(); g.stroke();
        g.fillStyle = '#a7b3c2'; g.beginPath(); g.roundRect(-29, -140, 58, 66, 9); g.fill(); g.stroke();
        g.lineWidth = 4; for (const x of [-11, 0, 11]) { g.beginPath(); g.moveTo(x, -128); g.lineTo(x, -92); g.stroke(); }
        break;
      case 'whisk':
        g.fillStyle = C.pik; g.beginPath(); g.roundRect(-8, -44, 16, 50, 6); g.fill(); g.stroke();
        for (const [w, lw, col] of [[1, 8, INK], [1, 3, STEEL]] as const) {
          g.strokeStyle = col; g.lineWidth = lw;
          for (const s of [0.45, 1]) {
            g.beginPath(); g.moveTo(-4, -42); g.bezierCurveTo(-28 * s * w, -70, -30 * s * w, -118, 0, -120);
            g.bezierCurveTo(30 * s * w, -118, 28 * s * w, -70, 4, -42); g.stroke();
          }
        }
        break;
      case 'ladle':
        g.fillStyle = '#a7b3c2';
        g.strokeStyle = INK; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, -130); g.stroke();
        g.strokeStyle = '#a7b3c2'; g.lineWidth = 5; g.beginPath(); g.moveTo(0, 4); g.lineTo(0, -130); g.stroke();
        g.strokeStyle = INK; g.lineWidth = 6; g.beginPath(); g.arc(-14, -136, 22, 0, Math.PI); g.closePath(); g.fill(); g.stroke();
        break;
    }
    g.restore();
  }

  private drawBits(g: CanvasRenderingContext2D, now: number) {
    for (const b of this.bits) {
      if (now < b.born) continue;
      const u = (now - b.born) / b.life, size = b.size * (1 + b.grow * u);
      g.save(); g.translate(b.x, b.y);
      switch (b.kind) {
        case 'slice':
          g.rotate(b.ang); g.globalAlpha = Math.min(1, 3 - u * 3);
          g.fillStyle = b.color; g.strokeStyle = INK; g.lineWidth = 4;
          g.beginPath(); g.ellipse(0, 0, size, size * 0.8, 0, 0, 7); g.fill(); g.stroke();
          g.fillStyle = 'rgba(255,241,214,0.7)'; g.beginPath(); g.arc(0, 0, size * 0.35, 0, 7); g.fill();
          break;
        case 'fleck':
          g.globalAlpha = Math.min(1, 2.5 - u * 2.5);
          g.fillStyle = b.color; g.strokeStyle = INK; g.lineWidth = 2.5;
          g.beginPath(); g.arc(0, 0, size, 0, 7); g.fill(); g.stroke();
          break;
        case 'steam': case 'flour':
          g.globalAlpha = (b.kind === 'steam' ? 0.7 : 0.85) * (1 - u) * Math.min(1, u * 8);
          g.fillStyle = b.kind === 'steam' ? C.cream : '#ffffff';
          g.beginPath(); g.arc(0, 0, size, 0, 7); g.arc(size * 0.7, size * 0.3, size * 0.7, 0, 7); g.fill();
          break;
        case 'smoke':
          g.globalAlpha = 0.85 * (1 - u) * Math.min(1, u * 8);
          g.fillStyle = '#6b5d70'; g.strokeStyle = INK; g.lineWidth = 3;
          g.beginPath(); g.arc(0, 0, size, 0, 7); g.fill(); g.stroke();
          g.fillStyle = '#8a7d8f'; g.beginPath(); g.arc(-size * 0.3, -size * 0.3, size * 0.4, 0, 7); g.fill();
          break;
        case 'spark':
          g.globalAlpha = 1 - u * u;
          g.rotate(b.ang);
          this.twinkle(g, 0, 0, size * (0.6 + Math.sin(u * 20) * 0.4), b.color);
          break;
        case 'sweat':
          g.rotate(Math.atan2(b.vy, b.vx) + Math.PI / 2); g.globalAlpha = 1 - u;
          g.fillStyle = b.color; g.strokeStyle = INK; g.lineWidth = 3;
          g.beginPath(); g.moveTo(0, -size * 1.6); g.bezierCurveTo(size, 0, size, size, 0, size); g.bezierCurveTo(-size, size, -size, 0, 0, -size * 1.6); g.fill(); g.stroke();
          break;
        case 'ring':
          g.globalAlpha = 1 - u; g.strokeStyle = b.color; g.lineWidth = 12 * (1 - u) + 2;
          g.beginPath(); g.ellipse(0, 0, size * (0.8 + u * 1.6), size * (0.5 + u), 0, 0, 7); g.stroke();
          break;
      }
      g.restore();
    }
    g.globalAlpha = 1;
  }
}
