import type { WorldPosition } from '@bla/game-models';

export interface PathSample extends WorldPosition {
  /** Unit direction of travel at this point. */
  dirX: number;
  dirY: number;
}

/** Arc-length parametrised polyline. Pure: no browser APIs, safe for SSR and unit tests. */
export class PathTrack {
  private readonly cum: number[] = [0];

  constructor(private readonly pts: readonly WorldPosition[]) {
    if (pts.length < 2) throw new Error('PathTrack needs at least two points');
    for (let i = 1; i < pts.length; i++) {
      this.cum.push(this.cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    }
  }

  get length(): number {
    return this.cum[this.cum.length - 1];
  }

  /** Arc length at waypoint index. */
  lengthAt(index: number): number {
    return this.cum[Math.min(Math.max(index, 0), this.cum.length - 1)];
  }

  pointAt(s: number): PathSample {
    const t = Math.min(Math.max(s, 0), this.length);
    let i = 1;
    while (i < this.cum.length - 1 && this.cum[i] < t) i++;
    const a = this.pts[i - 1];
    const b = this.pts[i];
    const seg = this.cum[i] - this.cum[i - 1] || 1;
    const k = (t - this.cum[i - 1]) / seg;
    return {
      x: a.x + (b.x - a.x) * k,
      y: a.y + (b.y - a.y) * k,
      dirX: (b.x - a.x) / seg,
      dirY: (b.y - a.y) / seg,
    };
  }

  /** Arc length of the closest point on the path to p, optionally limited to [0, maxS]. */
  nearest(p: WorldPosition, maxS = this.length): { s: number; distance: number } {
    let best = { s: 0, distance: Infinity };
    for (let i = 1; i < this.pts.length; i++) {
      const a = this.pts[i - 1];
      const b = this.pts[i];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const len2 = dx * dx + dy * dy || 1;
      const k = Math.min(Math.max(((p.x - a.x) * dx + (p.y - a.y) * dy) / len2, 0), 1);
      const x = a.x + dx * k;
      const y = a.y + dy * k;
      const s = Math.min(this.cum[i - 1] + k * Math.sqrt(len2), maxS);
      const q = s === maxS ? this.pointAt(maxS) : { x, y };
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d < best.distance) best = { s, distance: d };
    }
    return best;
  }
}

/**
 * Concatenates the start point and each checkpoint's `pathFromPrevious` into one track and
 * records the arc length of every checkpoint node.
 */
export function buildAdventureTrack(start: WorldPosition, legs: { id: string; path: WorldPosition[] }[]) {
  const pts: WorldPosition[] = [start];
  const nodeIndex: { id: string; index: number }[] = [];
  for (const leg of legs) {
    for (const p of leg.path) {
      const last = pts[pts.length - 1];
      if (last.x !== p.x || last.y !== p.y) pts.push(p);
    }
    nodeIndex.push({ id: leg.id, index: pts.length - 1 });
  }
  const track = new PathTrack(pts);
  const nodeS = new Map(nodeIndex.map((n) => [n.id, track.lengthAt(n.index)]));
  return { track, nodeS };
}
