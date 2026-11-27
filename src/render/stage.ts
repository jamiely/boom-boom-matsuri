import type { Note } from '../core/chart';
import type { Grade } from '../core/play';
import type { Juice } from '../juice/core';
import { Effects, PALETTE as C, easeOutBack } from './fx';
import { FAR, HIGHWAY, LANE_X, NEAR, project, yOf } from './projection';

export const W = 1050, H = 1680;
/** Where the hit line and the drum targets are, for effects anchored to them. */
export const HIT = { y: HIGHWAY.hitY, left: HIGHWAY.cx + LANE_X.left, right: HIGHWAY.cx + LANE_X.right, x: HIGHWAY.cx };
const FONT = "'Dela Gothic One', 'Arial Black', 'Hiragino Sans', sans-serif";

export interface NoteView {
  note: Note; result: Grade | null; holding?: boolean; popped?: boolean; singed?: boolean;
  /** Knead: presses so far, a 0..1 squish that decays after each press, and the first-time callout. */
  kneads?: number; squish?: number; callout?: boolean;
}

/** Plain-but-juicy Canvas 2D stage for the 1050×1680 portrait screen. */
export class Stage {
  readonly canvas = document.createElement('canvas');
  readonly g: CanvasRenderingContext2D;
  readonly fx = new Effects();

  constructor(parent: HTMLElement) {
    this.canvas.width = W; this.canvas.height = H;
    parent.append(this.canvas);
    this.g = this.canvas.getContext('2d')!;
    this.fit();
    addEventListener('resize', () => this.fit());
  }

  fit() {
    const scale = Math.min(innerWidth / W, innerHeight / H);
    this.canvas.style.width = `${W * scale}px`;
    this.canvas.style.height = `${H * scale}px`;
  }

