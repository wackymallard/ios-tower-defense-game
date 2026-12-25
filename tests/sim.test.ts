import { describe, expect, it } from 'vitest';
import { TOWERS, TRACKS, damageScale, waveFor, waveHoney, waveThreat } from '../src/core/config';
import { MAPS } from '../src/core/map';
import { newSave } from '../src/core/save';
import { Sim } from '../src/core/sim';
import { playRun } from '../tools/bot';

const finishLevel = (sim: Sim) => {
  sim.startLevel();
  for (let i = 0; i < 60 * 240 && sim.phase === 'wave'; i++) sim.step();
};

describe('difficulty', () => {
  it('rises every single level', () => {
    for (let n = 1; n < 150; n++) {
      expect(waveThreat(n + 1)).toBeGreaterThan(waveThreat(n));
      expect(damageScale(n + 1)).toBeGreaterThan(damageScale(n));
      expect(waveFor(n).length).toBeGreaterThan(0);
    }
  });
  it('compounds faster than the honey that pays for upgrades', () => {
    for (let n = 1; n < 100; n++) expect(waveThreat(n + 1) / waveThreat(n)).toBeGreaterThan(waveHoney(n + 1) / waveHoney(n));
  });
  it('lets a first-time player get going but always ends the run', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const { level } = playRun(newSave(), 'casual', seed);
      expect(level).toBeGreaterThanOrEqual(6);
      expect(level).toBeLessThanOrEqual(20);
    }
  });
  it('goes further with permanent upgrades, and still ends', () => {
    const strong = newSave();
    for (const k of Object.keys(strong.meta) as (keyof typeof strong.meta)[]) strong.meta[k] = 10;
    const { level } = playRun(strong, 'casual', 1);
    expect(level).toBeGreaterThan(playRun(newSave(), 'casual', 1).level);
    expect(level).toBeLessThan(100);
  });
});

describe('spending', () => {
  it('never goes below zero honey', () => {
    const sim = new Sim();
    sim.honey = TOWERS.thorn.cost - 1;
    expect(sim.build(0, 'thorn')).toBe(false);
    expect(sim.honey).toBe(TOWERS.thorn.cost - 1);
  });
  it('blocks brambles and spots already in use', () => {
    const sim = new Sim();
    sim.honey = 1000;
    expect(sim.build(2, 'thorn')).toBe(false);
    expect(sim.clearBrambles(2)).toBe(true);
    expect(sim.build(2, 'thorn')).toBe(true);
    expect(sim.build(2, 'sap')).toBe(false);
  });
  it('stops at an upgrade cap', () => {
    const sim = new Sim();
    sim.honey = 1e9;
    sim.build(0, 'thorn');
    const t = sim.towers[0]!;
    for (let i = 0; i < 40; i++) sim.upgrade(t, 'range');
    expect(t.levels.range).toBe(TRACKS.range.cap);
  });
  it('refunds part of everything spent on a defender', () => {
    const sim = new Sim();
    sim.honey = 1000;
    sim.build(0, 'thorn');
    sim.upgrade(sim.towers[0]!, 'power');
    const spent = 1000 - sim.honey, before = sim.honey;
    sim.sell(sim.towers[0]!);
    expect(sim.honey - before).toBe(Math.floor(spent * 0.7));
  });
});

describe('a run', () => {
  it('ends when the hive runs out of health, with one second chance', () => {
    const sim = new Sim();
    sim.level = 40;
    finishLevel(sim);
    expect(sim.phase).toBe('over');
    expect(sim.revive()).toBe(true);
    expect(sim.hp).toBe(sim.maxHp / 2);
    for (let i = 0; i < 5 && (sim.phase as string) !== 'over'; i++) {
      while ((sim.phase as string) === 'wave') sim.step();
      finishLevel(sim);
    }
    expect(sim.phase).toBe('over');
    expect(sim.revive()).toBe(false);
  });
  it('plays on identically after being saved and reopened', () => {
    const a = new Sim();
    a.build(0, 'thorn'); a.build(4, 'thorn');
    finishLevel(a);
    const b = Sim.restore(JSON.parse(JSON.stringify(a.snapshot())));
    finishLevel(a); finishLevel(b);
    expect(b.snapshot()).toEqual(a.snapshot());
  });
});

describe('maps', () => {
  it('get harder in order, and every run still ends', () => {
    const save = newSave();
    save.meta = { ...save.meta, stings: 4, comb: 4, nectar: 3 };
    const reached = MAPS.map((map) => [1, 2, 3].map((seed) => playRun(save, 'casual', seed, map)).reduce((n, r) => { expect(r.phase).toBe('over'); return n + r.level / 3; }, 0));
    for (let i = 1; i < reached.length; i++) expect(reached[i]!).toBeLessThanOrEqual(reached[i - 1]!);
    expect(reached.at(-1)!).toBeGreaterThan(4);
    expect(reached[0]! - reached.at(-1)!).toBeGreaterThan(4);
  });
  it('sends bugs down every open route and no closed ones', () => {
    for (const map of MAPS) for (const level of [1, 6]) {
      const sim = new Sim(undefined, map), used = new Set<number>();
      sim.level = level; sim.hp = 1e9;
      sim.startLevel();
      for (let i = 0; i < 60 * 40; i++) { sim.step(); for (const e of sim.enemies) if (e.type !== 'wasp') used.add(e.route); }
      expect([...used].sort()).toEqual(sim.openRoutes(level));
    }
  });
  it('protects bugs while they are underground', () => {
    const rockery = MAPS.find((m) => m.id === 'rockery')!, sim = new Sim(undefined, rockery);
    sim.honey = 1e9; sim.hp = 1e9;
    rockery.pads.forEach((_, i) => { sim.clearBrambles(i); sim.build(i, 'thorn'); });
    sim.level = 17; sim.startLevel();
    let below = 0;
    for (let i = 0; i < 60 * 60 && sim.phase === 'wave'; i++) {
      const was = new Map(sim.enemies.filter((e) => e.hidden).map((e) => [e.id, e.hp]));
      sim.step();
      for (const e of sim.enemies) if (e.hidden && was.has(e.id)) { below++; expect(e.hp).toBe(was.get(e.id)); }
    }
    expect(below).toBeGreaterThan(0);
  });
  it('reopens a saved run on the same map', () => {
    const sim = new Sim(undefined, MAPS[4]);
    sim.build(0, 'thorn');
    const back = Sim.restore(JSON.parse(JSON.stringify(sim.snapshot())));
    expect(back.map.id).toBe('moonlit');
    expect(back.towers[0]!.x).toBe(MAPS[4]!.pads[0]!.x);
  });
});
