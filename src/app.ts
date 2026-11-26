import { TIERS, songSeconds, type Side, type Tier } from './core/chart';
import { OFFSETS_KEY, SongClock, beatError, parseOffsets, tapStats, type Anchor, type Offsets } from './core/clock';
import type { Hit } from './core/play';
import { Session } from './core/session';
import { AudioEngine } from './audio/engine';
import { renderSong } from './audio/render';
import { Juice, type Recipe, type Weight } from './juice/core';
import { H, LANE, Stage, W, type Mascot } from './render/stage';
import { PALETTE as C } from './render/fx';
import { pancakes } from './songs/pancakes';

/** Cabinet keys (see cabinet/BoomBoomMatsuri.cfg): huge buttons F and J, start buttons C and V. */
export const KEYS = { left: 'KeyF', right: 'KeyJ', start1: 'KeyC', start2: 'KeyV' } as const;
type Button = 'left' | 'right' | 'start1' | 'start2';
const BUTTON_OF: Record<string, Button> = { KeyF: 'left', KeyJ: 'right', KeyC: 'start1', KeyV: 'start2', ArrowLeft: 'left', ArrowRight: 'right' };

const RECIPES: Record<string, Partial<Record<Weight, Recipe>>> = {
  hit: { 1: { trauma: 0.12, kick: 0.25, punch: -1.2 }, 2: { trauma: 0.2, kick: 0.4, punch: -2 } },
  big: { 1: { trauma: 0.5, hitStop: 0.035, punch: -5, flash: { color: '#fff1d6', opacity: 0.35, fade: 0.18 } } },
  milestone: { 1: { trauma: 0.4, punch: -4, flash: { color: '#ffd166', opacity: 0.25, fade: 0.3 } } },
  clear: { 1: { trauma: 0.9, punch: -8, flash: { color: '#fff1d6', opacity: 0.6, fade: 0.5 } } },
};
const MILESTONES: [number, string, string][] = [[10, 'WOW!!', 'すごい!'], [25, 'WILD!!', 'やばい!'], [50, 'BONKERS!!', 'めちゃくちゃ!'], [100, 'FESTIVAL GOD!!!', 'かみさま!']];
const TIER_NAMES: Record<Tier, string> = { snack: 'SNACK', lunch: 'LUNCH', feast: 'FEAST' };
/** Stamp anchors in the gutters beside the lane, so stamps never cover the notes. */
const GUTTER = { left: (LANE.x - LANE.width / 2) / 2, right: W - (LANE.x - LANE.width / 2) / 2 };

type Screen =
  | { name: 'title' }
  | { name: 'select'; tier: number; holdStart: number | null }
  | { name: 'play' }
  | { name: 'results'; at: number; cleared: boolean; skipped: boolean }
  | { name: 'calibrate'; step: 'audio' | 'visual'; start: number; errors: number[] }
  | { name: 'buttons'; lit: Record<Button, number>; last: number };

export class Game {
  readonly audio = new AudioEngine();
  readonly stage: Stage;
  readonly juice = new Juice(RECIPES);
  screen: Screen = { name: 'title' };
  session: Session | null = null;
  buffer: AudioBuffer | null = null;
  offsets: Offsets = parseOffsets(localStorage.getItem(OFFSETS_KEY));
  readonly autoplay: boolean;
  private anchor: Anchor = { contextTime: 0, performanceTime: performance.now() };
  private held = new Set<string>();
  private mascot: Mascot = { squash: 0, mood: 'happy', arm: 0, armAt: -1 };
  private flashSide = 0;
  private flashAt = 0;
  private hitTimes = new Map<number, number>();
  private garnish = 0;
  private lastBeat = -1;
  private bothStartsSince: number | null = null;
  private botNext = 0;
  private lastFrame = performance.now();

  constructor(root: HTMLElement, opts: { autoplay?: boolean } = {}) {
    this.autoplay = Boolean(opts.autoplay);
    this.stage = new Stage(root);
    addEventListener('keydown', e => this.keydown(e));
    addEventListener('keyup', e => {
      this.held.delete(e.code);
      const b = BUTTON_OF[e.code];
      if (b === 'start1' || b === 'start2') this.startRelease(b);
      else if (b && this.screen.name === 'select') this.selectRelease();
    });
    addEventListener('blur', () => this.held.clear());
    root.addEventListener('pointerdown', e => {
      const side: Side = e.clientX < innerWidth / 2 ? 'left' : 'right';
      this.button(side, e.timeStamp);
    });
    addEventListener('pointerup', () => { if (this.screen.name === 'select') this.selectRelease(); });
    void renderSong(pancakes).then(b => { this.buffer = b; });
    requestAnimationFrame(this.frame);
  }

