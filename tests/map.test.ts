import { describe, expect, it } from 'vitest';
import { TOWERS } from '../src/core/config';
import { FIELD, MAPS, type Point } from '../src/core/map';

const near = (p: Point, q: Point[], yScale = 1) => Math.min(...q.map((o) => Math.hypot(o.x - p.x, (o.y - p.y) * yScale)));

describe.each(MAPS)('$name', (map) => {
  const ground = map.routes.flatMap((r) => r.path.legs.flat());
  it('leads every route and flight to the hive', () => {
    for (const path of [...map.routes.map((r) => r.path), ...map.air]) expect(near(map.hive, [path.points.at(-1)!])).toBeLessThan(30);
  });
  it('starts every route off the field, so bugs never pop into view', () => {
    for (const path of [...map.routes.map((r) => r.path), ...map.air]) {
      const p = path.points[0]!;
      expect(p.x <= -40 || p.x >= FIELD.w + 40 || p.y <= -40 || p.y >= FIELD.h + 40).toBe(true);
    }
  });
  it.each(map.pads.map((p, i) => ({ i, ...p })))('has room for planting spot $i at $x, $y', (pad) => {
    expect(pad.x).toBeGreaterThanOrEqual(34); expect(pad.x).toBeLessThanOrEqual(FIELD.w - 34);
    expect(pad.y).toBeGreaterThanOrEqual(12); expect(pad.y).toBeLessThanOrEqual(FIELD.h - 28);
    // Mounds are wider than tall, so measure with the height stretched to match.
    expect(near(pad, ground, 1.2)).toBeGreaterThanOrEqual(45);
    expect(near(pad, ground)).toBeLessThan(TOWERS.sap.range);
    expect(near(pad, map.pads.filter((o) => o.x !== pad.x || o.y !== pad.y), 1.2)).toBeGreaterThanOrEqual(50);
    expect(near(pad, [map.hive])).toBeGreaterThanOrEqual(62);
    if (map.water) expect(near(pad, map.water.points)).toBeGreaterThanOrEqual(36);
  });
  it('gives a first-time player at least seven open spots', () => {
    expect(map.pads.filter((p) => p.open).length).toBeGreaterThanOrEqual(7);
  });
});
