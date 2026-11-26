import type { Note } from '../core/chart';
import type { Grade } from '../core/play';
import type { Juice } from '../juice/core';
import { Effects, PALETTE as C, easeOutBack } from './fx';

export const W = 1050, H = 1680;
export const LANE = { x: 525, width: 400, hitY: 1210, speed: 560 };
const FONT = "'Dela Gothic One', 'Arial Black', 'Hiragino Sans', sans-serif";

export interface NoteView { note: Note; result: Grade | null; hitAt?: number }
export interface Mascot { squash: number; mood: 'happy' | 'sweat' | 'star'; arm: -1 | 0 | 1; armAt: number }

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

  /** The cream paper lane with its hit circle. */
  lane(pulse: number, flashSide: number) {
    const g = this.g, { x, width, hitY } = LANE, left = x - width / 2;
    g.fillStyle = 'rgba(43,21,51,0.35)'; g.fillRect(left - 40, 0, width + 80, H);
    g.fillStyle = C.cream; g.strokeStyle = C.ink; g.lineWidth = 10;
    g.beginPath(); g.roundRect(left, -20, width, hitY + 140, 30); g.fill(); g.stroke();
    // Paper fibres
    g.strokeStyle = 'rgba(43,21,51,0.06)'; g.lineWidth = 3;
    for (let y = 40; y < hitY + 100; y += 56) { g.beginPath(); g.moveTo(left + 20, y); g.lineTo(left + width - 20, y + 6); g.stroke(); }
    // Side guides: BOOM half and PIK half
    g.fillStyle = 'rgba(255,79,94,0.08)'; g.fillRect(left + 5, 0, width / 2 - 5, hitY + 115);
    g.fillStyle = 'rgba(39,195,201,0.08)'; g.fillRect(x, 0, width / 2 - 5, hitY + 115);
    const r = 78 + pulse * 8;
    if (flashSide) {
      g.fillStyle = flashSide < 0 ? 'rgba(255,79,94,0.35)' : flashSide > 1 ? 'rgba(242,201,76,0.45)' : 'rgba(39,195,201,0.35)';
      g.beginPath(); g.arc(x, hitY, r + 30, 0, 7); g.fill();
    }
    g.lineWidth = 10; g.strokeStyle = C.ink;
    g.beginPath(); g.arc(x, hitY, r, 0, 7); g.stroke();
    g.lineWidth = 5; g.strokeStyle = C.gold;
    g.beginPath(); g.arc(x, hitY, r - 12, 0, 7); g.stroke();
    g.setLineDash([12, 12]); g.strokeStyle = 'rgba(43,21,51,0.35)'; g.lineWidth = 4;
    g.beginPath(); g.moveTo(left + 10, hitY); g.lineTo(x - r - 6, hitY); g.moveTo(x + r + 6, hitY); g.lineTo(left + width - 10, hitY); g.stroke();
    g.setLineDash([]);
  }

  /** Notes, drawn from the far end so near notes sit on top. `t` is the visual song time. */
  notes(views: NoteView[], t: number, now: number) {
    const { x, hitY, speed } = LANE;
    for (let i = views.length - 1; i >= 0; i--) {
      const { note, result, hitAt } = views[i]!;
      const y = hitY - (note.time - t) * speed;
      if (note.kind === 'roll') {
        const yEnd = hitY - (note.end - t) * speed;
        if (y < -100 || yEnd > H) continue;
        this.roll(x, Math.min(y, hitY + 10), yEnd, now);
        continue;
      }
      if (result !== null && result !== 'miss') continue;
      if (y < -120 || y > H + 120) continue;
      const big = note.kind === 'big';
      const side = note.kind === 'tap' ? (note.side === 'left' ? -1 : 1) : 0;
      const nx = x + side * 52 + (result === 'miss' ? Math.sin(now * 30) * 6 : 0);
      const near = Math.max(0, 1 - Math.abs(note.time - t) / 0.6);
      const color = big ? C.gold : side < 0 ? C.boom : C.pik;
      this.bubble(nx, y, big ? 92 : 62, color, result === 'miss' ? 'dizzy' : near > 0.6 ? 'excited' : 'happy', side, big, hitAt);
    }
  }

  private bubble(x: number, y: number, r: number, color: string, mood: 'happy' | 'excited' | 'dizzy', side: number, big: boolean, _hitAt?: number) {
    const g = this.g;
    g.save(); g.translate(x, y);
    // Side tab, so colour is never the only cue
    if (side) {
      g.fillStyle = C.ink;
      g.beginPath(); g.moveTo(side * (r + 30), 0); g.lineTo(side * (r - 4), -22); g.lineTo(side * (r - 4), 22); g.closePath(); g.fill();
    }
    g.fillStyle = 'rgba(43,21,51,0.25)'; g.beginPath(); g.ellipse(6, 10, r, r, 0, 0, 7); g.fill();
    g.fillStyle = color; g.strokeStyle = C.ink; g.lineWidth = big ? 12 : 9;
    g.beginPath(); g.arc(0, 0, r, 0, 7); g.fill(); g.stroke();
    if (big) { g.strokeStyle = C.cream; g.lineWidth = 6; g.beginPath(); g.arc(0, 0, r - 16, 0, 7); g.stroke(); }
    g.fillStyle = 'rgba(255,255,255,0.45)'; g.beginPath(); g.ellipse(-r * 0.35, -r * 0.42, r * 0.28, r * 0.16, -0.5, 0, 7); g.fill();
    g.restore();
    this.face(x, y + r * 0.08, r * 0.62, null, mood, 0);
    if (big) this.label('FLIP!', x, y + r + 34, 30, C.gold);
  }

  private roll(x: number, yHead: number, yTail: number, now: number) {
    const g = this.g, r = 56;
    g.fillStyle = C.lanternHot; g.strokeStyle = C.ink; g.lineWidth = 9;
    g.beginPath(); g.roundRect(x - r, yTail - r, r * 2, Math.max(r * 2, yHead - yTail + r * 2), r); g.fill(); g.stroke();
    g.strokeStyle = 'rgba(255,241,214,0.8)'; g.lineWidth = 6;
    for (let y = yTail; y < yHead; y += 46) { g.beginPath(); g.arc(x + Math.sin(now * 12 + y) * 8, y, 18, 0.3, 2.8); g.stroke(); }
    this.face(x, yHead, r * 0.6, null, 'excited', 0);
    this.label('WHISK!!', x, yHead - r - 26, 34, C.lanternHot);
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

  /** Bonbon the tomato chef at the counter, with knife (left) and spatula (right). */
  mascot(m: Mascot, now: number, beat: number) {
    const g = this.g, x = LANE.x, y = 1545;
    // Counter
    g.fillStyle = '#c0613a'; g.strokeStyle = C.ink; g.lineWidth = 10;
    g.beginPath(); g.roundRect(60, 1600, W - 120, 120, 24); g.fill(); g.stroke();
    g.fillStyle = '#e48a52'; g.fillRect(70, 1610, W - 140, 20);
    const bob = Math.abs(Math.sin(beat * Math.PI)) * 10, sq = m.squash;
    const armAge = now - m.armAt, swing = Math.max(0, 1 - armAge / 0.15);
    // Arms with tools
    for (const side of [-1, 1] as const) {
      const active = m.arm === side || m.arm === 0;
      const lift = active ? swing : 0;
      g.save(); g.translate(x + side * 96, y - 10 - bob); g.rotate(side * (0.9 - lift * 1.4));
      g.strokeStyle = C.ink; g.lineWidth = 22; g.lineCap = 'round';
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -80); g.stroke();
      g.strokeStyle = C.boom; g.lineWidth = 12; g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -80); g.stroke();
      if (side < 0) { g.fillStyle = '#dfe6f0'; g.strokeStyle = C.ink; g.lineWidth = 6; g.beginPath(); g.moveTo(-8, -86); g.lineTo(26, -150); g.lineTo(12, -86); g.closePath(); g.fill(); g.stroke(); }
      else { g.fillStyle = '#a7b3c2'; g.strokeStyle = C.ink; g.lineWidth = 6; g.beginPath(); g.roundRect(-26, -158, 52, 56, 8); g.fill(); g.stroke(); }
      if (lift > 0.3) {
        g.strokeStyle = 'rgba(255,241,214,0.9)'; g.lineWidth = 5;
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(-30 + k * 30, -170); g.lineTo(-40 + k * 30, -200); g.stroke(); }
      }
      g.restore();
    }
    // Body
    g.save(); g.translate(x, y - bob); g.scale(1 + sq * 0.22, 1 - sq * 0.22);
    g.fillStyle = C.boom; g.strokeStyle = C.ink; g.lineWidth = 10;
    g.beginPath(); g.ellipse(0, 0, 112, 100, 0, 0, 7); g.fill(); g.stroke();
    g.fillStyle = '#5fbf4a'; g.beginPath(); g.ellipse(0, -96, 30, 12, 0, 0, 7); g.fill(); g.stroke();
    // Chef hat
    g.fillStyle = C.cream;
    g.beginPath(); g.roundRect(-56, -170, 112, 66, 14); g.fill(); g.stroke();
    for (const hx of [-40, 0, 40]) { g.beginPath(); g.arc(hx, -176, 34 + Math.sin(now * 3 + hx) * 2, 0, 7); g.fill(); g.stroke(); }
    g.fillStyle = C.pik; g.fillRect(-56, -126, 112, 16); g.strokeRect(-56, -126, 112, 16);
    g.restore();
    this.face(x, y - bob + 6, 78, null, m.mood === 'sweat' ? 'sweat' : m.mood === 'star' ? 'star' : 'happy', sq);
    // Cheeks
    g.fillStyle = 'rgba(255,190,190,0.8)';
    g.beginPath(); g.ellipse(x - 70, y - bob + 26, 16, 10, 0, 0, 7); g.ellipse(x + 70, y - bob + 26, 16, 10, 0, 0, 7); g.fill();
  }

  /** The dish beside the lane: a pancake stack that grows with every good hit. */
  dish(layers: number, toppings: number, wobble: number) {
    const g = this.g, x = 900, base = 1585;
    g.fillStyle = C.cream; g.strokeStyle = C.ink; g.lineWidth = 8;
    g.beginPath(); g.ellipse(x, base, 120, 28, 0, 0, 7); g.fill(); g.stroke();
    const n = Math.min(layers, 16);
    for (let i = 0; i < n; i++) {
      const lean = Math.sin(i * 0.7 + wobble * 20) * wobble * 14 * (i / 10);
      g.fillStyle = i % 2 ? '#e8a54b' : '#f2bd62';
      g.beginPath(); g.ellipse(x + lean, base - 14 - i * 18, 84, 20, 0, 0, 7); g.fill(); g.stroke();
    }
    const top = base - 14 - n * 18;
    if (toppings > 0) { g.fillStyle = '#ffe27a'; g.beginPath(); g.roundRect(x - 22, top - 18, 44, 30, 6); g.fill(); g.stroke(); }
    if (toppings > 1) { g.fillStyle = 'rgba(152,74,20,0.85)'; g.beginPath(); g.ellipse(x, top + 6, 80, 16, 0, 0, Math.PI); g.fill(); }
    if (toppings > 2) { g.fillStyle = C.boom; g.beginPath(); g.arc(x, top - 34, 18, 0, 7); g.fill(); g.stroke(); }

  }

  /** Outlined comic text. */
  label(text: string, x: number, y: number, size: number, color: string, tilt = 0, align: CanvasTextAlign = 'center') {
    const g = this.g;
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
    this.g.translate(LANE.x, LANE.hitY);
    this.g.scale(zoom, zoom);
    this.g.rotate(juice.shake.roll);
    this.g.translate(-LANE.x + juice.shake.x * 14 + juice.kick.x * 30, -LANE.hitY + juice.shake.y * 14 + juice.kick.y * 30);
  }

  flash(juice: Juice) {
    const f = juice.flash;
    if (!f) return;
    this.g.fillStyle = f.color; this.g.globalAlpha = f.opacity; this.g.fillRect(0, 0, W, H); this.g.globalAlpha = 1;
  }
}