  get ready() { return this.buffer !== null; }

  private keydown(e: KeyboardEvent) {
    if (e.code === 'KeyM') { this.audio.toggleMute(); return; }
    if (e.code === 'KeyK' && !e.repeat) { this.openCalibration(); return; }
    if (e.code === 'KeyB' && !e.repeat) { this.openButtons(); return; }
    if (e.code === 'F11') {
      e.preventDefault();
      if (document.fullscreenElement) void document.exitFullscreen(); else void document.documentElement.requestFullscreen();
      return;
    }
    const b = BUTTON_OF[e.code];
    if (!b) return;
    e.preventDefault();
    // JoyToKey repeats must never count as hits: one physical press is one keydown.
    if (e.repeat || this.held.has(e.code)) return;
    this.held.add(e.code);
    this.button(b, e.timeStamp);
  }

  /** One physical press, with the event's own timestamp (ms, performance clock). */
  button(b: Button, stamp: number) {
    this.audio.unlock();
    const s = this.screen;
    if (s.name === 'buttons') { s.lit[b] = performance.now(); s.last = performance.now(); return; }
    if (s.name === 'calibrate') { this.calibratePress(b, stamp); return; }
    if (b === 'start1' || b === 'start2') {
      if (s.name === 'play') return;
      if (s.name === 'results') { if (this.canLeaveResults(s)) { this.audio.silence(); this.screen = { name: 'title' }; } return; }
      // On the title and song select a start acts when released, so holding both (the operator chord) does nothing.
      const other = b === 'start1' ? KEYS.start2 : KEYS.start1;
      if (this.held.has(other)) this.startChord = true;
      else if (!this.startDown) this.startChord = false;
      this.startDown = true;
      return;
    }
    const side = b as Side;
    if (s.name === 'title') { this.screen = { name: 'select', tier: 1, holdStart: null }; this.punchMascot(side); return; }
    if (s.name === 'select') { s.holdStart = performance.now(); this.punchMascot(side); return; }
    if (s.name === 'results') {
      if (!s.skipped && performance.now() - s.at > 1500) { s.skipped = true; return; }
      if (s.skipped) this.retry();
      return;
    }
    if (s.name === 'play' && this.session) {
      this.audio.hit(side === 'left' ? 'boom' : 'pik');
      this.punchMascot(side);
      const t = this.session.clock.pressAt(this.anchor, stamp);
      this.react(this.session.press(side, t), side);
    }
  }

  private startDown = false;
  private startChord = false;

  private startRelease(b: Button) {
    if (!this.startDown) return;
    const other = b === 'start1' ? KEYS.start2 : KEYS.start1;
    if (this.held.has(other)) return;
    this.startDown = false;
    if (this.startChord) { this.startChord = false; return; }
    const s = this.screen;
    if (s.name === 'title') this.screen = { name: 'select', tier: 1, holdStart: null };
    else if (s.name === 'select') this.startSong(TIERS[s.tier]!);
  }

  /** One-button menu: tap cycles the tier, hold 0.6 s picks it. */
  private selectRelease() {
    const s = this.screen;
    if (s.name !== 'select' || s.holdStart === null) return;
    if (performance.now() - s.holdStart < 600) s.tier = (s.tier + 1) % TIERS.length;
    s.holdStart = null;
  }

  private startSong(tier: Tier) {
    if (!this.buffer) return;
    this.session = new Session(pancakes, tier);
    this.beginPlay();
  }

  retry() {
    if (!this.session) return;
    this.beginPlay();
  }

  private beginPlay() {
    const at = this.audio.play(this.buffer!, 0.6);
    this.session!.begin(at, this.offsets.input);
    this.stage.fx.clear();
    this.hitTimes.clear();
    this.garnish = 0;
    this.lastBeat = -1;
    this.botNext = 0;
    this.mascot = { squash: 0, mood: 'happy', arm: 0, armAt: -1 };
    this.screen = { name: 'play' };
  }

  private punchMascot(side: Side) {
    this.mascot.arm = side === 'left' ? -1 : 1;
    this.mascot.armAt = performance.now() / 1000;
    this.mascot.squash = 1;
  }