  /** Scene backdrop: night sky, swaying lantern strings and stall silhouettes. `beat` is the song beat (fractional). */
  backdrop(beat: number, now: number, dim: number) {
    const g = this.g;
    const sky = g.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, C.night); sky.addColorStop(0.55, C.violet); sky.addColorStop(0.85, '#b4508f'); sky.addColorStop(1, '#ff9f6a');
    g.fillStyle = sky; g.fillRect(0, 0, W, H);
    // Stars
    g.fillStyle = 'rgba(255,241,214,0.7)';
    for (let i = 0; i < 40; i++) {
      const x = (i * 263) % W, y = (i * 151) % 700, tw = 1.5 + Math.sin(now * 2 + i) * 1.2;
      g.beginPath(); g.arc(x, y, Math.max(0.5, tw), 0, 7); g.fill();
    }
    // Moon with a face that winks every 8th beat
    this.face(905, 190, 70, '#fff1d6', Math.floor(beat) % 8 === 7 ? 'wink' : 'happy', 0);
    // Lantern strings
    const pulse = Math.pow(1 - (beat % 1), 3);
    for (let row = 0; row < 3; row++) {
      const y0 = 330 + row * 150, sag = 70, sway = Math.sin(beat * Math.PI) * 10 * (row + 1) / 3;
      g.strokeStyle = C.ink; g.lineWidth = 4;
      g.beginPath(); g.moveTo(-20, y0); g.quadraticCurveTo(W / 2 + sway, y0 + sag * 2, W + 20, y0); g.stroke();
      for (let i = 0; i < 7; i++) {
        const u = (i + 0.5 + (row % 2) * 0.5) / 7.5, x = -20 + u * (W + 40);
        const y = (1 - u) ** 2 * y0 + 2 * u * (1 - u) * (y0 + sag * 2) + u * u * y0;
        const hot = (i + row + Math.floor(beat)) % 3 === 0;
        g.fillStyle = `rgba(255,209,102,${0.18 + pulse * 0.25})`;
        g.beginPath(); g.arc(x, y + 34, 54, 0, 7); g.fill();
        g.save(); g.translate(x, y); g.rotate(Math.sin(beat * Math.PI + i) * 0.08);
        g.fillStyle = hot ? C.lanternHot : C.lantern; g.strokeStyle = C.ink; g.lineWidth = 5;
        g.beginPath(); g.ellipse(0, 34, 26, 32, 0, 0, 7); g.fill(); g.stroke();
        g.fillStyle = C.ink; g.fillRect(-14, 0, 28, 8); g.fillRect(-14, 62, 28, 8);
        g.restore();
      }
    }
    // Stall row silhouettes with steam
    for (let i = 0; i < 5; i++) {
      const x = i * 230 - 30, top = 1330 + (i % 2) * 30;
      g.fillStyle = '#3b1f55'; g.fillRect(x, top, 200, H - top);
      for (let s = 0; s < 6; s++) {
        g.fillStyle = s % 2 ? C.cream : C.boom; g.globalAlpha = 0.55;
        g.fillRect(x + s * 34, top - 40, 34, 40);
      }
      g.globalAlpha = 1;
      const steam = (now * 0.6 + i * 0.3) % 1;
      g.fillStyle = `rgba(255,241,214,${0.3 * (1 - steam)})`;
      g.beginPath(); g.arc(x + 100 + Math.sin(now + i) * 14, top - 60 - steam * 120, 24 + steam * 30, 0, 7); g.fill();
    }
    if (dim > 0) { g.fillStyle = `rgba(43,21,51,${dim})`; g.fillRect(0, 0, W, H); }
  }

  /**
   * The highway: a cream paper strip in perspective, BOOM lane on the left and PIK lane on the right, beat lines
   * scrolling toward the two drum targets on the hit line. `t` is the visual song time, `beatLen` seconds per beat.
   */
  highway(t: number, beatLen: number, flash: { left: number; right: number }) {
    const g = this.g, half = HIGHWAY.width / 2, cx = HIGHWAY.cx;
    const far = { y: yOf(FAR), w: half * FAR }, near = { y: yOf(NEAR), w: half * NEAR };
    const strip = (from: number, to: number) => {
      g.beginPath();
      g.moveTo(cx + from * far.w, far.y); g.lineTo(cx + to * far.w, far.y);
      g.lineTo(cx + to * near.w, near.y); g.lineTo(cx + from * near.w, near.y); g.closePath();
    };
    // Shadow and paper
    g.fillStyle = 'rgba(43,21,51,0.45)'; g.beginPath();
    g.moveTo(cx - far.w - 30, far.y); g.lineTo(cx + far.w + 30, far.y); g.lineTo(cx + near.w + 50, near.y + 20); g.lineTo(cx - near.w - 50, near.y + 20); g.fill();
    const paper = g.createLinearGradient(0, far.y, 0, near.y);
    paper.addColorStop(0, '#6b4a8a'); paper.addColorStop(0.35, '#e9d6c0'); paper.addColorStop(1, C.cream);
    g.fillStyle = paper; strip(-1, 1); g.fill();
    // Lane tints, so a note's side is clear even far away
    g.fillStyle = 'rgba(255,79,94,0.13)'; strip(-1, 0); g.fill();
    g.fillStyle = 'rgba(39,195,201,0.13)'; strip(0, 1); g.fill();
    // Beat lines: bar lines thick, beats thin
    const first = Math.ceil((t - 0.3) / beatLen);
    for (let k = first; k * beatLen - t < HIGHWAY.look; k++) {
      const p = project(k * beatLen - t), w = half * p.s;
      if (p.y > near.y) continue;
      g.strokeStyle = k % 4 === 0 ? 'rgba(43,21,51,0.35)' : 'rgba(43,21,51,0.14)';
      g.lineWidth = (k % 4 === 0 ? 7 : 4) * p.s;
      g.beginPath(); g.moveTo(cx - w, p.y); g.lineTo(cx + w, p.y); g.stroke();
    }
    // Lane divider and rails
    g.strokeStyle = 'rgba(43,21,51,0.3)'; g.lineWidth = 4; g.setLineDash([18, 14]);
    g.beginPath(); g.moveTo(cx, far.y); g.lineTo(cx, near.y); g.stroke(); g.setLineDash([]);
    g.strokeStyle = C.ink; g.lineWidth = 10; strip(-1, 1); g.stroke();
    // Far end fades into the night
    const fade = g.createLinearGradient(0, far.y - 4, 0, far.y + 130);
    fade.addColorStop(0, 'rgba(42,36,112,1)'); fade.addColorStop(1, 'rgba(42,36,112,0)');
    g.fillStyle = fade; g.fillRect(cx - far.w - 40, far.y - 6, far.w * 2 + 80, 140);
    // Hit line and the two drum targets
    const y = HIGHWAY.hitY;
    g.strokeStyle = C.ink; g.lineWidth = 14; g.beginPath(); g.moveTo(cx - half, y); g.lineTo(cx + half, y); g.stroke();
    g.strokeStyle = C.gold; g.lineWidth = 6; g.beginPath(); g.moveTo(cx - half + 8, y); g.lineTo(cx + half - 8, y); g.stroke();
    for (const side of ['left', 'right'] as const) {
      const x = cx + LANE_X[side], color = side === 'left' ? C.boom : C.pik, f = Math.max(0, 1 - flash[side]);
      const pulse = Math.pow(1 - ((t / beatLen) % 1 + 1) % 1, 4);
      if (f > 0) {
        g.fillStyle = color; g.globalAlpha = 0.5 * f;
        g.beginPath(); g.ellipse(x, y, 150 + 40 * (1 - f), 70 + 20 * (1 - f), 0, 0, 7); g.fill(); g.globalAlpha = 1;
        // A light beam up the lane
        const beam = g.createLinearGradient(0, y, 0, y - 500);
        beam.addColorStop(0, color); beam.addColorStop(1, 'rgba(0,0,0,0)');
        g.fillStyle = beam; g.globalAlpha = 0.35 * f; g.fillRect(x - 110, y - 500, 220, 500); g.globalAlpha = 1;
      }
      const r = 92 + pulse * 6 - f * 8;
      g.fillStyle = 'rgba(43,21,51,0.18)'; g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, 7); g.fill();
      g.lineWidth = 12; g.strokeStyle = C.ink; g.beginPath(); g.ellipse(x, y, r, r * 0.42, 0, 0, 7); g.stroke();
      g.lineWidth = 7; g.strokeStyle = color; g.beginPath(); g.ellipse(x, y, r - 10, r * 0.42 - 6, 0, 0, 7); g.stroke();
    }
  }

  /** Notes on the highway, drawn far to near so near notes sit on top. `t` is the visual song time. */
  notes(views: NoteView[], t: number, now: number) {
    for (let i = views.length - 1; i >= 0; i--) {
      const v = views[i]!, { note, result } = v, dt = note.time - t;
      const end = 'end' in note ? note.end - t : dt;
      if (dt > HIGHWAY.look || end < -0.3) continue;
      if (note.kind === 'roll') { this.whiskBand(Math.max(0, dt), end, now); continue; }
      if (note.kind === 'balloon') {
        if (v.popped || end < -0.25) continue;
        this.dough(Math.max(0, dt), end, note.end - note.time, v.kneads ?? 0, note.need, v.squish ?? 0, v.callout ?? false, now);
        continue;
      }
      if (note.kind === 'hold') {
        if (result !== null && result !== 'miss') continue;
        this.simmerBand(note.side, v.holding ? 0 : dt, end, result === 'miss', now);
        continue;
      }
      if (note.kind === 'hotpan') { this.hotPan(note.side, dt, Boolean(v.singed), now); continue; }
      if (result !== null && result !== 'miss') continue;
      if (dt < -0.3) continue;
      const miss = result === 'miss', near = Math.max(0, 1 - Math.abs(dt) / 0.5);
      const mood = miss ? 'dizzy' : near > 0.5 ? 'excited' : 'happy';
      if (note.kind === 'big') {
        const p = project(dt);
        this.pancake(p.x + (miss ? Math.sin(now * 30) * 6 : 0), p.y, p.s, mood, now);
        continue;
      }
      const p = project(dt, LANE_X[note.side]);
      const side = note.side === 'left' ? -1 : 1;
      this.bubble(p.x + (miss ? Math.sin(now * 30) * 6 * p.s : 0), p.y, 74 * p.s, side < 0 ? C.boom : C.pik, mood, side, p.s);
    }
  }

  /** A chop note: a round veggie bubble with a face, flattened onto the highway a little, with a side tab. */
  private bubble(x: number, y: number, r: number, color: string, mood: 'happy' | 'excited' | 'dizzy', side: number, s: number) {
    const g = this.g;
    g.save(); g.translate(x, y);
    // Side tab, so colour is never the only cue
    g.fillStyle = C.ink;
    g.beginPath(); g.moveTo(side * (r + 34 * s), 0); g.lineTo(side * (r - 4), -24 * s); g.lineTo(side * (r - 4), 24 * s); g.closePath(); g.fill();
    g.fillStyle = 'rgba(43,21,51,0.3)'; g.beginPath(); g.ellipse(0, r * 0.55, r * 1.05, r * 0.4, 0, 0, 7); g.fill();
    g.fillStyle = color; g.strokeStyle = C.ink; g.lineWidth = Math.max(3, 10 * s);
    g.beginPath(); g.ellipse(0, 0, r, r * 0.9, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(-r * 0.35, -r * 0.42, r * 0.28, r * 0.16, -0.5, 0, 7); g.fill();
    g.restore();
    this.face(x, y + r * 0.08, r * 0.62, null, mood, 0);
  }

  /** A BIG note: a giant gold pancake spanning both lanes; both drums together flip it. */
  private pancake(x: number, y: number, s: number, mood: 'happy' | 'excited' | 'dizzy', now: number) {
    const g = this.g, rx = 330 * s, ry = 70 * s;
    g.save(); g.translate(x, y);
    g.fillStyle = 'rgba(43,21,51,0.3)'; g.beginPath(); g.ellipse(0, ry * 0.7, rx * 1.04, ry * 0.8, 0, 0, 7); g.fill();
    g.fillStyle = '#c9822f'; g.strokeStyle = C.ink; g.lineWidth = Math.max(3, 11 * s);
    g.beginPath(); g.ellipse(0, ry * 0.25, rx, ry, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = C.gold; g.beginPath(); g.ellipse(0, 0, rx, ry, 0, 0, 7); g.fill(); g.stroke();
    g.strokeStyle = C.cream; g.lineWidth = Math.max(2, 6 * s); g.beginPath(); g.ellipse(0, 0, rx - 18 * s, ry - 12 * s, 0, 0, 7); g.stroke();
    // Butter pat that wobbles
    g.fillStyle = '#ffe27a'; g.strokeStyle = C.ink; g.lineWidth = Math.max(2, 5 * s);
    g.save(); g.rotate(Math.sin(now * 8) * 0.1); g.beginPath(); g.roundRect(-34 * s, -26 * s, 68 * s, 34 * s, 6 * s); g.fill(); g.stroke(); g.restore();
    g.restore();
    for (const side of [-1, 1]) this.face(x + side * rx * 0.55, y, 44 * s, null, mood, 0);
    if (s > 0.35) this.label('FLIP!', x, y - ry - 30 * s, 54 * s, C.gold);
  }

  /** A whisk roll: a cream band across both lanes from head to tail; mash either drum. */
  private whiskBand(head: number, tail: number, now: number) {
    const g = this.g, w = 400;
    const a = project(head), b = project(Math.min(tail, HIGHWAY.look));
    g.fillStyle = C.lanternHot; g.strokeStyle = C.ink; g.lineWidth = 9;
    g.beginPath(); g.moveTo(a.x - w * a.s, a.y); g.lineTo(b.x - w * b.s, b.y); g.lineTo(b.x + w * b.s, b.y); g.lineTo(a.x + w * a.s, a.y); g.closePath(); g.fill(); g.stroke();
    // Cream swirls scrolling along it
    g.strokeStyle = 'rgba(255,241,214,0.9)';
    for (let k = 0; k < 12; k++) {
      const u = ((k / 12 + now * 0.6) % 1), d = head + (Math.min(tail, HIGHWAY.look) - head) * u, p = project(d);
      g.lineWidth = 7 * p.s;
      g.beginPath(); g.ellipse(p.x + Math.sin(now * 10 + k) * 120 * p.s, p.y, 40 * p.s, 14 * p.s, 0, 0.3, 2.8); g.stroke();
    }
    this.face(a.x, a.y - 4, 50 * a.s, C.cream, 'excited', 0);
    if (a.s > 0.3) this.label('WHISK!!', a.x, a.y - 80 * a.s, 64 * a.s, C.lanternHot);
  }

  /**
   * A knead: one dough ball (no band, unlike a whisk's cream band or a simmer's steam ribbon) on a round board across
   * both lanes. It says KNEAD ×N with the presses left, shows both drums bouncing (either drum counts), and once it
   * reaches the hit line it sits there with a ring that runs out with the time left. Each press squishes and puffs it.
   */
  private dough(head: number, tail: number, length: number, kneads: number, need: number, squish: number, callout: boolean, now: number) {
    const g = this.g, a = project(head), s = a.s, progress = Math.min(1, kneads / need), left = Math.max(0, need - kneads);
    const live = head <= 0, deflate = tail < 0 ? Math.min(1, -tail / 0.2) : 0;
    const cy = a.y - 70 * s;
    // The board: a wooden round under the dough
    g.fillStyle = '#b9773f'; g.strokeStyle = C.ink; g.lineWidth = Math.max(3, 9 * s);
    g.beginPath(); g.ellipse(a.x, a.y, 230 * s, 58 * s, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = 'rgba(255,241,214,0.5)';
    for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(a.x + Math.cos(k * 2.3) * 160 * s, a.y + Math.sin(k * 1.7) * 28 * s, 5 * s, 0, 7); g.fill(); }
    // Time left: a ring around the dough that empties while it waits on the line
    const ringR = 150 * s;
    if (live && deflate === 0) {
      const u = Math.max(0, Math.min(1, tail / length));
      g.strokeStyle = 'rgba(43,21,51,0.5)'; g.lineWidth = 16 * s; g.beginPath(); g.arc(a.x, cy, ringR, 0, 7); g.stroke();
      g.strokeStyle = u < 0.3 ? C.boom : C.lanternHot; g.lineWidth = 10 * s;
      g.beginPath(); g.arc(a.x, cy, ringR, -Math.PI / 2, -Math.PI / 2 + u * Math.PI * 2); g.stroke();
    }
    // The dough: puffs with progress, squishes flat on each press, sags when it deflates
    const r = (82 + progress * 60) * s * (1 - deflate * 0.55), sq = squish * 0.28 + Math.sin(now * 14) * 0.03 * progress;
    g.save(); g.translate(a.x, cy + r * 0.15 * squish); g.scale(1 + sq + deflate * 0.4, 1 - sq - deflate * 0.35);
    g.fillStyle = deflate ? '#d9c6a8' : '#f7e3c2'; g.strokeStyle = C.ink; g.lineWidth = Math.max(3, 10 * s);
    g.beginPath(); g.ellipse(0, 0, r, r * 0.85, 0, 0, 7); g.fill(); g.stroke();
    // Fist prints from the kneading
    g.fillStyle = 'rgba(185,119,63,0.35)';
    for (let k = 0; k < Math.min(kneads, 6); k++) { g.beginPath(); g.ellipse(Math.cos(k * 2.1) * r * 0.5, Math.sin(k * 2.1) * r * 0.35, r * 0.14, r * 0.09, k, 0, 7); g.fill(); }
    g.fillStyle = 'rgba(255,190,190,0.7)'; g.beginPath(); g.ellipse(-r * 0.5, r * 0.15, r * 0.16, r * 0.1, 0, 0, 7); g.ellipse(r * 0.5, r * 0.15, r * 0.16, r * 0.1, 0, 0, 7); g.fill();
    g.restore();
    this.face(a.x, cy, r * 0.55, null, deflate ? 'dizzy' : progress > 0.6 ? 'excited' : 'happy', squish);
    if (deflate) return;
    // Either drum: a red and a teal drum bouncing fast on each side of the dough
    for (const side of [-1, 1]) {
      const bounce = Math.abs(Math.sin(now * 16 + (side > 0 ? 1.6 : 0))), dx = a.x + side * 205 * s, dy = cy - 10 * s - bounce * 26 * s;
      g.fillStyle = side < 0 ? C.boom : C.pik; g.strokeStyle = C.ink; g.lineWidth = Math.max(2, 6 * s);
      g.beginPath(); g.ellipse(dx, dy, 44 * s, 30 * s, 0, 0, 7); g.fill(); g.stroke();
      g.fillStyle = C.cream; g.beginPath(); g.ellipse(dx, dy - 8 * s, 32 * s, 14 * s, 0, 0, 7); g.fill();
      // Motion ticks above the bouncing drum
      g.strokeStyle = C.cream; g.lineWidth = Math.max(2, 5 * s);
      for (const k of [-1, 0, 1]) { g.beginPath(); g.moveTo(dx + k * 18 * s, dy - 44 * s - (1 - bounce) * 8 * s); g.lineTo(dx + k * 22 * s, dy - 60 * s - (1 - bounce) * 8 * s); g.stroke(); }
    }
    // The instruction and the presses left, ticking down
    if (s > 0.36) {
      const pop = 1 + squish * 0.25;
      g.save(); g.translate(a.x, cy - ringR - 40 * s); g.scale(pop, pop);
      this.label(live ? `MASH! ×${left}` : `KNEAD ×${need}`, 0, 0, 70 * s, live ? C.lanternHot : C.cream, -0.04, 'center', 520 * s);
      g.restore();
      if (s > 0.5) this.label('EITHER DRUM', a.x, cy + ringR * 0.55 + 70 * s, 34 * s, C.cream, 0, 'center', 420 * s);
    }
    if (callout) {
      const wob = Math.sin(now * 8) * 0.04;
      g.save(); g.translate(W / 2, Math.max(330, cy - ringR - 170 * s)); g.rotate(wob);
      g.fillStyle = C.ink; g.beginPath(); g.roundRect(-330, -58, 660, 116, 30); g.fill();
      g.strokeStyle = C.lanternHot; g.lineWidth = 6; g.stroke();
      this.label('MASH THE DRUMS!', 0, -14, 64, C.lanternHot, 0, 'center', 600);
      this.label('FAST, UNTIL THE DOUGH POPS', 0, 36, 28, C.cream, 0, 'center', 600);
      g.restore();
    }
  }

  /** A simmer hold: a pot at the head, a ribbon of steam to the tail, in its drum's lane. */
  private simmerBand(side: 'left' | 'right', head: number, tail: number, boiled: boolean, now: number) {
    const g = this.g, lx = LANE_X[side], w = 70, color = side === 'left' ? C.boom : C.pik;
    const a = project(Math.max(-0.3, head), lx), b = project(Math.min(tail, HIGHWAY.look), lx);
    if (tail > head) {
      g.fillStyle = boiled ? 'rgba(150,140,170,0.6)' : color; g.globalAlpha = boiled ? 1 : 0.55; g.strokeStyle = C.ink; g.lineWidth = 7;
      g.beginPath(); g.moveTo(a.x - w * a.s, a.y); g.lineTo(b.x - w * b.s, b.y); g.lineTo(b.x + w * b.s, b.y); g.lineTo(a.x + w * a.s, a.y); g.closePath(); g.fill();
      g.globalAlpha = 1; g.stroke();
      // Tail cap: where to let go
      g.fillStyle = C.ink; g.beginPath(); g.ellipse(b.x, b.y, (w + 14) * b.s, 18 * b.s, 0, 0, 7); g.fill();
      g.strokeStyle = 'rgba(255,241,214,0.85)';
      for (let k = 0; k < 8; k++) {
        const u = (k / 8 + now * 0.5) % 1, p = project(head + (Math.min(tail, HIGHWAY.look) - head) * u, lx);
        g.lineWidth = 6 * p.s; g.beginPath(); g.arc(p.x + Math.sin(now * 5 + k) * 20 * p.s, p.y, 16 * p.s, Math.PI, 0); g.stroke();
      }
    }
    // The pot
    const r = 78 * a.s;
    g.save(); g.translate(a.x, a.y);
    g.fillStyle = '#5a5f73'; g.strokeStyle = C.ink; g.lineWidth = Math.max(3, 9 * a.s);
    g.beginPath(); g.roundRect(-r, -r * 0.7, r * 2, r * 1.1, r * 0.25); g.fill(); g.stroke();
    g.fillStyle = color; g.beginPath(); g.ellipse(0, -r * 0.7, r * 1.05, r * 0.3, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = C.ink; g.fillRect(-r * 1.3, -r * 0.45, r * 0.3, r * 0.18); g.fillRect(r, -r * 0.45, r * 0.3, r * 0.18);
    g.restore();
    this.face(a.x, a.y - r * 0.1, r * 0.5, null, boiled ? 'dizzy' : 'happy', 0);
    if (a.s > 0.3 && head > 0) this.label('HOLD', a.x, a.y - r * 1.4, 46 * a.s, C.cream);
  }

  /** A hot pan: don't press its drum while it passes. */
  private hotPan(side: 'left' | 'right', dt: number, singed: boolean, now: number) {
    if (dt < -0.3) return;
    const g = this.g, p = project(dt, LANE_X[side]), r = 76 * p.s, jit = Math.sin(now * 40) * 3 * p.s;
    g.save(); g.translate(p.x + jit, p.y);
    g.fillStyle = C.ink; g.fillRect(r * 0.8, -r * 0.12, r * 1.1, r * 0.24);
    g.fillStyle = singed ? '#3a3340' : '#d8382f'; g.strokeStyle = C.ink; g.lineWidth = Math.max(3, 10 * p.s);
    g.beginPath(); g.ellipse(0, 0, r, r * 0.55, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = singed ? '#555' : '#ff9a3c'; g.beginPath(); g.ellipse(0, -r * 0.05, r * 0.7, r * 0.35, 0, 0, 7); g.fill();
    // Heat shimmer
    g.strokeStyle = singed ? 'rgba(90,90,90,0.7)' : 'rgba(255,209,102,0.9)'; g.lineWidth = 5 * p.s;
    for (let k = -1; k <= 1; k++) {
      g.beginPath(); g.moveTo(k * r * 0.4, -r * 0.5);
      g.quadraticCurveTo(k * r * 0.4 + Math.sin(now * 12 + k) * 14 * p.s, -r * 0.9, k * r * 0.4, -r * 1.25); g.stroke();
    }
    g.restore();
    if (p.s > 0.3) this.label(singed ? 'OUCH' : '!!!', p.x, p.y - r * 1.5, 54 * p.s, singed ? '#a9b6ff' : C.boom);
  }


  /** A little face: dot eyes and a mouth; fill paints a head first. */
  face(x: number, y: number, s: number, fill: string | null, mood: 'happy' | 'excited' | 'dizzy' | 'wink' | 'sweat' | 'star', squash: number) {
    const g = this.g;
    g.save(); g.translate(x, y); g.scale(1 + squash * 0.25, 1 - squash * 0.25);
    if (fill) { g.fillStyle = fill; g.strokeStyle = C.ink; g.lineWidth = 8; g.beginPath(); g.arc(0, 0, s, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = C.ink; g.strokeStyle = C.ink; g.lineWidth = Math.max(3, s * 0.09); g.lineCap = 'round';
    const ex = s * 0.36, ey = -s * 0.18, er = s * 0.12;
    if (mood === 'dizzy') {
      for (const sx of [-1, 1]) { g.beginPath(); g.moveTo(sx * ex - er, ey - er); g.lineTo(sx * ex + er, ey + er); g.moveTo(sx * ex + er, ey - er); g.lineTo(sx * ex - er, ey + er); g.stroke(); }
      g.beginPath(); g.arc(0, s * 0.3, s * 0.14, 0, 7); g.stroke();
    } else if (mood === 'star') {
      for (const sx of [-1, 1]) this.star(sx * ex, ey, er * 2, C.lanternHot);
      g.fillStyle = C.boom; g.beginPath(); g.arc(0, s * 0.18, s * 0.32, 0, Math.PI); g.fill(); g.stroke();
    } else {
      g.beginPath(); g.arc(-ex, ey, mood === 'excited' ? er * 1.4 : er, 0, 7); g.fill();
      if (mood === 'wink') { g.beginPath(); g.moveTo(ex - er, ey); g.lineTo(ex + er, ey); g.stroke(); }
      else { g.beginPath(); g.arc(ex, ey, mood === 'excited' ? er * 1.4 : er, 0, 7); g.fill(); }
      if (mood === 'excited') { g.fillStyle = C.boom; g.beginPath(); g.arc(0, s * 0.16, s * 0.3, 0, Math.PI); g.fill(); g.stroke(); }
      else { g.beginPath(); g.arc(0, s * 0.1, s * 0.26, 0.2, Math.PI - 0.2); g.stroke(); }
      if (mood === 'sweat') { g.fillStyle = '#9fe3ff'; g.beginPath(); g.ellipse(s * 0.85, -s * 0.4, s * 0.12, s * 0.2, 0, 0, 7); g.fill(); g.stroke(); }
    }
    g.restore();
  }

  star(x: number, y: number, r: number, color: string) {
    const g = this.g;
    g.save(); g.translate(x, y); g.fillStyle = color; g.strokeStyle = C.ink; g.lineWidth = Math.max(2, r * 0.18);
    g.beginPath();
    for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, rr = i % 2 ? r * 0.45 : r; g.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); }
    g.closePath(); g.fill(); g.stroke(); g.restore();
  }

  /** The stall counter along the bottom of the screen, under the chef. */
  counter(beat: number) {
    const g = this.g, top = 1540;
    // Awning stripes peeking under the hit line
    g.fillStyle = '#c0613a'; g.strokeStyle = C.ink; g.lineWidth = 10;
    g.beginPath(); g.roundRect(30, top, W - 60, H - top + 30, 26); g.fill(); g.stroke();
    g.fillStyle = '#e48a52'; g.fillRect(40, top + 12, W - 80, 22);
    // Lantern glints along the counter edge, on the beat
    const pulse = Math.pow(1 - (((beat % 1) + 1) % 1), 3);
    for (let i = 0; i < 9; i++) {
      g.fillStyle = (i + Math.floor(beat)) % 3 === 0 ? `rgba(255,209,102,${0.5 + pulse * 0.5})` : 'rgba(255,241,214,0.35)';
      g.beginPath(); g.arc(90 + i * 109, top + 70, 9, 0, 7); g.fill();
    }
  }

  /** The song's dish on the counter, building up with `amount` (0..1) and earning toppings (0..3) from combos. */
  dish(kind: string, amount: number, toppings: number, now: number) {
    const g = this.g, x = 905, base = 1610, k = Math.min(1, Math.max(0, amount));
    g.lineWidth = 7; g.strokeStyle = C.ink;
    g.fillStyle = C.cream; g.beginPath(); g.ellipse(x, base, 118, 26, 0, 0, 7); g.fill(); g.stroke();
    let top = base - 10;
    if (kind === 'pancakes') {
      const n = Math.round(k * 12);
      for (let i = 0; i < n; i++) {
        g.fillStyle = i % 2 ? '#e8a54b' : '#f2bd62';
        g.beginPath(); g.ellipse(x + Math.sin(i * 1.7) * 4, base - 12 - i * 15, 80, 18, 0, 0, 7); g.fill(); g.stroke();
      }
      top = base - 12 - n * 15;
    } else if (kind === 'simmer') {
      g.fillStyle = '#7a3b2a'; g.beginPath(); g.moveTo(x - 100, base - 70); g.quadraticCurveTo(x, base + 40, x + 100, base - 70); g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#d9a35a'; g.beginPath(); g.ellipse(x, base - 70, 100, 18 * (0.4 + k * 0.6), 0, 0, 7); g.fill(); g.stroke();
      for (let i = 0; i < Math.round(k * 8); i++) { g.fillStyle = i % 2 ? '#f4f1e6' : '#6fbf5a'; g.fillRect(x - 70 + i * 18, base - 76 + Math.sin(i) * 5, 12, 10); }
      for (let i = 0; i < 3; i++) {
        const u = (now * 0.5 + i / 3) % 1;
        g.fillStyle = `rgba(255,241,214,${0.4 * (1 - u) * (0.3 + k)})`; g.beginPath(); g.arc(x - 40 + i * 40 + Math.sin(now * 2 + i) * 10, base - 100 - u * 110, 16 + u * 20, 0, 7); g.fill();
      }
      top = base - 90;
    } else if (kind === 'noodles') {
      const h = 16 + k * 80;
      g.fillStyle = '#e9b44c'; g.beginPath(); g.ellipse(x, base - 10 - h / 2, 96, h / 2 + 8, 0, 0, 7); g.fill(); g.stroke();
      g.strokeStyle = '#b6762a'; g.lineWidth = 4;
      for (let i = 0; i < 2 + Math.round(k * 8); i++) {
        g.beginPath(); g.arc(x - 60 + (i * 37) % 120, base - 14 - ((i * 23) % Math.max(1, h)), 18, 0.2, 2.9); g.stroke();
      }
      g.strokeStyle = C.ink; g.lineWidth = 7;
      top = base - 18 - h;
    } else {
      const tiers = Math.round(k * 3);
      for (let i = 0; i < tiers; i++) {
        const w = 100 - i * 24, h = 46;
        g.fillStyle = i % 2 ? '#ffd1dc' : '#fff1d6'; g.beginPath(); g.roundRect(x - w, base - 14 - (i + 1) * h, w * 2, h, 10); g.fill(); g.stroke();
        g.fillStyle = C.pink; g.fillRect(x - w + 4, base - 14 - (i + 1) * h, w * 2 - 8, 9);
      }
      top = base - 14 - tiers * 46;
      if (k >= 1) for (const cx of [-24, 0, 24]) {
        g.fillStyle = C.cream; g.fillRect(x + cx - 4, top - 36, 8, 36);
        g.fillStyle = C.lanternHot; g.beginPath(); g.ellipse(x + cx, top - 44 + Math.sin(now * 20 + cx) * 2, 6, 11, 0, 0, 7); g.fill();
      }
    }
    if (toppings > 0) { g.fillStyle = '#ffe27a'; g.beginPath(); g.roundRect(x - 22, top - 16, 44, 26, 6); g.fill(); g.stroke(); }
    if (toppings > 1) for (let i = 0; i < 6; i++) { g.fillStyle = [C.pink, C.mint, C.gold][i % 3]!; g.fillRect(x - 50 + i * 20, top - 4 + (i % 2) * 6, 10, 5); }
    if (toppings > 2) { g.fillStyle = C.boom; g.beginPath(); g.arc(x, top - 30, 17, 0, 7); g.fill(); g.stroke(); }
  }

  /** Shrinks a font size until `text` fits `maxWidth` (big text must never clip on a narrow portrait screen). */
  fitSize(text: string, size: number, maxWidth = W - 80) {
    this.g.font = `${size}px ${FONT}`;
    const w = this.g.measureText(text).width;
    return w > maxWidth ? Math.floor(size * maxWidth / w) : size;
  }

  /** Outlined comic text, shrunk to fit `maxWidth` (by default the screen less a margin) so it never clips. */
  label(text: string, x: number, y: number, size: number, color: string, tilt = 0, align: CanvasTextAlign = 'center', maxWidth = W - 70) {
    const g = this.g;
    size = this.fitSize(text, size, maxWidth);
    g.save(); g.translate(x, y); g.rotate(tilt);
    g.font = `${size}px ${FONT}`; g.textAlign = align; g.textBaseline = 'middle';
    g.lineJoin = 'round'; g.strokeStyle = C.ink; g.lineWidth = Math.max(6, size * 0.22);
    g.fillStyle = C.ink; g.fillText(text, size * 0.06, size * 0.08);
    g.strokeText(text, 0, 0); g.fillStyle = color; g.fillText(text, 0, 0);
    g.restore();
  }

  /** Particles, rings and stamps from the effects layer. */
  effects(now: number) {
    const g = this.g;
    for (const r of this.fx.rings) {
      const u = (now - r.born) / 0.35;
      g.strokeStyle = r.color; g.globalAlpha = 1 - u; g.lineWidth = 14 * (1 - u) + 2;
      g.beginPath(); g.arc(r.x, r.y, r.radius * (0.8 + u * 1.2), 0, 7); g.stroke();
    }
    g.globalAlpha = 1;
    for (const p of this.fx.particles) {
      if (now < p.born) continue;
      const u = (now - p.born) / p.life;
      g.save(); g.translate(p.x, p.y); g.rotate(p.angle); g.globalAlpha = Math.min(1, 2 - u * 2);
      g.fillStyle = p.color;
      if (p.shape === 'slice') { g.strokeStyle = C.ink; g.lineWidth = 4; g.beginPath(); g.arc(0, 0, p.size, 0, Math.PI); g.closePath(); g.fill(); g.stroke(); }
      else if (p.shape === 'confetti') g.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
      else { g.beginPath(); g.arc(0, 0, p.size, 0, 7); g.fill(); }
      g.restore();
    }
    g.globalAlpha = 1;
    for (const s of this.fx.stamps) {
      const u = (now - s.born) / s.life;
      const scale = u < 0.25 ? easeOutBack(u / 0.25) : 1, fade = u > 0.75 ? 1 - (u - 0.75) / 0.25 : 1;
      g.save(); g.globalAlpha = fade; g.translate(s.x, s.y); g.scale(scale, scale);
      this.label(s.text, 0, 0, s.size, s.color, s.tilt);
      if (s.sub) this.label(s.sub, 0, s.size * 0.78, s.size * 0.38, C.cream, s.tilt);
      g.restore();
    }
  }

  /** Applies the juice camera: shake, kick and FOV punch become a 2D transform around the hit circle. */
  camera(juice: Juice) {
    const zoom = 1 - juice.fovOffset * 0.01;
    this.g.translate(HIT.x, HIT.y);
    this.g.scale(zoom, zoom);
    this.g.rotate(juice.shake.roll);
    this.g.translate(-HIT.x + juice.shake.x * 14 + juice.kick.x * 30, -HIT.y + juice.shake.y * 14 + juice.kick.y * 30);
  }

  flash(juice: Juice) {
    const f = juice.flash;
    if (!f) return;
    this.g.fillStyle = f.color; this.g.globalAlpha = f.opacity; this.g.fillRect(0, 0, W, H); this.g.globalAlpha = 1;
  }
}
