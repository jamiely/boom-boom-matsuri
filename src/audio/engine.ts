import type { Anchor } from '../core/clock';
import * as inst from './instruments';

/** The live audio context: plays a rendered song, live hit sounds, and reports the output clock. */
export class AudioEngine {
  readonly ctx = new AudioContext({ latencyHint: 'interactive' });
  private master = this.ctx.createGain();
  private hits = this.ctx.createGain();
  private source: AudioBufferSourceNode | null = null;
  /** Bus for sounds a screen schedules ahead (metronome, clear cheer); silence() drops it with everything pending on it. */
  private scheduled: GainNode;
  muted = localStorage.getItem('bbm-muted') === '1';

  constructor() {
    this.master.gain.value = this.muted ? 0 : 0.9;
    const limiter = this.ctx.createDynamicsCompressor();
    limiter.threshold.value = -4; limiter.ratio.value = 12; limiter.attack.value = 0.001;
    this.master.connect(limiter).connect(this.ctx.destination);
    this.hits.gain.value = 0.7; this.hits.connect(this.master);
    this.scheduled = this.newBus();
  }

  private newBus() { const g = this.ctx.createGain(); g.connect(this.master); return g; }

  /** Stops the song and cuts every sound scheduled ahead by a screen. */
  silence() {
    this.stop();
    this.scheduled.disconnect();
    this.scheduled = this.newBus();
  }

  unlock() { if (this.ctx.state !== 'running') void this.ctx.resume(); }

  toggleMute() {
    this.muted = !this.muted;
    localStorage.setItem('bbm-muted', this.muted ? '1' : '0');
    this.master.gain.setTargetAtTime(this.muted ? 0 : 0.9, this.ctx.currentTime, 0.02);
  }

  /**
   * Maps between performance.now() and the time actually heard. getOutputTimestamp accounts for the output latency
   * the browser knows about; calibration takes care of the rest.
   */
  anchor(): Anchor {
    const ts = this.ctx.getOutputTimestamp();
    const raw = ts.contextTime !== undefined && ts.performanceTime !== undefined && ts.performanceTime > 0
      ? ts.contextTime - ts.performanceTime / 1000
      : this.ctx.currentTime - this.ctx.outputLatency - this.ctx.baseLatency - performance.now() / 1000;
    // The two clocks drift slowly but each sample jitters with the audio callback; smooth it, snapping on big jumps
    // (context start, device change).
    if (this.offset === null || Math.abs(raw - this.offset) > 0.02) this.offset = raw;
    else this.offset += (raw - this.offset) * 0.05;
    return { contextTime: this.offset, performanceTime: 0 };
  }
  private offset: number | null = null;

  /** Starts the buffer a little ahead and returns the context time at which its first sample plays. */
  play(buffer: AudioBuffer, lead = 0.25) {
    this.silence();
    const at = this.ctx.currentTime + lead;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer; src.connect(this.master); src.start(at);
    this.source = src;
    return at;
  }

  stop() { try { this.source?.stop(); } catch { /* already stopped */ } this.source = null; }

  /** Live hit sounds, layered so every press feels like a drum. */
  hit(kind: 'boom' | 'pik' | 'big' | 'roll' | 'miss' | 'hey') {
    const t = this.ctx.currentTime, out = this.hits;
    if (kind === 'boom') inst.boom(this.ctx, out, t);
    else if (kind === 'pik') inst.pik(this.ctx, out, t);
    else if (kind === 'big') { inst.boom(this.ctx, out, t, 1.2); inst.pik(this.ctx, out, t, 1); inst.clap(this.ctx, out, t + 0.005); }
    else if (kind === 'roll') inst.sizzle(this.ctx, out, t, 3);
    else if (kind === 'hey') inst.hey(this.ctx, out, t);
    else inst.block(this.ctx, out, t, 0.4);
  }

  /** A knead press: a doughy squish whose pitch climbs with progress (0..1). */
  knead(progress: number) {
    const t = this.ctx.currentTime, out = this.hits;
    inst.squish(this.ctx, out, t, 180 + progress * 520);
  }

  /** A knead that ran out of time: the dough sags with a falling raspberry. */
  deflate() { inst.raspberry(this.ctx, this.hits, this.ctx.currentTime); }

  /**
   * The song-clear noise, with no melody: the song itself was the music. Pot-lid crashes and sizzles, a big drum hit,
   * a roll of claps and the crowd cheering.
   */
  cheer() {
    this.silence();
    const t0 = this.ctx.currentTime + 0.05, out = this.scheduled;
    inst.boom(this.ctx, out, t0, 1.4);
    inst.pik(this.ctx, out, t0 + 0.01, 1.2);
    for (let i = 0; i < 3; i++) inst.clap(this.ctx, out, t0 + 0.02 + i * 0.03, 1);
    inst.sizzle(this.ctx, out, t0 + 0.05, 3, true);
    for (let i = 0; i < 4; i++) inst.hey(this.ctx, out, t0 + 0.1 + i * 0.09, 1.4);
    // Scattered applause and lid clangs while the tally counts up.
    for (let i = 0; i < 18; i++) inst.clap(this.ctx, out, t0 + 0.4 + i * 0.11 + Math.random() * 0.05, 0.35 + Math.random() * 0.3);
    for (const d of [0.9, 1.6]) { inst.boom(this.ctx, out, t0 + d, 1); inst.sizzle(this.ctx, out, t0 + d, 2.5, true); }
  }

  /** A metronome click at context time t, for calibration. */
  click(t: number, accent: boolean) {
    inst.block(this.ctx, this.scheduled, t, accent ? 1.4 : 0.9);
    if (accent) inst.kick(this.ctx, this.scheduled, t, 0.6);
  }

  get latencyReport() {
    return { base: this.ctx.baseLatency, output: this.ctx.outputLatency, rate: this.ctx.sampleRate };
  }
}