  private react(hit: Hit | null, side: Side) {
    if (!hit || !this.session) return;
    const now = performance.now() / 1000, play = this.session.play, fx = this.stage.fx;
    const x = LANE.x, y = LANE.hitY, dir = { x: side === 'left' ? -1 : 1, y: 0.4 };
    if (hit.type === 'roll') {
      this.audio.hit('roll');
      fx.burst(x + (Math.random() - 0.5) * 120, y - 40, now, C.cream, 4, 'confetti', 380);
      this.juice.fire('hit', 1, dir);
      if (play.rollHits % 5 === 0) fx.stamp(`${play.rollHits}!`, GUTTER.right, y - 330, now, C.lanternHot, 76);
      return;
    }
    if (hit.type === 'half') {
      fx.ring(x, y, now, C.gold, 110);
      this.juice.fire('hit', 1, dir);
      return;
    }
    if (hit.type === 'chord' && hit.grade === 'miss') {
      this.hitTimes.set(hit.note, now);
      this.audio.hit('miss');
      this.mascot.mood = 'sweat';
      fx.stamp('oops', W / 2, 300, now, '#a9b6ff', 70, undefined, 0.5);
      return;
    }
    if (hit.type === 'chord') {
      this.hitTimes.set(hit.note, now);
      this.audio.hit('big');
      this.juice.fire('big', 1);
      this.flash(2);
      fx.burst(x, y, now, '#f2bd62', 24, 'slice', 900);
      fx.ring(x, y, now, C.gold, 140);
      fx.stamp(hit.grade === 'great' ? 'SIZZLE!!' : 'FLIP!', W / 2, 300, now, C.gold, hit.grade === 'great' ? 120 : 96, 'ジュワー!');
      this.garnish += 2;
      this.milestone(play.combo, now);
      return;
    }
    if (hit.type !== 'judged') return;
    this.hitTimes.set(hit.note, now);
    if (hit.grade === 'miss') {
      this.audio.hit('miss');
      this.mascot.mood = 'sweat';
      fx.stamp('oops', side === 'left' ? GUTTER.left : GUTTER.right, y - 330, now, '#a9b6ff', 54, undefined, 0.5);
      return;
    }
    const great = hit.grade === 'great';
    this.flash(side === 'left' ? -1 : 1);
    this.juice.fire('hit', great ? 2 : 1, dir);
    const color = side === 'left' ? C.boom : C.pik;
    fx.ring(x, y, now, great ? C.gold : color);
    fx.burst(x, y, now, color, great ? 10 : 5, 'slice', great ? 650 : 420);
    if (great) fx.burst(x, y, now, C.lanternHot, 6, 'spark', 700);
    fx.stamp(great ? 'GREAT!!' : 'GOOD!', side === 'left' ? GUTTER.left : GUTTER.right, y - 330, now, great ? C.lanternHot : C.cream, great ? 46 : 42,
      great ? 'イイネ!' : undefined, 0.45);
    this.garnish++;
    this.mascot.mood = play.combo >= 25 ? 'star' : 'happy';
    this.milestone(play.combo, now);
  }

  private milestone(combo: number, now: number) {
    for (const [n, word, sub] of MILESTONES) {
      if (combo !== n) continue;
      this.audio.hit('hey');
      this.juice.fire('milestone', 1);
      this.stage.fx.stamp(word, W / 2, 470, now, C.pink, 130, sub, 1.1);
      this.stage.fx.burst(W / 2, 470, now, C.mint, 40, 'confetti', 900);
    }
  }

  private flash(side: number) { this.flashSide = side; this.flashAt = performance.now(); }

  private canLeaveResults(s: Extract<Screen, { name: 'results' }>) { return performance.now() - s.at > 1500; }

  private finish() {
    const play = this.session!.play;
    const now = performance.now();
    this.screen = { name: 'results', at: now, cleared: play.cleared, skipped: false };
    if (play.cleared) {
      this.audio.fanfare();
      this.juice.fire('clear', 1);
    }
  }

  // Calibration ------------------------------------------------------------------------------------------------------

  openCalibration() {
    this.audio.silence();
    this.screen = { name: 'calibrate', step: 'audio', start: this.scheduleClicks(), errors: [] };
  }

  openButtons() {
    this.audio.silence();
    const now = performance.now();
    this.screen = { name: 'buttons', lit: { left: 0, right: 0, start1: 0, start2: 0 }, last: now };
  }

