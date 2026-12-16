import { Container, Graphics, Sprite, Texture } from 'pixi.js';
import type { Camera } from '../camera/camera';

interface Mote {
  g: Graphics;
  vx: number;
  vy: number;
  phase: number;
}

/**
 * Atmospheric effects layer (parallax factor 1.1): drifting pollen motes and a few
 * twinkling sparkles from the approved effects sheet. Pooled; no per-frame allocation.
 */
export class Atmosphere {
  readonly view = new Container();
  private motes: Mote[] = [];
  private sparkles: { sp: Sprite; phase: number }[] = [];
  private t = 0;

  constructor(
    sparkle: Texture,
    private readonly w: number,
    private readonly h: number,
    opts: { reducedMotion: boolean; quality: 'high' | 'low' },
  ) {
    const count = opts.quality === 'high' ? 70 : 25;
    for (let i = 0; i < count; i++) {
      const g = new Graphics().circle(0, 0, 1.2 + Math.random() * 1.8).fill({ color: 0xfffbe0, alpha: 0.75 });
      g.position.set(Math.random() * w, Math.random() * h);
      this.view.addChild(g);
      this.motes.push({ g, vx: 4 + Math.random() * 8, vy: -2 - Math.random() * 4, phase: Math.random() * 6.28 });
    }
    for (let i = 0; i < 14; i++) {
      const sp = new Sprite(sparkle);
      sp.anchor.set(0.5);
      sp.scale.set(0.12 + Math.random() * 0.1);
      sp.position.set(Math.random() * w, 120 + Math.random() * (h - 200));
      this.view.addChild(sp);
      this.sparkles.push({ sp, phase: Math.random() * 6.28 });
    }
    this.setReducedMotion(opts.reducedMotion);
  }

  setReducedMotion(reduced: boolean): void {
    this.view.visible = !reduced;
  }

  update(dt: number, cam: Camera): void {
    if (!this.view.visible) return;
    this.t += dt;
    for (const m of this.motes) {
      m.g.x += m.vx * dt;
      m.g.y += (m.vy + Math.sin(this.t + m.phase) * 6) * dt;
      if (m.g.x > this.w) m.g.x = 0;
      if (m.g.y < -150) m.g.y = this.h;
    }
    for (const s of this.sparkles) s.sp.alpha = Math.max(0, Math.sin(this.t * 1.7 + s.phase));
    const o = cam.layerOffset(1.1, 1.05);
    this.view.position.set(o.x, o.y);
    this.view.scale.set(cam.zoom);
  }
}
