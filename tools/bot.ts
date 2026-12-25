import { HIVE_ORDER, META_ORDER, TOWERS, TOWER_ORDER, type Track } from '../src/core/config';
import { MAPS, MEADOW, type GameMap } from '../src/core/map';
import { bankRun, bestLevel, boostsFrom, buyMeta, mapOpen, metaCost, type Save } from '../src/core/save';
import { Sim } from '../src/core/sim';

/** `planner` buys the best value it can see. `casual` buys whatever it can afford, like a first-timer. */
export type Style = 'planner' | 'casual';
const TRACK_LIST: Track[] = ['power', 'speed', 'range'];

function rng(seed: number) {
  return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
}

/** Planting spots, best first: the ones that can reach the most path. */
function rankPads(map: GameMap) {
  const reach = map.pads.map((p) => map.routes.reduce((n, r) => n + r.path.legs.flat().filter((q) => (q.x - p.x) ** 2 + (q.y - p.y) ** 2 < 90 ** 2).length, 0));
  return map.pads.map((_, i) => i).sort((a, b) => reach[b]! - reach[a]!);
}

export function playRun(save: Save, style: Style, seed = 1, map: GameMap = MEADOW, maxLevel = 200) {
  const sim = new Sim(boostsFrom(save.meta), map);
  const order = rankPads(map);
  const rand = rng(seed);
  const unlocked = TOWER_ORDER.filter((t) => TOWERS[t].unlockLevel <= Math.max(1, bestLevel(save)));
  const freePads = () => map.pads.map((_, i) => i).filter((i) => sim.padOpen(i) && !sim.towerAt(i));

  const casual = () => {
    const acts: (() => boolean)[] = [];
    const pads = freePads();
    for (const type of unlocked) if (pads.length && sim.honey >= TOWERS[type].cost) acts.push(() => sim.build(pads[Math.floor(rand() * pads.length)]!, type));
    if (acts.length && rand() < 0.6) return acts[Math.floor(rand() * acts.length)]!();
    for (const t of sim.towers) for (const k of TRACK_LIST) if (sim.honey >= sim.trackCost(t, k) && t.levels[k] < sim.trackCap(t, k)) acts.push(() => sim.upgrade(t, k));
    for (const h of HIVE_ORDER) if (sim.honey >= sim.hiveCost(h)) acts.push(() => sim.upgradeHive(h));
    return acts.length > 0 && acts[Math.floor(rand() * acts.length)]!();
  };

  const planner = () => {
    const worth = (t: { type: keyof typeof TOWERS; levels: Record<Track, number> }) => {
      const s = sim.stats(t), d = TOWERS[t.type];
      const spread = d.chain ? 1 + (s.chain - 1) * 0.6 : t.type === 'puffball' ? 2.1 : 1;
      const base = s.damage * s.rate * spread * (s.range / 90) ** 0.8;
      return t.type === 'sap' ? base : base * (d.kind === 'sharp' ? 0.85 : 1);
    };
    const options: { value: number; cost: number; go: () => boolean }[] = [];
    const pads = freePads();
    const saps = sim.towers.filter((t) => t.type === 'sap').length;
    const pad = order.find((i) => pads.includes(i));
    if (pad !== undefined) for (const type of unlocked) {
      const levels = { power: 0, speed: 0, range: 0 };
      let value = worth({ type, levels });
      if (type === 'sap') value = saps === 0 && sim.towers.length >= 2 ? 40 : saps === 1 && sim.towers.length >= 6 ? 60 : 0;
      options.push({ value, cost: TOWERS[type].cost, go: () => sim.build(pad, type) });
    }
    if (pad === undefined && order.some((i) => !sim.padOpen(i))) {
      const next = order.find((i) => !sim.padOpen(i))!;
      options.push({ value: 20 * 1.2 ** sim.level, cost: sim.bramblesCost + 90, go: () => sim.clearBrambles(next) });
    }
    for (const t of sim.towers) for (const k of TRACK_LIST) {
      if (t.levels[k] >= sim.trackCap(t, k)) continue;
      const after = { type: t.type, levels: { ...t.levels, [k]: t.levels[k] + 1 } };
      options.push({ value: worth(after) - worth(t), cost: sim.trackCost(t, k), go: () => sim.upgrade(t, k) });
    }
    if (sim.level < 14) options.push({ value: 14, cost: sim.hiveCost('harvest'), go: () => sim.upgradeHive('harvest') });
    if (sim.hp < sim.maxHp * 0.5) {
      const worry = 25 * 1.2 ** sim.level;
      options.push({ value: worry, cost: sim.hiveCost('walls'), go: () => sim.upgradeHive('walls') });
      if (sim.hive.repair < 8) options.push({ value: worry, cost: sim.hiveCost('repair'), go: () => sim.upgradeHive('repair') });
    }
    options.push({ value: (sim.guardDamage(sim.hive.guards + 1) - sim.guardDamage()) * 0.9, cost: sim.hiveCost('guards'), go: () => sim.upgradeHive('guards') });
    options.sort((a, b) => b.value / b.cost - a.value / a.cost);
    for (const o of options) {
      if (o.value <= 0) return false;
      if (sim.honey >= o.cost) return o.go();
      if (o.cost < sim.honey * 1.5) return false; // nearly there, worth waiting for
    }
    return false;
  };

  const spend = style === 'planner' ? planner : casual;
  let tick = 0;
  while (sim.phase !== 'over' && sim.level <= maxLevel) {
    if (sim.phase === 'build') { while (spend()); sim.startLevel(); }
    sim.step();
    sim.events.length = 0;
    if (++tick % 90 === 0) spend();
  }
  return sim;
}

export function career(style: Style, runs: number, save: Save, seed = 1) {
  const log: { map: string; level: number; minutes: number; jelly: number }[] = [];
  for (let r = 0; r < runs; r++) {
    const map = [...MAPS].reverse().find((m) => mapOpen(save, m))!;
    const sim = playRun(save, style, seed * 1000 + r, map);
    const got = bankRun(save, sim.level, sim.jelly, map);
    log.push({ map: map.name, level: sim.level, minutes: sim.time / 60, jelly: got.jelly });
    for (;;) {
      const next = META_ORDER.map((t) => ({ t, c: metaCost(save, t) })).sort((a, b) => a.c - b.c)[0]!;
      if (!buyMeta(save, next.t)) break;
    }
  }
  return log;
}