  private static PERIOD = 0.5;
  /** Schedules 20 metronome clicks (the first 4 are a count-in) and returns the context time of the first. */
  private scheduleClicks() {
    this.audio.silence();
    const start = this.audio.ctx.currentTime + 0.5;
    for (let i = 0; i < 20; i++) this.audio.click(start + i * Game.PERIOD, i % 4 === 0);
    return start;
  }

  private calibratePress(b: Button, stamp: number) {
    const s = this.screen;
    if (s.name !== 'calibrate') return;
    const done = s.errors.length >= 16;
    if (b === 'start1' || b === 'start2') {
      if (s.step === 'audio' && done) {
        this.save();
        this.screen = { name: 'calibrate', step: 'visual', start: this.scheduleClicks(), errors: [] };
      } else if (s.step === 'visual') { this.save(); this.audio.silence(); this.screen = { name: 'title' }; }
      return;
    }
    const nudge = b === 'left' ? -0.005 : 0.005;
    if (s.step === 'visual') { this.offsets.visual = round(this.offsets.visual + nudge); return; }
    if (done) { this.offsets.input = round(this.offsets.input + nudge); return; }
    const t = new SongClock(s.start, 0).pressAt(this.anchor, stamp);
    if (t < 4 * Game.PERIOD - 0.25) return; // count-in
    s.errors.push(beatError(t, Game.PERIOD));
    if (s.errors.length >= 16) this.offsets.input = round(tapStats(s.errors).median);
  }

  private save() { localStorage.setItem(OFFSETS_KEY, JSON.stringify(this.offsets)); }

  // Frame ------------------------------------------------------------------------------------------------------------

  private frame = (ms: number) => {
    const dt = Math.min(0.1, (ms - this.lastFrame) / 1000);
    this.lastFrame = ms;
    this.anchor = this.audio.anchor();
    const now = ms / 1000;
    this.juice.update(dt);
    this.stage.fx.update(dt, now);
    this.mascot.squash *= Math.exp(-dt / 0.06);
    const g = this.stage.g;
    g.save();
    const s = this.screen;
    if (s.name === 'play' || s.name === 'results') this.drawPlay(ms, now, s);
    else if (s.name === 'title' || s.name === 'select') this.drawTitle(now, s);
    else if (s.name === 'calibrate') this.drawCalibrate(now, s);
    else this.drawButtons(ms, s);
    g.restore();
    this.stage.flash(this.juice);
    this.checkOperatorHold(ms);
    requestAnimationFrame(this.frame);
  };

  /** Holding both start buttons for 3 s on the title opens calibration (kids won't wander in). */
  private checkOperatorHold(ms: number) {
    const both = this.held.has(KEYS.start1) && this.held.has(KEYS.start2);
    if (!both || (this.screen.name !== 'title' && this.screen.name !== 'select')) { this.bothStartsSince = null; return; }
    this.bothStartsSince ??= ms;
    if (ms - this.bothStartsSince > 3000) { this.bothStartsSince = null; this.openCalibration(); }
  }

  /** Song time heard right now. */
  heardTime(ms = performance.now()) { return this.session ? this.session.clock.heardAt(this.anchor, ms) : 0; }

  private drawPlay(ms: number, now: number, s: Extract<Screen, { name: 'play' | 'results' }>) {
    const session = this.session!, play = session.play, stage = this.stage;
    const t = this.heardTime(ms);
    const beat = t / (60 / pancakes.bpm);
    if (s.name === 'play') {
      if (this.autoplay) this.bot(t);
      for (const i of play.tick(t - this.offsets.input)) { this.hitTimes.set(i, now); this.mascot.mood = 'sweat'; }
      if (t > songSeconds(pancakes) + 0.3) this.finish();
    }
    if (Math.floor(beat) !== this.lastBeat && beat >= 0) { this.lastBeat = Math.floor(beat); }
    const g = stage.g;
    g.save();
    stage.camera(this.juice);
    stage.backdrop(Math.max(0, beat), now, 0.15);
    const flashAge = (ms - this.flashAt) / 120;
    stage.lane(Math.pow(1 - (Math.max(0, beat) % 1), 4), flashAge < 1 ? this.flashSide : 0);
    const tv = t + this.offsets.visual;
    stage.notes(play.notes.map((note, i) => ({ note, result: play.results[i] ?? null, hitAt: this.hitTimes.get(i) })), tv, now);
    stage.dish(Math.floor(this.garnish / 3), Math.min(3, Math.floor(play.maxCombo / 25)), Math.min(1, this.garnish / 300));
    stage.mascot(this.mascot, now, Math.max(0, beat));
    stage.effects(now);
    g.restore();
    this.drawHud(play.score, play.combo, play.gauge, session.tier);
    if (t < 0.9 && s.name === 'play') {
      const n = Math.ceil((0.9 - t) / 0.45);
      stage.label(t < 0 ? 'READY?' : n > 1 ? 'GET SET' : 'COOK!', W / 2, 700, 120, C.lanternHot, -0.05);
    }
    if (s.name === 'results') this.drawResults(ms, now, s);
  }

