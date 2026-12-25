/**
 * Every number that decides how hard the game is lives in this file.
 * After changing anything here, run `npm run balance` to see how far a bot gets.
 */

import { flyLength, walkLength, type GameMap } from './map';

export type TowerType = 'thorn' | 'sap' | 'puffball' | 'firefly';
export type Track = 'power' | 'speed' | 'range';
export type HiveTrack = 'walls' | 'repair' | 'guards' | 'harvest';
export type EnemyType = 'ant' | 'aphid' | 'beetle' | 'wasp' | 'snail' | 'stag';
export type DamageKind = 'sharp' | 'blast' | 'sticky' | 'spark';
export type MetaTrack = 'stings' | 'comb' | 'pantry' | 'nectar' | 'favour';

export interface TowerDef {
  name: string;
  blurb: string;
  cost: number;
  damage: number;
  /** Shots per second. */
  rate: number;
  range: number;
  kind: DamageKind;
  hitsAir: boolean;
  projectileSpeed: number;
  splash?: number;
  slow?: number;
  slowTime?: number;
  chain?: number;
  /** Becomes available for good once the player has reached this level. */
  unlockLevel: number;
}

export const TOWERS: Record<TowerType, TowerDef> = {
  thorn: { name: 'Thorn', blurb: 'Quick single hits', cost: 50, damage: 8, rate: 1.7, range: 88, kind: 'sharp', hitsAir: true, projectileSpeed: 430, unlockLevel: 1 },
  sap: { name: 'Sap', blurb: 'Slows bugs down', cost: 60, damage: 3, rate: 1, range: 84, kind: 'sticky', hitsAir: true, projectileSpeed: 300, splash: 28, slow: 0.35, slowTime: 1.7, unlockLevel: 1 },
  puffball: { name: 'Puffball', blurb: 'Blasts groups, not flyers', cost: 90, damage: 15, rate: 0.6, range: 108, kind: 'blast', hitsAir: false, projectileSpeed: 230, splash: 38, unlockLevel: 1 },
  firefly: { name: 'Firefly', blurb: 'Zaps several at once', cost: 140, damage: 15, rate: 0.95, range: 98, kind: 'spark', hitsAir: true, projectileSpeed: 0, chain: 3, unlockLevel: 8 },
};
export const TOWER_ORDER: TowerType[] = ['thorn', 'sap', 'puffball', 'firefly'];

/** Tower upgrades bought with honey during a run. */
export const TRACKS: Record<Track, { name: string; costShare: number; costGrowth: number; cap: number }> = {
  power: { name: 'Power', costShare: 0.6, costGrowth: 1.33, cap: Infinity },
  speed: { name: 'Speed', costShare: 0.7, costGrowth: 1.45, cap: 10 },
  range: { name: 'Reach', costShare: 0.5, costGrowth: 1.6, cap: 6 },
};
export const POWER_PER_LEVEL = 1.25;
export const SPEED_PER_LEVEL = 0.12;
export const RANGE_PER_LEVEL = 0.07;
/** Sap's power track is about stickiness, so it is capped. */
export const SAP_POWER_CAP = 10;
export const SLOW_PER_LEVEL = 0.035;
export const CHAIN_EVERY = 4;
export const SELL_SHARE = 0.7;

/** Hive upgrades bought with honey during a run. */
export const HIVE_TRACKS: Record<HiveTrack, { name: string; cost: number; costGrowth: number; cap: number }> = {
  walls: { name: 'Walls', cost: 40, costGrowth: 1.34, cap: Infinity },
  repair: { name: 'Repair', cost: 45, costGrowth: 1.5, cap: 8 },
  guards: { name: 'Guards', cost: 45, costGrowth: 1.36, cap: Infinity },
  harvest: { name: 'Harvest', cost: 60, costGrowth: 1.55, cap: 12 },
};
export const HIVE_ORDER: HiveTrack[] = ['walls', 'repair', 'guards', 'harvest'];
export const HIVE = {
  hp: 100,
  wallsPerLevel: 1.22,
  repairBase: 0.04,
  repairPerLevel: 0.05,
  guardDamage: 11,
  guardPerLevel: 1.28,
  guardRate: 1.3,
  guardRange: 118,
  harvestPerLevel: 0.08,
};

export interface EnemyDef {
  name: string;
  /** Share of the level's health this bug takes, relative to an ant. */
  toughness: number;
  speed: number;
  damage: number;
  radius: number;
  flies?: boolean;
  slowProof?: boolean;
  resist?: Partial<Record<DamageKind, number>>;
}

export const ENEMIES: Record<EnemyType, EnemyDef> = {
  ant: { name: 'ants', toughness: 1, speed: 44, damage: 6, radius: 9 },
  aphid: { name: 'aphids', toughness: 0.42, speed: 54, damage: 3, radius: 6.5 },
  beetle: { name: 'beetles', toughness: 2.6, speed: 31, damage: 12, radius: 12, resist: { sharp: 0.6 } },
  wasp: { name: 'wasps', toughness: 0.85, speed: 42, damage: 8, radius: 9.5, flies: true },
  snail: { name: 'snails', toughness: 4.8, speed: 21, damage: 18, radius: 13, slowProof: true },
  stag: { name: 'stag beetle', toughness: 15, speed: 19, damage: 60, radius: 22, resist: { sharp: 0.8, sticky: 0.5 } },
};

