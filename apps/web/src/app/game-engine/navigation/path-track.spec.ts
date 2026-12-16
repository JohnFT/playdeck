import { describe, expect, it } from 'vitest';
import { BUCKET_LIST_WORLD } from '@bla/adventure-config';
import { PathTrack, buildAdventureTrack } from './path-track';
import { Camera } from '../camera/camera';

describe('PathTrack', () => {
  const t = new PathTrack([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }]);
  it('measures arc length and samples points', () => {
    expect(t.length).toBe(150);
    expect(t.pointAt(125)).toMatchObject({ x: 100, y: 25, dirX: 0, dirY: 1 });
    expect(t.pointAt(-10)).toMatchObject({ x: 0, y: 0 });
  });
  it('finds the nearest point, limited to the unlocked range', () => {
    expect(t.nearest({ x: 60, y: 10 }).s).toBeCloseTo(60);
    expect(t.nearest({ x: 100, y: 40 }, 100).s).toBe(100);
  });
});

describe('adventure track', () => {
  it('visits every checkpoint node in order along one continuous path', () => {
    const { nodeS } = buildAdventureTrack(BUCKET_LIST_WORLD.start, BUCKET_LIST_WORLD.checkpoints.map((c) => ({ id: c.id, path: c.pathFromPrevious })));
    const s = BUCKET_LIST_WORLD.checkpoints.map((c) => nodeS.get(c.id)!);
    expect(s.every((v, i) => i === 0 || v > s[i - 1])).toBe(true);
  });
});

describe('Camera', () => {
  it('keeps the view inside the world and moves far layers less', () => {
    const c = new Camera({ minX: 0, maxX: 2000, minY: 0, maxY: 700 }, 500);
    c.resize(1600, 900);
    c.x = -500;
    c.y = 9999;
    c.clamp();
    expect(c.x).toBeGreaterThan(0);
    expect(c.y).toBeLessThan(700);
    const before = c.layerOffset(0.2, 1).x;
    c.x += 100;
    expect(Math.abs(c.layerOffset(0.2, 1).x - before)).toBeCloseTo(100 * 0.2 * c.zoom);
  });
});