  private drawHud(score: number, combo: number, gauge: number, tier: Tier) {
    const st = this.stage, g = st.g;
    g.fillStyle = 'rgba(43,21,51,0.75)'; g.fillRect(0, 0, W, 150);
    st.label(Math.round(score).toLocaleString('en-US'), 40, 62, 64, C.cream, 0, 'left');
    st.label(TIER_NAMES[tier], W - 40, 50, 34, C.mint, 0, 'right');
    st.label('FLIP FLOP PANCAKES', W - 40, 100, 26, C.lanternHot, 0, 'right');
    // Order-ticket gauge
    g.fillStyle = C.ink; g.beginPath(); g.roundRect(40, 116, W - 80, 26, 13); g.fill();
    g.fillStyle = gauge >= 0.7 ? C.lanternHot : C.boom; g.beginPath(); g.roundRect(44, 120, Math.max(18, (W - 88) * gauge), 18, 9); g.fill();
    g.fillStyle = C.cream; g.fillRect(40 + (W - 80) * 0.7, 108, 6, 42);
    if (combo >= 3) {
      st.label(`${combo}`, GUTTER.left, LANE.hitY - 40, combo >= 100 ? 70 : 92, C.lanternHot, -0.08);
      st.label('COMBO', GUTTER.left, LANE.hitY + 30, 30, C.cream, -0.08);
    }
    st.label('◀ BOOM', 80, 1655, 30, C.boom, 0, 'left');
    st.label('PIK ▶', W - 80, 1655, 30, C.pik, 0, 'right');
  }

  private drawResults(ms: number, now: number, s: Extract<Screen, { name: 'results' }>) {
    const play = this.session!.play, st = this.stage, g = st.g, age = (ms - s.at) / 1000;
    if (s.cleared && age < 4.5 && Math.floor(age * 3) !== Math.floor((age - 1 / 60) * 3)) {
      st.fx.volley(W, H, now, [C.boom, C.pik, C.gold, C.pink, C.mint]);
      st.fx.burst(Math.random() * W, -20, now, [C.pink, C.mint, C.gold, C.cream][Math.floor(Math.random() * 4)]!, 30, 'confetti', 500);
    }
    g.fillStyle = `rgba(43,21,51,${Math.min(0.65, age * 1.5)})`; g.fillRect(0, 0, W, H);
    st.effects(now);
    const pop = Math.min(1, age / 0.35);
    g.save(); g.translate(W / 2, 360); g.scale(0.4 + pop * 0.6 + Math.sin(age * 5) * 0.03, 0.4 + pop * 0.6);
    st.label(s.cleared ? 'DELICIOUS!!' : 'A BIT BURNT!', 0, 0, s.cleared ? 128 : 108, s.cleared ? C.lanternHot : '#a9b6ff', -0.07);
    st.label(s.cleared ? 'おいしい!  ORDER UP!' : 'もういっかい!', 0, 110, 44, C.cream, -0.07);
    g.restore();
    // Tally counts up line by line; a drum press skips straight to the end.
    const lines: [string, number, string][] = [
      ['GREAT', play.counts.great, C.lanternHot], ['GOOD', play.counts.good, C.cream], ['MISS', play.counts.miss, '#a9b6ff'],
      ['MAX COMBO', play.maxCombo, C.mint], ['WHISKS', play.rollHits, C.gold],
    ];
    lines.forEach(([name, value, color], i) => {
      const u = s.skipped ? 1 : Math.max(0, Math.min(1, (age - 0.6 - i * 0.35) / 0.4));
      if (u <= 0) return;
      st.label(name, 220, 640 + i * 90, 46, color, 0, 'left');
      st.label(`${Math.round(value * u)}`, W - 220, 640 + i * 90, 52, color, 0, 'right');
    });
    const su = s.skipped ? 1 : Math.max(0, Math.min(1, (age - 2.4) / 0.8));
    if (su > 0) st.label(Math.round(play.score * su).toLocaleString('en-US'), W / 2, 1140, 96, C.cream);
    if (su >= 1) {
      const r = play.rank;
      st.label(r, W / 2, 1290, r.length > 2 ? 90 : 160, r === 'C' ? '#a9b6ff' : C.gold, -0.1);
    }
    if (age > 1.5) st.label(s.skipped ? 'DRUM: COOK AGAIN   START: MENU' : 'DRUM: SKIP', W / 2, 1560, 34, C.cream);
    if (!s.skipped && age > 4) s.skipped = true;
  }