/**
 * How hard a bug is to stop for its health. Quick bugs and shortcut-taking flyers
 * spend less time under fire, so the same health counts for more.
 */
/** A map's extra strength. It builds up over the first ten levels, so a new map never starts brutally. */
export const mapThreat = (map: GameMap, level: number) => map.threat ** Math.min(1, 0.3 + 0.07 * level);

export function effort(type: EnemyType, map: GameMap) {
  const d = ENEMIES[type];
  return (d.speed / ENEMIES.ant.speed) * (d.flies ? walkLength(map) / flyLength(map) : 1);
}

export interface WaveGroup { type: EnemyType; count: number; gap: number; delay: number }

/** Ten-level rhythm. It repeats forever with more bugs in it each time. */
const RHYTHM: WaveGroup[][] = [
  [{ type: 'ant', count: 8, gap: 1.1, delay: 0 }],
  [{ type: 'ant', count: 11, gap: 0.9, delay: 0 }],
  [{ type: 'ant', count: 6, gap: 1, delay: 0 }, { type: 'aphid', count: 12, gap: 0.35, delay: 5 }],
  [{ type: 'ant', count: 8, gap: 0.9, delay: 0 }, { type: 'wasp', count: 5, gap: 1.1, delay: 4 }],
  [{ type: 'beetle', count: 5, gap: 2, delay: 0 }, { type: 'ant', count: 8, gap: 0.8, delay: 3 }],
  [{ type: 'aphid', count: 22, gap: 0.3, delay: 0 }, { type: 'wasp', count: 5, gap: 0.9, delay: 6 }],
  [{ type: 'snail', count: 3, gap: 3.2, delay: 0 }, { type: 'ant', count: 10, gap: 0.8, delay: 2 }],
  [{ type: 'wasp', count: 10, gap: 0.8, delay: 0 }, { type: 'beetle', count: 5, gap: 1.8, delay: 3 }],
  [{ type: 'ant', count: 8, gap: 0.7, delay: 0 }, { type: 'aphid', count: 14, gap: 0.3, delay: 4 }, { type: 'snail', count: 2, gap: 3, delay: 6 }, { type: 'wasp', count: 5, gap: 0.8, delay: 9 }],
  [{ type: 'ant', count: 8, gap: 0.8, delay: 0 }, { type: 'stag', count: 1, gap: 1, delay: 4 }, { type: 'beetle', count: 4, gap: 1.6, delay: 9 }],
];

export function waveFor(level: number): WaveGroup[] {
  const cycle = Math.floor((level - 1) / 10);
  const more = 1 + Math.min(cycle, 6) * 0.3;
  return RHYTHM[(level - 1) % 10]!.map((g) =>
    g.type === 'stag'
      ? { ...g, count: 1 + Math.floor(cycle / 2), gap: 6 }
      : { ...g, count: Math.round(g.count * more), gap: g.gap / (1 + Math.min(cycle, 6) * 0.18) },
  );
}

/**
 * Total effort (health weighted by how hard it is to hit) sent at a level. It rises every single level and, because it
 * compounds faster than honey does, it always overtakes the player in the end.
 */
export const THREAT = { base: 125, growth: 1.29, ramp: 0.05 };
export const waveThreat = (level: number) =>
  THREAT.base * THREAT.growth ** (level - 1) * (1 + THREAT.ramp * (level - 1));

/** Honey dropped by a whole level, shared out by toughness. */
export const HONEY = { start: 150, base: 60, growth: 1.1, clearBase: 14, clearPerLevel: 4 };
export const waveHoney = (level: number) => HONEY.base * HONEY.growth ** (level - 1);
export const clearBonus = (level: number) => HONEY.clearBase + HONEY.clearPerLevel * level;
export const damageScale = (level: number) => 1.075 ** (level - 1);

/** Clearing brambles opens another planting spot. */
export const bramblesCost = (alreadyCleared: number) => Math.round(70 * 1.6 ** alreadyCleared);

/** Permanent upgrades bought with royal jelly between runs. */
export const META: Record<MetaTrack, { name: string; blurb: string; cost: number; costGrowth: number; cap: number; per: number }> = {
  stings: { name: 'Sharper stings', blurb: 'damage from every defender', cost: 12, costGrowth: 1.3, cap: Infinity, per: 0.14 },
  comb: { name: 'Thicker comb', blurb: 'hive health', cost: 10, costGrowth: 1.3, cap: Infinity, per: 0.12 },
  pantry: { name: 'Fuller pantry', blurb: 'honey to start with', cost: 10, costGrowth: 1.4, cap: 20, per: 25 },
  nectar: { name: 'Sweeter nectar', blurb: 'honey from bugs', cost: 14, costGrowth: 1.42, cap: 20, per: 0.05 },
  favour: { name: "Queen's favour", blurb: 'royal jelly earned', cost: 20, costGrowth: 1.55, cap: 10, per: 0.08 },
};
export const META_ORDER: MetaTrack[] = ['stings', 'comb', 'pantry', 'nectar', 'favour'];

export const jellyForLevel = (level: number) => 1.5 + level * 0.32;
export const NEW_BEST_JELLY = 3;
export const reviveCost = (level: number) => 8 + level * 2;
