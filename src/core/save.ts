import { META, NEW_BEST_JELLY, type MetaTrack } from './config';
import { MAPS, MEADOW, UNLOCK_LEVEL, type GameMap, type MapId } from './map';
import type { Boosts, RunSnapshot } from './sim';

export interface Save {
  v: 1;
  jelly: number;
  /** Best level reached on each map. */
  bests: Partial<Record<MapId, number>>;
  /** The map played last, picked first next time. */
  map: MapId;
  runs: number;
  meta: Record<MetaTrack, number>;
  /** Things bought for good (skip-ads, skins). */
  owned: string[];
  skin: string;
  /** Store receipts already paid out, so nothing is ever granted twice. */
  receipts: string[];
  run: RunSnapshot | null;
  settings: { sound: boolean; haptics: boolean; auto: boolean; speed: number };
}

export const newSave = (): Save => ({
  v: 1, jelly: 0, bests: {}, map: 'meadow', runs: 0,
  meta: { stings: 0, comb: 0, pantry: 0, nectar: 0, favour: 0 },
  owned: [], skin: 'straw', receipts: [], run: null,
  settings: { sound: true, haptics: true, auto: false, speed: 1 },
});

/** Reads a stored save, filling in anything an older version didn't have. */
export function parseSave(text: string | null): Save {
  const fresh = newSave();
  if (!text) return fresh;
  try {
    const { best, ...s } = JSON.parse(text) as Partial<Save> & { best?: number };
    if (s.v !== 1) return fresh;
    return {
      ...fresh, ...s,
      // Before there were maps, `best` was always the Meadow's.
      bests: s.bests ?? (best ? { meadow: best } : {}),
      meta: { ...fresh.meta, ...s.meta },
      settings: { ...fresh.settings, ...s.settings },
      run: s.run?.v === 1 ? s.run : null,
    };
  } catch {
    return fresh;
  }
}

export const boostsFrom = (m: Save['meta']): Boosts => ({
  damage: 1 + META.stings.per * m.stings,
  hiveHp: 1 + META.comb.per * m.comb,
  startHoney: META.pantry.per * m.pantry,
  honey: 1 + META.nectar.per * m.nectar,
  jelly: 1 + META.favour.per * m.favour,
});

export const metaCost = (s: Save, t: MetaTrack) => Math.round(META[t].cost * META[t].costGrowth ** s.meta[t]);

export function buyMeta(s: Save, t: MetaTrack): boolean {
  const cost = metaCost(s, t);
  if (s.meta[t] >= META[t].cap || s.jelly < cost) return false;
  s.jelly -= cost;
  s.meta[t]++;
  return true;
}

export interface RunResult { level: number; jelly: number; newBest: boolean }

/** Best level on any map. */
export const bestLevel = (s: Save) => Math.max(0, ...Object.values(s.bests));

/** A map opens once the one before it has had its boss level cleared, even mid-run. */
export function mapOpen(s: Save, map: GameMap) {
  const before = MAPS[MAPS.indexOf(map) - 1];
  if (!before) return true;
  const midRun = s.run && (s.run.map ?? 'meadow') === before.id ? s.run.level : 0;
  return Math.max(s.bests[before.id] ?? 0, midRun) > UNLOCK_LEVEL;
}

/** Banks a finished run. `level` is the level the hive fell on. */
export function bankRun(s: Save, level: number, jelly: number, map: GameMap = MEADOW): RunResult {
  const best = s.bests[map.id] ?? 0, gained = Math.max(0, level - best);
  const total = Math.floor(jelly) + gained * NEW_BEST_JELLY;
  s.jelly += total;
  s.bests = { ...s.bests, [map.id]: Math.max(best, level) };
  s.runs++;
  s.run = null;
  return { level, jelly: total, newBest: gained > 0 };
}

/** Starts the player over but keeps anything they paid for. */
export const resetProgress = (s: Save): Save => ({
  ...newSave(), owned: s.owned, receipts: s.receipts, skin: s.skin, settings: s.settings,
});
