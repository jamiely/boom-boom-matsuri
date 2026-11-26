// TEMPORARY stub; replaced by the designer's chef from branch m2-chef.
export type ChefMove = 'chop' | 'flip' | 'whisk' | 'simmer' | 'knead' | 'singed' | 'miss';
export class Chef {
  simmering = false; whisking = false; bowl = 0; dough = 0; hype = 0;
  private last: { move: ChefMove; at: number } | null = null;
  act(move: ChefMove, _side: -1 | 0 | 1, now: number) { this.last = { move, at: now }; }
  update(_dt: number) {}
  draw(g: CanvasRenderingContext2D, x: number, y: number, scale: number, now: number, beat: number) {
    const k = this.last && now - this.last.at < 0.2 ? 1 - (now - this.last.at) / 0.2 : 0;
    g.save(); g.translate(x, y); g.scale(scale * (1 + k * 0.2), scale * (1 - k * 0.2));
    g.fillStyle = '#ff4f5e'; g.strokeStyle = '#2b1533'; g.lineWidth = 10;
    g.beginPath(); g.ellipse(0, -110 - Math.abs(Math.sin(beat * Math.PI)) * 10, 112, 100, 0, 0, 7); g.fill(); g.stroke();
    g.restore();
  }
  reset() { this.last = null; this.bowl = 0; this.dough = 0; this.hype = 0; this.simmering = false; this.whisking = false; }
}
