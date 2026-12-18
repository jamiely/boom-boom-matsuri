import { TIERS, songSeconds, type Note, type Side, type Song, type Tier } from './core/chart';
import { OFFSETS_KEY, SongClock, beatError, parseOffsets, tapStats, type Anchor, type Offsets } from './core/clock';
import { botInputs, type BotInput } from './core/bot';
import { LATE, type Hit, type Release } from './core/play';
import { Session } from './core/session';
import { BESTS_KEY, bestKey, parseBests, recordBest } from './core/best';
import { RESULTS, burntLine, timingHint } from './core/feedback';
import { AudioEngine } from './audio/engine';
import { renderSong } from './audio/render';
import { Juice, type Recipe, type Weight } from './juice/core';
import { H, HIT, Stage, W } from './render/stage';
import { Chef, type ChefMove } from './render/chef';
import { PALETTE as C } from './render/fx';
import { SONGS } from './songs';

/** Keyboard controls: drums F and J, confirm buttons C and V. */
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
/** One-button menus: a tap moves on, a hold this long (ms) picks. */
export const HOLD_MS = 350;
/** Judgement stamps sit under each drum target, in the stall band, so they never cover incoming notes. */
const STAMP_Y = HIT.y + 125;
/** Big centre stamps (flips, pops, whisk counts, combo milestones) go in the stall band too, over the chef. */
const BIG_Y = HIT.y + 105;
/** The chef stands on the counter under the hit line. */
const CHEF = { x: W / 2, y: 1690, scale: 0.92 };

type Screen =
  | { name: 'title' }
  | { name: 'select'; pick: 'song' | 'tier'; song: number; tier: number; holdStart: number | null }
  | { name: 'play' }
  | { name: 'results'; at: number; cleared: boolean; skipped: boolean; best: number; isNew: boolean; bestCheered?: boolean }
  | { name: 'calibrate'; step: 'audio' | 'visual'; start: number; errors: number[] }
  | { name: 'buttons'; lit: Record<Button, number>; last: number };

export class Game {
  readonly audio = new AudioEngine();
  readonly stage: Stage;
  readonly juice = new Juice(RECIPES);
  screen: Screen = { name: 'title' };
  session: Session | null = null;
  readonly buffers = new Map<string, AudioBuffer>();
  readonly chef = new Chef();
  offsets: Offsets = parseOffsets(localStorage.getItem(OFFSETS_KEY));
  readonly bests = parseBests(localStorage.getItem(BESTS_KEY));
  readonly autoplay: boolean;
  private anchor: Anchor = { contextTime: 0, performanceTime: performance.now() };
  private held = new Set<string>();
  /** When each drum target last lit (ms). */
  private lit = { left: -1e9, right: -1e9 };
  private bothStartsSince: number | null = null;
  private botQueue: BotInput[] = [];
  private botNext = 0;
  private pointerSides = new Map<number, Side>();
  /** Last knead press (s), for the dough's squish; kneads already reported as too slow. */
  private kneadAt = -1;
  private kneadsEnded = new Set<number>();
  /** The first knead of a session gets a callout; a session is everything until the title screen. */
  private kneadTaught = false;
  private lastSong = 0;
  private lastTier = 1;
  private lastFrame = performance.now();
  private frameDt = 0;
  /** The combo last frame, and the last combo of 10+ that broke (with when, ms), for the HUD's break animation. */
  private lastCombo = 0;
  private comboBreak: { n: number; at: number } | null = null;
  /** The best this song and tier had when the play began, and whether the score has passed it yet. */
  private bestToBeat = 0;
  private passedBest = false;

  constructor(root: HTMLElement, opts: { autoplay?: boolean } = {}) {
    this.autoplay = Boolean(opts.autoplay);
    this.stage = new Stage(root);
    addEventListener('keydown', e => this.keydown(e));
    addEventListener('keyup', e => {
      this.held.delete(e.code);
      const b = BUTTON_OF[e.code];
      if (b === 'start1' || b === 'start2') this.startRelease(b);
      else if (b) this.drumUp(b, e.timeStamp);
    });
    addEventListener('blur', () => this.held.clear());
    root.addEventListener('pointerdown', e => {
      const side: Side = e.clientX < innerWidth / 2 ? 'left' : 'right';
      this.pointerSides.set(e.pointerId, side);
      this.button(side, e.timeStamp);
    });
    addEventListener('pointerup', e => {
      const side = this.pointerSides.get(e.pointerId);
      this.pointerSides.delete(e.pointerId);
      if (side) this.drumUp(side, e.timeStamp);
    });
    // Render the songs one after another, so the first is playable as soon as possible.
    void (async () => { for (const song of SONGS) this.buffers.set(song.id, await renderSong(song)); })();
    requestAnimationFrame(this.frame);
  }