  private drawTitle(now: number, s: Extract<Screen, { name: 'title' | 'select' }>) {
    const st = this.stage, beat = now * 2;
    st.backdrop(beat, now, 0);
    st.mascot(this.mascot, now, beat);
    const wob = Math.sin(now * 3) * 0.04;
    st.label('BOOM BOOM', W / 2, 430, 118, C.boom, -0.06 + wob);
    st.label('MATSURI', W / 2, 590, 150, C.lanternHot, 0.04 - wob);
    st.label('ドンドコ屋台!', W / 2, 720, 50, C.cream, -0.03);
    if (!this.ready) { st.label('COOKING THE SONG…', W / 2, 1000, 44, C.cream); return; }
    if (s.name === 'title') {
      const p = 0.9 + Math.sin(now * 6) * 0.08;
      st.g.save(); st.g.translate(W / 2, 1000); st.g.scale(p, p);
      st.label('BANG A DRUM TO COOK!', 0, 0, 62, C.cream);
      st.g.restore();
      st.label('◀ BOOM     PIK ▶', W / 2, 1100, 44, C.mint);
      return;
    }
    st.label('PICK YOUR ORDER', W / 2, 870, 54, C.cream);
    TIERS.forEach((tier, i) => {
      const on = i === s.tier, y = 980 + i * 110;
      if (on) { st.g.fillStyle = C.ink; st.g.beginPath(); st.g.roundRect(W / 2 - 260, y - 48, 520, 96, 24); st.g.fill(); }
      st.label(TIER_NAMES[tier], W / 2, y, on ? 76 : 54, on ? C.lanternHot : 'rgba(255,241,214,0.6)');
    });
    const hold = s.holdStart === null ? 0 : Math.min(1, (performance.now() - s.holdStart) / 600);
    if (hold > 0) {
      st.g.strokeStyle = C.lanternHot; st.g.lineWidth = 14;
      st.g.beginPath(); st.g.arc(W / 2, 1360, 50, -Math.PI / 2, -Math.PI / 2 + hold * Math.PI * 2); st.g.stroke();
      if (hold >= 1) { s.holdStart = null; this.startSong(TIERS[s.tier]!); return; }
    }
    st.label('TAP: NEXT   HOLD: COOK!', W / 2, 1440, 38, C.mint);
  }

