/** Short-lived visual effects: particles, comic stamps, rings. Times are real seconds (performance clock). */

export interface Particle { x: number; y: number; vx: number; vy: number; spin: number; angle: number; size: number; color: string; born: number; life: number; shape: 'slice' | 'confetti' | 'spark' }
export interface Stamp { text: string; sub?: string; x: number; y: number; color: string; size: number; born: number; life: number; tilt: number }
export interface Ring { x: number; y: number; color: string; born: number; radius: number }

export const PALETTE = {
  ink: '#2b1533', cream: '#fff1d6', boom: '#ff4f5e', pik: '#27c3c9', gold: '#f2c94c', lantern: '#ff9f43', lanternHot: '#ffd166',
  night: '#2a2470', violet: '#4a2f8a', pink: '#e86aa0', mint: '#5fe0b4',
};

export class Effects {
  particles: Particle[] = [];
  stamps: Stamp[] = [];
  rings: Ring[] = [];

  clear() { this.particles = []; this.stamps = []; this.rings = []; }

  burst(x: number, y: number, now: number, color: string, count: number, shape: Particle['shape'] = 'slice', speed = 520) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.8);
      this.particles.push({
        x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - speed * 0.4, spin: (Math.random() - 0.5) * 18, angle: Math.random() * 6,
        size: shape === 'confetti' ? 10 + Math.random() * 10 : shape === 'spark' ? 5 + Math.random() * 5 : 14 + Math.random() * 14,
        color, born: now, life: 0.6 + Math.random() * 0.5, shape,
      });
    }
  }

  /** A volley of fireworks shooting up from the bottom edge: rockets burst into sparks near the top. */
  volley(width: number, height: number, now: number, colors: string[]) {
    for (let i = 0; i < 6; i++) {
      const x = width * (0.1 + Math.random() * 0.8);
      this.particles.push({ x, y: height + 10, vx: (Math.random() - 0.5) * 120, vy: -(1500 + Math.random() * 500), spin: 0, angle: 0, size: 9,
        color: colors[i % colors.length]!, born: now + i * 0.07, life: 0.55 + Math.random() * 0.25, shape: 'spark' });
    }
  }

  stamp(text: string, x: number, y: number, now: number, color: string, size = 110, sub?: string, life = 0.8) {
    // One stamp per spot: a new one replaces whatever is still showing near it.
    this.stamps = this.stamps.filter(s => Math.hypot(s.x - x, s.y - y) > 200 || s.size > size * 1.5);
    this.stamps.push({ text, sub, x, y, color, size, born: now, life, tilt: (Math.random() - 0.5) * 0.25 });
  }

  ring(x: number, y: number, now: number, color: string, radius = 90) { this.rings.push({ x, y, color, born: now, radius }); }

  update(dt: number, now: number) {
    const keep: Particle[] = [];
    for (const p of this.particles) {
      if (now < p.born) { keep.push(p); continue; }
      const age = now - p.born;
      if (age > p.life) {
        // Rockets explode into sparks when they burn out.
        if (p.shape === 'spark' && p.vy < -900) this.burst(p.x, p.y, now, p.color, 26, 'spark', 620);
        continue;
      }
      p.vy += (p.shape === 'confetti' ? 500 : 1400) * dt;
      if (p.shape === 'confetti') { p.vx *= 0.985; p.vy = Math.min(p.vy, 260); }
      p.x += p.vx * dt; p.y += p.vy * dt; p.angle += p.spin * dt;
      keep.push(p);
    }
    this.particles = keep.length > 1500 ? keep.slice(-1500) : keep;
    this.stamps = this.stamps.filter(s => now - s.born < s.life);
    this.rings = this.rings.filter(r => now - r.born < 0.35);
  }
}

export const easeOutBack = (u: number) => { const c = 1.9; return 1 + (c + 1) * (u - 1) ** 3 + c * (u - 1) ** 2; };