  get ready() { return this.buffers.size === SONGS.length; }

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
      if (s.name === 'results') { if (this.canLeaveResults(s)) { this.audio.silence(); this.toTitle(); } return; }
      // On the title and song select a start acts when released, so holding both (the operator chord) does nothing.
      const other = b === 'start1' ? KEYS.start2 : KEYS.start1;
      if (this.held.has(other)) this.startChord = true;
      else if (!this.startDown) this.startChord = false;
      this.startDown = true;
      return;
    }
    const side = b as Side;
    const now = performance.now() / 1000;
    if (s.name === 'title') { this.openSelect(); this.chef.act('chop', side === 'left' ? -1 : 1, now); return; }
    if (s.name === 'select') { s.holdStart = performance.now(); this.chef.act('chop', side === 'left' ? -1 : 1, now); return; }
    if (s.name === 'results') {
      if (!s.skipped && performance.now() - s.at > 1500) { s.skipped = true; return; }
      if (s.skipped) this.retry();
      return;
    }
    if (s.name === 'play' && this.session) this.drum(side, this.session.clock.pressAt(this.anchor, stamp));
  }

  /** A drum press at song time t during play: the live sound, the target lights, then the judge. */
  private drum(side: Side, t: number) {
    this.audio.hit(side === 'left' ? 'boom' : 'pik');
    this.lit[side] = performance.now();
    const hit = this.session!.press(side, t);
    if (!hit) this.chef.act('chop', side === 'left' ? -1 : 1, performance.now() / 1000);
    this.react(hit, side);
  }

  /** A drum let go: ends a simmer during play, or a menu hold. */
  private drumUp(side: Side, stamp: number) {
    // A drum is let go only when the last thing holding it (a key or a touch) lets go.
    if ([...this.held].some(code => BUTTON_OF[code] === side) || [...this.pointerSides.values()].includes(side)) return;
    const s = this.screen;
    if (s.name === 'select') { this.selectRelease(); return; }
    if (s.name === 'play' && this.session) this.released(this.session.play.release(side, this.session.clock.pressAt(this.anchor, stamp)));
  }

  /** Back to the title: a new session starts here, so the first knead teaches again. */
  private toTitle() { this.kneadTaught = false; this.screen = { name: 'title' }; }

  private openSelect() { this.screen = { name: 'select', pick: 'song', song: this.lastSong, tier: this.lastTier, holdStart: null }; }

  private startDown = false;
  private startChord = false;

  private startRelease(b: Button) {
    if (!this.startDown) return;
    const other = b === 'start1' ? KEYS.start2 : KEYS.start1;
    if (this.held.has(other)) return;
    this.startDown = false;
    if (this.startChord) { this.startChord = false; return; }
    const s = this.screen;
    if (s.name === 'title') this.openSelect();
    else if (s.name === 'select') this.pick(s);
  }

  /** One-button menu: a tap moves to the next song (or tier), a short hold picks it. */
  private selectRelease() {
    const s = this.screen;
    if (s.name !== 'select' || s.holdStart === null) return;
    // A release that comes after a full hold but before the frame that would pick still picks.
    if (performance.now() - s.holdStart >= HOLD_MS) { this.pick(s); return; }
    if (s.pick === 'song') s.song = (s.song + 1) % SONGS.length;
    else s.tier = (s.tier + 1) % TIERS.length;
    this.audio.hit('pik');
    s.holdStart = null;
  }

  /** Picks the highlighted song, then the highlighted tier, which starts it. */
  private pick(s: Extract<Screen, { name: 'select' }>) {
    s.holdStart = null;
    this.audio.hit('boom');
    if (s.pick === 'song') { s.pick = 'tier'; return; }
    this.lastSong = s.song; this.lastTier = s.tier;
    this.startSong(SONGS[s.song]!, TIERS[s.tier]!);
  }

  private startSong(song: Song, tier: Tier) {
    if (!this.buffers.has(song.id)) return;
    this.session = new Session(song, tier);
    this.beginPlay();
  }

  retry() {
    if (!this.session) return;
    this.beginPlay();
  }

  private beginPlay() {
    const session = this.session!;
    const at = this.audio.play(this.buffers.get(session.song.id)!, 0.6);
    session.begin(at, this.offsets.input);
    this.stage.fx.clear();
    this.chef.reset();
    this.lit = { left: -1e9, right: -1e9 };
    this.botQueue = this.autoplay ? botInputs(session.play.notes) : [];
    this.botNext = 0;
    this.kneadsEnded.clear();
    this.kneadAt = -1;
    this.lastCombo = 0;
    this.comboBreak = null;
    this.bestToBeat = this.bests[bestKey(session.song.id, session.tier)] ?? 0;
    this.passedBest = false;
    this.screen = { name: 'play' };
  }

  private act(move: ChefMove, side: Side | 'both') {
    this.chef.act(move, side === 'both' ? 0 : side === 'left' ? -1 : 1, performance.now() / 1000);
  }

  private oops(side: Side | 'both', move: ChefMove = 'miss') {
    const now = performance.now() / 1000;
    this.audio.hit('miss');
    this.act(move, side);
    this.stage.fx.stamp('oops', side === 'both' ? HIT.x : HIT[side], STAMP_Y, now, '#a9b6ff', 60, undefined, 0.5);
  }

  private react(hit: Hit | null, side: Side) {
    if (!hit || !this.session) return;
    const now = performance.now() / 1000, play = this.session.play, fx = this.stage.fx;
    const x = HIT[side], y = HIT.y, dir = { x: side === 'left' ? -1 : 1, y: 0.4 };
    if (hit.type === 'roll') {
      this.audio.hit('roll');
      this.act('whisk', side);
      this.chef.bowl = Math.min(1, this.chef.bowl + 0.05);
      fx.burst(x + (Math.random() - 0.5) * 160, y - 30, now, C.cream, 4, 'confetti', 420);
      this.juice.fire('hit', 1, dir);
      if (play.rollHits % 5 === 0) fx.stamp(`${play.rollHits}!`, HIT.x, BIG_Y, now, C.lanternHot, 84);
      return;
    }
    if (hit.type === 'knead') {
      // A squish that climbs in pitch with every press, so you hear the dough getting closer.
      this.audio.knead(hit.count / hit.need);
      this.act('knead', side);
      this.kneadAt = now;
      this.juice.fire('hit', 1, dir);
      fx.burst(HIT.x, y - 70, now, '#f7e3c2', 4, 'slice', 320);
      if (hit.popped) {
        this.audio.hit('big');
        this.juice.fire('big', 1);
        fx.burst(HIT.x, y - 80, now, '#e8a54b', 26, 'slice', 950);
        fx.burst(HIT.x, y - 80, now, C.gold, 20, 'confetti', 800);
        fx.stamp('LOAF!!', HIT.x, BIG_Y, now, C.lanternHot, 130, 'パン!', 0.8);
      }
      return;
    }
    if (hit.type === 'singed') {
      this.audio.hit('miss');
      this.act('singed', side);
      this.juice.fire('big', 1);
      fx.burst(x, y - 30, now, '#5b5566', 18, 'spark', 400);
      fx.stamp('HOT!!', x, STAMP_Y, now, C.boom, 90, 'あちっ!', 0.8);
      return;
    }
    if (hit.type === 'half') {
      fx.ring(x, y, now, C.gold, 110);
      this.juice.fire('hit', 1, dir);
      return;
    }
    if (hit.type === 'chord' && hit.grade === 'miss') { this.oops('both'); return; }
    if (hit.type === 'chord') {
      this.audio.hit('big');
      this.act('flip', 'both');
      this.juice.fire('big', 1);
      this.lit = { left: performance.now(), right: performance.now() };
      fx.burst(HIT.x, y, now, '#f2bd62', 26, 'slice', 1000);
      fx.ring(HIT.left, y, now, C.gold, 140); fx.ring(HIT.right, y, now, C.gold, 140);
      fx.stamp(hit.grade === 'great' ? 'SIZZLE!!' : 'FLIP!', HIT.x, BIG_Y, now, C.gold, hit.grade === 'great' ? 104 : 90, 'ジュワー!');
      this.milestone(play.combo, now);
      return;
    }
    if (hit.grade === 'miss') { this.oops(side); return; }
    const great = hit.grade === 'great';
    this.act(hit.type === 'simmer' ? 'simmer' : 'chop', side);
    this.juice.fire('hit', great ? 2 : 1, dir);
    const color = side === 'left' ? C.boom : C.pik;
    fx.ring(x, y, now, great ? C.gold : color);
    fx.burst(x, y, now, color, great ? 10 : 5, 'slice', great ? 650 : 420);
    if (great) fx.burst(x, y, now, C.lanternHot, 6, 'spark', 700);
    if (hit.type === 'simmer') { fx.stamp('SIMMER…', x, STAMP_Y, now, C.cream, 60, 'ぐつぐつ', 0.7); return; }
    // A GOOD says which way it was off, so the player knows whether to wait or hurry.
    const hint = timingHint(hit);
    fx.stamp(great ? 'GREAT!!' : hint ? `GOOD! ${hint}` : 'GOOD!', x, STAMP_Y, now, great ? C.lanternHot : C.cream, great ? 64 : 56, great ? 'イイネ!' : undefined, 0.45);
    this.milestone(play.combo, now);
  }

  /** A simmer finished (held to the end, by a release or by the frame) or boiled over (let go early). */
  private released(r: Release | null) {
    if (!r || !this.session) return;
    const now = performance.now() / 1000, note = this.session.play.notes[r.note] as Extract<Note, { kind: 'hold' }>;
    if (r.type === 'boiled') {
      this.oops(note.side);
      this.stage.fx.burst(HIT[note.side], HIT.y - 40, now, C.cream, 14, 'spark', 500);
      return;
    }
    this.simmered(r.note, now);
  }

  private simmered(i: number, now: number) {
    const play = this.session!.play, note = play.notes[i] as Extract<Note, { kind: 'hold' }>, x = HIT[note.side];
    this.audio.hit('hey');
    this.juice.fire('hit', 2, { x: 0, y: 0.4 });
    this.stage.fx.burst(x, HIT.y - 40, now, C.cream, 16, 'confetti', 600);
    this.stage.fx.stamp('DONE!!', x, STAMP_Y, now, C.mint, 70, 'できた!', 0.7);
    this.milestone(play.combo, now);
  }

  private milestone(combo: number, now: number) {
    for (const [n, word, sub] of MILESTONES) {
      if (combo !== n) continue;
      this.audio.hit('hey');
      this.juice.fire('milestone', 1);
      this.stage.fx.stamp(word, W / 2, BIG_Y, now, C.pink, 110, sub, 1.1);
      this.stage.fx.burst(W / 2, BIG_Y, now, C.mint, 40, 'confetti', 900);
    }
  }

  private canLeaveResults(s: Extract<Screen, { name: 'results' }>) { return performance.now() - s.at > 1500; }

  private finish() {
    const session = this.session!, play = session.play;
    const now = performance.now();
    // The attract bot's perfect runs never set a best.
    const { previous, isNew } = this.autoplay ? { previous: this.bestToBeat, isNew: false }
      : recordBest(this.bests, bestKey(session.song.id, session.tier), play.score);
    if (isNew) localStorage.setItem(BESTS_KEY, JSON.stringify(this.bests));
    this.screen = { name: 'results', at: now, cleared: play.cleared, skipped: false, best: Math.max(previous, Math.round(play.score)), isNew: isNew && play.score > 0 };
    if (play.cleared) {
      this.audio.cheer();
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
      } else if (s.step === 'visual') { this.save(); this.audio.silence(); this.toTitle(); }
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
    this.frameDt = dt;
    this.anchor = this.audio.anchor();
    const now = ms / 1000;
    this.juice.update(dt);
    this.stage.fx.update(dt, now);
    this.chef.update(dt);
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
    const song = session.song, t = this.heardTime(ms), beatLen = 60 / song.bpm, beat = t / beatLen;
    if (s.name === 'play') {
      const judged = t - this.offsets.input;
      if (this.autoplay) this.bot(judged);
      for (const i of play.tick(judged)) { const n = play.notes[i]!; this.oops(n.kind === 'big' ? 'both' : 'side' in n ? n.side : 'both'); }
      for (const i of play.simmered.splice(0)) this.simmered(i, now);
      if (t > songSeconds(song) + 0.3) this.finish();
    }
    // Continuous chef states follow the judge.
    const active = play.notes.findIndex((n, i) => i >= play.cursor - 1 && (n.kind === 'roll' || n.kind === 'balloon') && t >= n.time && t < n.end);
    const activeNote = active >= 0 ? play.notes[active]! : null;
    this.chef.whisking = activeNote?.kind === 'roll';
    if (!this.chef.whisking) this.chef.bowl = Math.max(0, this.chef.bowl - this.frameDt * 0.5);
    this.chef.dough = activeNote?.kind === 'balloon' ? Math.min(1, (play.kneads.get(active) ?? 0) / activeNote.need) : 0;
    // A knead whose time ran out before the dough popped deflates: too slow. It is judged on the same calibrated clock
    // as presses, with the same late-event grace, so a press that still counts can never follow a TOO SLOW.
    const judgedNow = t - this.offsets.input - LATE;
    for (let i = 0; i < play.notes.length && play.notes[i]!.time < judgedNow; i++) {
      const n = play.notes[i]!;
      if (n.kind !== 'balloon' || judgedNow < n.end || this.kneadsEnded.has(i)) continue;
      this.kneadsEnded.add(i);
      this.kneadTaught = true;
      if (!play.popped.has(i)) {
        this.audio.deflate();
        this.act('miss', 'both');
        stage.fx.stamp('TOO SLOW', HIT.x, BIG_Y, now, '#a9b6ff', 96, 'しぼんだ…', 0.9);
      }
    }
    // The first knead of a session carries a "mash the drums" callout until it ends.
    const teach = this.kneadTaught ? -1 : play.notes.findIndex((n, i) => n.kind === 'balloon' && !this.kneadsEnded.has(i));
    this.chef.simmering = play.holding !== null;
    this.chef.hype = play.combo >= 50 ? 3 : play.combo >= 25 ? 2 : play.combo >= 10 ? 1 : 0;
    // A combo of 10 or more that breaks (a miss, a hot pan, a boiled simmer) shatters on the HUD with a thud.
    if (play.combo < this.lastCombo && this.lastCombo >= 10) {
      this.comboBreak = { n: this.lastCombo, at: ms };
      this.audio.hit('miss');
      this.juice.fire('hit', 2, { x: 0, y: 0.6 });
    }
    this.lastCombo = play.combo;
    // Passing the best this song and tier had: a one-time cheer at the best marker.
    if (s.name === 'play' && !this.autoplay && this.bestToBeat > 0 && !this.passedBest && play.score > this.bestToBeat) {
      this.passedBest = true;
      this.audio.hit('hey');
      stage.fx.burst(150, 190, now, C.pink, 24, 'confetti', 600);
    }
    const g = stage.g;
    g.save();
    stage.camera(this.juice);
    stage.backdrop(Math.max(0, beat), now, 0.25);
    const tv = t + this.offsets.visual;
    stage.highway(tv, beatLen, { left: (performance.now() - this.lit.left) / 160, right: (performance.now() - this.lit.right) / 160 });
    stage.notes(play.notes.map((note, i) => ({
      note, result: play.results[i] ?? null, holding: play.holding?.note === i,
      kneads: play.kneads.get(i), squish: Math.max(0, 1 - (now - this.kneadAt) / 0.14), callout: i === teach,
      popped: play.popped.has(i), singed: play.singed.has(i),
    })), tv, now);
    stage.counter(Math.max(0, beat));
    const judgedSoFar = play.counts.great + play.counts.good;
    stage.dish(song.id, judgedSoFar / Math.max(1, play.judgedCount), Math.min(3, Math.floor(play.maxCombo / 25)), now);
    this.chef.draw(g, CHEF.x, CHEF.y, CHEF.scale, now, Math.max(0, beat));
    stage.effects(now);
    g.restore();
    // The results card has its own MAX COMBO; the HUD's combo would peek out behind its title.
    this.drawHud(play.score, s.name === 'play' ? play.combo : 0, play.gauge, session);
    if (t < 2 * 4 * beatLen && s.name === 'play') {
      const left = 8 - Math.floor(Math.max(0, beat));
      stage.label(t < 0 ? 'READY?' : left > 2 ? 'GET SET' : 'COOK!', W / 2, 620, 130, C.lanternHot, -0.05);
    }
    if (s.name === 'results') this.drawResults(ms, now, s);
  }

  private drawHud(score: number, combo: number, gauge: number, session: Session) {
    const st = this.stage, g = st.g;
    g.fillStyle = 'rgba(43,21,51,0.75)'; g.fillRect(0, 0, W, 150);
    st.label(Math.round(score).toLocaleString('en-US'), 40, 62, 64, C.cream, 0, 'left', 460);
    st.label(TIER_NAMES[session.tier], W - 40, 50, 34, C.mint, 0, 'right');
    st.label(session.song.title.toUpperCase(), W - 40, 92, 26, C.lanternHot, 0, 'right', 480);
    // Order-ticket gauge
    g.fillStyle = C.ink; g.beginPath(); g.roundRect(40, 116, W - 80, 26, 13); g.fill();
    g.fillStyle = gauge >= 0.7 ? C.lanternHot : C.boom; g.beginPath(); g.roundRect(44, 120, Math.max(18, (W - 88) * gauge), 18, 9); g.fill();
    g.fillStyle = C.cream; g.fillRect(40 + (W - 80) * 0.7, 108, 6, 42);
    if (this.bestToBeat > 0 && !this.autoplay) {
      const passed = this.passedBest, p = passed ? 1 + Math.sin(performance.now() / 90) * 0.06 : 1;
      g.save(); g.translate(40, 182); g.scale(p, p);
      st.label(passed ? 'NEW BEST!' : `BEST ${this.bestToBeat.toLocaleString('en-US')}`, 0, 0, passed ? 40 : 30, passed ? C.pink : 'rgba(255,241,214,0.8)', 0, 'left', 300);
      g.restore();
    }
    const broke = this.screen.name === 'play' ? this.comboBreak : null, bu = broke ? (performance.now() - broke.at) / 800 : 1;
    if (broke && bu < 1 && combo < 3) {
      // The lost combo tips over, falls and fades, greyed out, with BREAK! under it.
      g.save(); g.globalAlpha = 1 - bu * bu; g.translate(150 + bu * 30, 300 + bu * bu * 260); g.rotate(bu * 0.6);
      st.label(`${broke.n}`, 0, 0, 96, '#a9b6ff', -0.08, 'center', 260);
      st.label('BREAK!', 0, 68, 36, C.boom, -0.08);
      g.restore();
    } else if (combo >= 3) {
      const pop = 1 + Math.max(0, 1 - (performance.now() - Math.max(this.lit.left, this.lit.right)) / 120) * 0.15;
      g.save(); g.translate(150, 300); g.scale(pop, pop);
      st.label(`${combo}`, 0, 0, 96, combo >= 50 ? C.pink : C.lanternHot, -0.08, 'center', 260);
      st.label('COMBO', 0, 68, 32, C.cream, -0.08);
      g.restore();
    }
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
    st.label(s.cleared ? 'DELICIOUS!!' : 'A BIT BURNT!', 0, 0, s.cleared ? 150 : 120, s.cleared ? C.lanternHot : '#a9b6ff', -0.07);
    st.label(s.cleared ? 'おいしい!  ORDER UP!' : burntLine(play.gauge), 0, RESULTS.subtitle - 360, 44, s.cleared ? C.cream : C.lanternHot, -0.07, 'center', 900);
    g.restore();
    // Tally counts up line by line; a drum press skips straight to the end.
    const lines: [string, number, string][] = [
      ['GREAT', play.counts.great, C.lanternHot], ['GOOD', play.counts.good, C.cream], ['MISS', play.counts.miss, '#a9b6ff'],
      ['MAX COMBO', play.maxCombo, C.mint], ['WHISKS', play.rollHits, C.gold],
    ];
    if (play.popped.size) lines.push(['LOAVES', play.popped.size, C.cream]);
    lines.forEach(([name, value, color], i) => {
      const u = s.skipped ? 1 : Math.max(0, Math.min(1, (age - 0.6 - i * 0.35) / 0.4));
      if (u <= 0) return;
      const y = RESULTS.tally + i * RESULTS.tallyStep;
      st.label(name, 200, y, 46, color, 0, 'left', 420);
      st.label(`${Math.round(value * u)}`, W - 200, y, RESULTS.tallySize, color, 0, 'right', 240);
    });
    const su = s.skipped ? 1 : Math.max(0, Math.min(1, (age - 2.4) / 0.8));
    if (su > 0) st.label(Math.round(play.score * su).toLocaleString('en-US'), W / 2, RESULTS.score, RESULTS.scoreSize, C.cream);
    if (su >= 1) {
      const r = play.rank;
      st.label(r, W / 2, RESULTS.rank, r.length > 2 ? 110 : RESULTS.rankSize, r === 'C' ? '#a9b6ff' : C.gold, -0.1);
      if (s.isNew) {
        const p = 1 + Math.sin(age * 9) * 0.06;
        g.save(); g.translate(W / 2, RESULTS.best); g.scale(p, p);
        st.label('NEW BEST!', 0, 0, RESULTS.newBestSize, C.pink, -0.05);
        g.restore();
      } else st.label(`BEST ${s.best.toLocaleString('en-US')}`, W / 2, RESULTS.best, 36, 'rgba(255,241,214,0.85)');
    }
    // The tally lands: a new best erupts with fireworks and the crowd, once.
    if (s.isNew && !s.bestCheered && su >= 1) {
      s.bestCheered = true;
      this.audio.hit('hey'); this.audio.hit('big');
      st.fx.volley(W, H, now, [C.pink, C.gold, C.mint]);
      st.fx.burst(W / 2, RESULTS.best, now, C.pink, 40, 'confetti', 900);
      this.juice.fire('milestone', 1);
    }
    if (age > 1.5) st.label(s.skipped ? 'DRUM: COOK AGAIN   START: MENU' : 'DRUM: SKIP', W / 2, RESULTS.prompt, 38, C.cream);
    if (!s.skipped && age > 4) s.skipped = true;
  }

  private drawTitle(now: number, s: Extract<Screen, { name: 'title' | 'select' }>) {
    const st = this.stage, g = st.g, beat = now * 2;
    st.backdrop(beat, now, s.name === 'select' ? 0.35 : 0);
    st.counter(beat);
    this.chef.draw(g, CHEF.x, CHEF.y, CHEF.scale, now, beat);
    const wob = Math.sin(now * 3) * 0.04;
    if (s.name === 'title') {
      st.label('BOOM BOOM', W / 2, 430, 140, C.boom, -0.06 + wob);
      st.label('MATSURI', W / 2, 600, 170, C.lanternHot, 0.04 - wob);
      st.label('ドンドコ屋台!', W / 2, 740, 54, C.cream, -0.03);
      if (!this.buffers.has(SONGS[0]!.id)) { st.label('COOKING…', W / 2, 1000, 50, C.cream); return; }
      const p = 0.9 + Math.sin(now * 6) * 0.08;
      g.save(); g.translate(W / 2, 1000); g.scale(p, p);
      st.label('BANG A DRUM TO COOK!', 0, 0, 70, C.cream);
      g.restore();
      return;
    }
    // Song select: a stack of recipe cards; then the tier for the picked song.
    st.label(s.pick === 'song' ? 'PICK A RECIPE' : 'HOW HUNGRY?', W / 2, 150, 90, C.lanternHot, -0.03);
    SONGS.forEach((song, i) => {
      const on = i === s.song, y = 300 + i * 150, ready = this.buffers.has(song.id);
      if (s.pick === 'tier' && !on) return;
      const cy = s.pick === 'tier' ? 330 : y;
      const bounce = on ? Math.abs(Math.sin(now * 5)) * 6 : 0;
      g.save(); g.translate(W / 2, cy - bounce);
      g.fillStyle = on ? C.cream : 'rgba(255,241,214,0.25)'; g.strokeStyle = C.ink; g.lineWidth = 10;
      g.beginPath(); g.roundRect(-440, -62, 880, 124, 28); g.fill(); g.stroke();
      if (on) { g.fillStyle = C.boom; g.beginPath(); g.roundRect(-440, -62, 26, 124, [28, 0, 0, 28]); g.fill(); }
      g.restore();
      st.label(song.title.toUpperCase(), W / 2 - 380, cy - bounce - 14, on ? 50 : 42, on ? C.lanternHot : 'rgba(255,241,214,0.75)', 0, 'left', 720);
      st.label(ready ? `${song.bpm} BPM · ${song.dish.toUpperCase()}` : 'COOKING…', W / 2 - 380, cy - bounce + 34, 26, on ? C.violet : 'rgba(255,241,214,0.6)', 0, 'left', 720);
    });
    if (s.pick === 'tier') {
      TIERS.forEach((tier, i) => {
        const on = i === s.tier, y = 560 + i * 130;
        if (on) { g.fillStyle = C.ink; g.beginPath(); g.roundRect(W / 2 - 280, y - 54, 560, 108, 26); g.fill(); }
        st.label(TIER_NAMES[tier], W / 2, y, on ? 86 : 58, on ? C.lanternHot : 'rgba(255,241,214,0.6)');
      });
    }
    const hold = s.holdStart === null ? 0 : Math.min(1, (performance.now() - s.holdStart) / HOLD_MS);
    if (hold > 0) {
      g.strokeStyle = C.lanternHot; g.lineWidth = 16;
      g.beginPath(); g.arc(W / 2, 1000, 56, -Math.PI / 2, -Math.PI / 2 + hold * Math.PI * 2); g.stroke();
      if (hold >= 1) { this.pick(s); return; }
    }
    st.label(s.pick === 'song' ? 'TAP: NEXT   HOLD: PICK' : 'TAP: NEXT   HOLD: COOK!', W / 2, 1100, 44, C.mint);
    const best = s.pick === 'tier' ? this.bests[bestKey(SONGS[s.song]!.id, TIERS[s.tier]!)] : undefined;
    if (best) st.label(`BEST ${best.toLocaleString('en-US')}`, W / 2, 1190, 44, C.cream);
  }

  private drawCalibrate(now: number, s: Extract<Screen, { name: 'calibrate' }>) {
    const st = this.stage, g = st.g, P = Game.PERIOD;
    const heard = new SongClock(s.start, 0).heardAt(this.anchor, performance.now());
    g.fillStyle = C.night; g.fillRect(0, 0, W, H);
    st.label('KITCHEN CHECK', W / 2, 70, 84, C.lanternHot);
    st.label(s.step === 'audio' ? '1 · TAP ON THE CLICK' : '2 · LINE UP THE PICTURE', W / 2, 150, 48, C.cream);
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
      // Notes come down the same highway as in a song and cross the hit line on the click; nudge until they land
      // exactly as it sounds.
      const tv = heard + this.offsets.visual, notes: Note[] = [];
      for (let k = 4; k < 20; k++) notes.push({ kind: 'tap', side: k % 2 ? 'right' : 'left', time: k * P, step: 0 });
      st.highway(tv, P, { left: 9, right: 9 });
      st.notes(notes.map(note => ({ note, result: null })), tv, now);
      if (heard > 18 * P) s.start = this.scheduleClicks();
      st.label(`PICTURE OFFSET ${ms(this.offsets.visual)}`, W / 2, 1400, 56, C.lanternHot);
      st.label('◀ −5 ms   +5 ms ▶   START: SAVE', W / 2, 1490, 38, C.cream);
    }
    const lat = this.audio.latencyReport;
    st.label(`audio base ${Math.round(lat.base * 1000)} ms · output ${Math.round(lat.output * 1000)} ms · ${lat.rate} Hz`, W / 2, 1600, 26, 'rgba(255,241,214,0.6)');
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
    st.label('Swap external F/J mappings if the sides are wrong', W / 2, 1380, 28, C.cream);
    st.label('leaves after 5 s without a press', W / 2, 1440, 28, 'rgba(255,241,214,0.6)');
    if (ms - s.last > 5000) this.toTitle();
  }

  /** Attract and screenshot helper: presses every note perfectly through the real judge. */
  private bot(t: number) {
    const play = this.session!.play;
    while (this.botNext < this.botQueue.length && this.botQueue[this.botNext]!.time <= t) {
      const input = this.botQueue[this.botNext++]!;
      if (input.down) this.drum(input.side, input.time);
      else this.released(play.release(input.side, input.time));
    }
  }
}

const round = (x: number) => Math.round(x * 1000) / 1000;
const ms = (x: number) => `${x >= 0 ? '+' : '−'}${Math.abs(Math.round(x * 1000))} ms`;