  private drawCalibrate(now: number, s: Extract<Screen, { name: 'calibrate' }>) {
    const st = this.stage, g = st.g, P = Game.PERIOD;
    const heard = new SongClock(s.start, 0).heardAt(this.anchor, performance.now());
    g.fillStyle = C.night; g.fillRect(0, 0, W, H);
    st.label('KITCHEN CHECK', W / 2, 140, 84, C.lanternHot);
    st.label(s.step === 'audio' ? '1 · TAP ON THE CLICK' : '2 · LINE UP THE PICTURE', W / 2, 250, 48, C.cream);
    if (s.step === 'audio') {
      // A lantern bounces to the click.
      const phase = ((heard % P) + P) % P / P, bounce = Math.abs(Math.cos(phase * Math.PI));
      g.fillStyle = C.lantern; g.strokeStyle = C.ink; g.lineWidth = 8;
      g.beginPath(); g.ellipse(W / 2, 900 - bounce * 360, 70, 84, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = C.cream; g.fillRect(W / 2 - 300, 990, 600, 12);
      const n = s.errors.length;
      st.label(heard < 4 * P ? 'LISTEN…' : n < 16 ? `TAP EITHER DRUM  ${n}/16` : 'DONE!', W / 2, 1100, 54, C.mint);
      const { median, sigma } = tapStats(s.errors);
      if (n) st.label(`${ms(median)} ±${Math.round(sigma * 1000)} ms`, W / 2, 1200, 50, sigma > 0.015 ? C.boom : C.cream);
      if (n >= 16) {
        st.label(`INPUT OFFSET ${ms(this.offsets.input)}`, W / 2, 1320, 56, C.lanternHot);
        st.label('◀ −5 ms   +5 ms ▶   START: NEXT', W / 2, 1420, 38, C.cream);
      }
      if (heard > 20 * P && n < 16) s.start = this.scheduleClicks();
    } else {
      // Notes scroll to the circle on the click; nudge until they land exactly as it sounds.
      const x = W / 2, y = 1000, tv = heard + this.offsets.visual;
      g.strokeStyle = C.cream; g.lineWidth = 10; g.beginPath(); g.arc(x, y, 80, 0, 7); g.stroke();
      for (let k = Math.floor(tv / P) - 1; k < Math.floor(tv / P) + 6; k++) {
        const ny = y - (k * P - tv) * LANE.speed;
        if (k < 0 || ny > y + 200) continue;
        g.fillStyle = k % 2 ? C.pik : C.boom; g.strokeStyle = C.ink; g.lineWidth = 8;
        g.beginPath(); g.arc(x, ny, 60, 0, 7); g.fill(); g.stroke();
      }
      if (heard > 18 * P) s.start = this.scheduleClicks();
      st.label(`PICTURE OFFSET ${ms(this.offsets.visual)}`, W / 2, 1320, 56, C.lanternHot);
      st.label('◀ −5 ms   +5 ms ▶   START: SAVE', W / 2, 1420, 38, C.cream);
    }
    const lat = this.audio.latencyReport;
    st.label(`audio base ${Math.round(lat.base * 1000)} ms · output ${Math.round(lat.output * 1000)} ms · ${lat.rate} Hz`, W / 2, 1600, 26, 'rgba(255,241,214,0.6)');
    void now;
  }

  private drawButtons(ms: number, s: Extract<Screen, { name: 'buttons' }>) {
    const st = this.stage, g = st.g;
    g.fillStyle = C.night; g.fillRect(0, 0, W, H);
    st.label('BUTTON TEST', W / 2, 160, 84, C.lanternHot);
    const pads: [Button, string, string, number, number, number][] = [
      ['left', 'P1 DRUM', 'F', 290, 700, 170], ['right', 'P2 DRUM', 'J', 760, 700, 170],
      ['start1', 'P1 START', 'C', 290, 1100, 80], ['start2', 'P2 START', 'V', 760, 1100, 80],
    ];
    for (const [b, name, key, x, y, r] of pads) {
      const on = this.held.has(KEYS[b]) || ms - s.lit[b] < 150;
      g.fillStyle = on ? (b === 'left' ? C.boom : b === 'right' ? C.pik : C.lanternHot) : '#3b2a6a';
      g.strokeStyle = C.ink; g.lineWidth = 12; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.stroke();
      st.label(key, x, y, r * 0.7, C.cream);
      st.label(name, x, y + r + 50, 40, C.cream);
    }
    st.label('Swap F/J in BoomBoomMatsuri.cfg if the sides are wrong', W / 2, 1380, 28, C.cream);
    st.label('leaves after 5 s without a press', W / 2, 1440, 28, 'rgba(255,241,214,0.6)');
    if (ms - s.last > 5000) this.screen = { name: 'title' };
  }

  /** Attract and screenshot helper: presses every note perfectly through the real judge. */
  private bot(t: number) {
    const play = this.session!.play;
    while (this.botNext < play.notes.length) {
      const n = play.notes[this.botNext]!;
      if (n.time > t) break;
      if (n.kind === 'tap') { this.audio.hit(n.side === 'left' ? 'boom' : 'pik'); this.punchMascot(n.side); this.react(play.press(n.side, n.time), n.side); }
      else if (n.kind === 'big') {
        this.punchMascot('left');
        this.react(play.press('left', n.time), 'left');
        this.react(play.press('right', n.time + 0.01), 'right');
      } else if (n.kind === 'roll') {
        for (let k = n.time; k < n.end; k += 0.06) { const side: Side = Math.round(k / 0.06) % 2 ? 'left' : 'right'; this.react(play.press(side, k), side); }
      }
      this.botNext++;
    }
  }
}

const round = (x: number) => Math.round(x * 1000) / 1000;
const ms = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 1000))} ms`;

