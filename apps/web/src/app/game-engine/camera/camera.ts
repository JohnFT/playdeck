import type { WorldPosition } from '@bla/game-models';

export interface CameraBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

/**
 * World camera. Holds position (centre, world units) and zoom; knows the screen size.
 * Pure — the renderer applies it to layers. Parallax is computed relative to `ref`
 * so far layers stay framed when the camera rests at its reference position.
 */
export class Camera {
  x = 0;
  y = 0;
  zoom = 1;
  viewW = 1;
  viewH = 1;
  /** Base zoom derived from viewport; cinematic zoom multiplies it. */
  baseZoom = 1;
  zoomFactor = 1;
  ref: WorldPosition = { x: 0, y: 0 };

  constructor(
    public bounds: CameraBounds,
    /** World units visible vertically at base zoom. */
    private readonly visibleWorldHeight: number,
  ) {}

  resize(w: number, h: number): void {
    this.viewW = Math.max(w, 1);
    this.viewH = Math.max(h, 1);
    // Fit height, but never show more than the world width.
    const byHeight = this.viewH / this.visibleWorldHeight;
    const byWidth = this.viewW / (this.bounds.maxX - this.bounds.minX);
    this.baseZoom = Math.max(byHeight, byWidth);
    this.ref = { x: 0, y: this.bounds.minY + this.viewH / (2 * this.baseZoom) };
    this.updateZoom();
  }

  updateZoom(): void {
    this.zoom = this.baseZoom * this.zoomFactor;
  }

  /** Clamp to bounds so the view never leaves the illustrated world. */
  clamp(): void {
    const halfW = this.viewW / (2 * this.zoom);
    const halfH = this.viewH / (2 * this.zoom);
    const { minX, maxX, minY, maxY } = this.bounds;
    this.x = maxX - minX <= halfW * 2 ? (minX + maxX) / 2 : Math.min(Math.max(this.x, minX + halfW), maxX - halfW);
    this.y = maxY - minY <= halfH * 2 ? (minY + maxY) / 2 : Math.min(Math.max(this.y, minY + halfH), maxY - halfH);
  }

  /** Critically-damped-ish follow, frame-rate independent. */
  follow(target: WorldPosition, dtSec: number, stiffness = 4): void {
    const k = 1 - Math.exp(-stiffness * dtSec);
    this.x += (target.x - this.x) * k;
    this.y += (target.y - this.y) * k;
    this.clamp();
  }

  /** Screen-space offset for a layer with the given parallax factors. */
  layerOffset(factorX: number, factorY: number): WorldPosition {
    const cx = this.ref.x + (this.x - this.ref.x) * factorX;
    const cy = this.ref.y + (this.y - this.ref.y) * factorY;
    return { x: this.viewW / 2 - cx * this.zoom, y: this.viewH / 2 - cy * this.zoom };
  }

  screenToWorld(sx: number, sy: number): WorldPosition {
    const o = this.layerOffset(1, 1);
    return { x: (sx - o.x) / this.zoom, y: (sy - o.y) / this.zoom };
  }
}
