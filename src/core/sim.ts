import {
  CHAIN_EVERY, ENEMIES, HIVE, HIVE_TRACKS, HONEY, POWER_PER_LEVEL, RANGE_PER_LEVEL, SAP_POWER_CAP, SELL_SHARE,
  SLOW_PER_LEVEL, SPEED_PER_LEVEL, TOWERS, TRACKS, bramblesCost, clearBonus, damageScale, effort, jellyForLevel, waveFor,
  waveHoney, waveThreat, mapThreat,
  type DamageKind, type EnemyType, type HiveTrack, type TowerType, type Track,
} from './config';
import { MEADOW, mapById, type GameMap, type MapId } from './map';

export const STEP = 1 / 60;
export type Targeting = 'first' | 'strong' | 'near';
export const TARGETING: Targeting[] = ['first', 'strong', 'near'];

/** What permanent upgrades give a run. */
export interface Boosts { damage: number; hiveHp: number; startHoney: number; honey: number; jelly: number }
export const NO_BOOSTS: Boosts = { damage: 1, hiveHp: 1, startHoney: 0, honey: 1, jelly: 1 };

export interface Tower {
  id: number; pad: number; type: TowerType; x: number; y: number;
  levels: Record<Track, number>; targeting: Targeting; spent: number;
  cooldown: number; aim: number; firedAt: number;
}
export interface Enemy {
  id: number; type: EnemyType; hp: number; maxHp: number; honey: number; damage: number;
  dist: number; x: number; y: number; angle: number; slow: number; slowLeft: number; hitAt: number; lane: number;
  /** Which of the map's ground routes or flight paths it follows. */
  route: number; hidden: boolean;
}
export interface Shot {
  from: TowerType | 'guard'; x: number; y: number; sx: number; sy: number; tx: number; ty: number;
  target: number; speed: number; damage: number; kind: DamageKind; splash: number; slow: number; slowTime: number; air: boolean;
}
export type SimEvent =
  | { t: 'shoot'; from: TowerType | 'guard'; x: number; y: number }
  | { t: 'hit'; kind: DamageKind; x: number; y: number; splash: number }
  | { t: 'zap'; points: { x: number; y: number }[] }
  | { t: 'kill'; type: EnemyType; x: number; y: number; honey: number }
  | { t: 'leak'; damage: number; x: number; y: number }
  | { t: 'start'; level: number }
  | { t: 'clear'; level: number; honey: number; healed: number }
  | { t: 'over'; level: number };

export interface RunSnapshot {
  v: 1; /** Missing in saves from before there were maps. */ map?: MapId; level: number; honey: number; hp: number; kills: number; jelly: number; revived: boolean;
  towers: { pad: number; type: TowerType; levels: Record<Track, number>; targeting: Targeting; spent: number }[];
  cleared: number[]; hive: Record<HiveTrack, number>; boosts: Boosts;
}

export class Sim {
  phase: 'build' | 'wave' | 'over' = 'build';
  level = 1;
  time = 0;
  honey: number;
  hp: number;
  kills = 0;
  jelly = 0;
  revived = false;
  towers: Tower[] = [];
  enemies: Enemy[] = [];
  shots: Shot[] = [];
  hive: Record<HiveTrack, number> = { walls: 0, repair: 0, guards: 1, harvest: 0 };
  cleared = new Set<number>();
  events: SimEvent[] = [];
  private queue: { at: number; type: EnemyType; hp: number; honey: number; route: number }[] = [];
  private waveTime = 0;
  private waveSize = 0;
  private guardCooldown = 0;
  private ids = 1;

  constructor(readonly boosts: Boosts = NO_BOOSTS, readonly map: GameMap = MEADOW) {
    this.honey = HONEY.start + boosts.startHoney;
    this.hp = this.maxHp;
  }

  // ---- derived numbers -------------------------------------------------

  get maxHp() { return Math.round(HIVE.hp * HIVE.wallsPerLevel ** this.hive.walls * this.boosts.hiveHp); }
  get repairShare() { return HIVE.repairBase + HIVE.repairPerLevel * this.hive.repair; }
  get honeyBoost() { return (1 + HIVE.harvestPerLevel * this.hive.harvest) * this.boosts.honey; }
  guardDamage(level = this.hive.guards) {
    return level === 0 ? 0 : HIVE.guardDamage * HIVE.guardPerLevel ** (level - 1) * this.boosts.damage;
  }
  get enemiesLeft() { return this.enemies.length + this.queue.length; }
  get waveProgress() { return this.waveSize ? 1 - this.enemiesLeft / this.waveSize : 0; }

  stats(t: { type: TowerType; levels: Record<Track, number> }) {
    const d = TOWERS[t.type];
    return {
      damage: d.damage * POWER_PER_LEVEL ** t.levels.power * this.boosts.damage,
      rate: d.rate * (1 + SPEED_PER_LEVEL * t.levels.speed),
      range: d.range * (1 + RANGE_PER_LEVEL * t.levels.range),
      slow: d.slow ? d.slow + SLOW_PER_LEVEL * t.levels.power : 0,
      chain: d.chain ? d.chain + Math.floor(t.levels.power / CHAIN_EVERY) : 0,
    };
  }

  padOpen(pad: number) { return this.map.pads[pad]!.open || this.cleared.has(pad); }
  towerAt(pad: number) { return this.towers.find((t) => t.pad === pad); }
  trackCap(t: Tower, track: Track) { return track === 'power' && t.type === 'sap' ? SAP_POWER_CAP : TRACKS[track].cap; }
  trackCost(t: Tower, track: Track) {
    const d = TRACKS[track];
    return Math.round(TOWERS[t.type].cost * d.costShare * d.costGrowth ** t.levels[track]);
  }
  hiveCost(track: HiveTrack) { return Math.round(HIVE_TRACKS[track].cost * HIVE_TRACKS[track].costGrowth ** this.hive[track]); }
  get bramblesCost() { return bramblesCost(this.cleared.size); }
  sellValue(t: Tower) { return Math.floor(t.spent * SELL_SHARE); }

  // ---- player actions (each returns whether it happened) ---------------

  private pay(cost: number) {
    if (this.phase === 'over' || this.honey < cost) return false;
    this.honey -= cost;
    return true;
  }
  build(pad: number, type: TowerType) {
    if (!this.padOpen(pad) || this.towerAt(pad) || !this.pay(TOWERS[type].cost)) return false;
    const p = this.map.pads[pad]!;
    this.towers.push({
      id: this.ids++, pad, type, x: p.x, y: p.y, levels: { power: 0, speed: 0, range: 0 },
      targeting: 'first', spent: TOWERS[type].cost, cooldown: 0, aim: -Math.PI / 2, firedAt: -9,
    });
    return true;
  }
  upgrade(t: Tower, track: Track) {
    const cost = this.trackCost(t, track);
    if (t.levels[track] >= this.trackCap(t, track) || !this.pay(cost)) return false;
    t.levels[track]++;
    t.spent += cost;
    return true;
  }
  upgradeHive(track: HiveTrack) {
    if (this.hive[track] >= HIVE_TRACKS[track].cap || !this.pay(this.hiveCost(track))) return false;
    const before = this.maxHp;
    this.hive[track]++;
    this.hp += this.maxHp - before;
    return true;
  }
  clearBrambles(pad: number) {
    if (this.padOpen(pad) || !this.pay(this.bramblesCost)) return false;
    this.cleared.add(pad);
    return true;
  }
  sell(t: Tower) {
    if (this.phase === 'over') return false;
    this.honey += this.sellValue(t);
    this.towers = this.towers.filter((o) => o !== t);
    return true;
  }

  startLevel() {
    if (this.phase !== 'build') return false;
    const groups = waveFor(this.level);
    const weight = groups.reduce((s, g) => s + g.count * ENEMIES[g.type].toughness, 0);
    const hp = (waveThreat(this.level) * mapThreat(this.map, this.level)) / groups.reduce((s, g) => s + g.count * ENEMIES[g.type].toughness * effort(g.type, this.map), 0);
    const honey = waveHoney(this.level) / weight;
    this.queue = groups.flatMap((g) =>
      Array.from({ length: g.count }, (_, i) => ({
        at: g.delay + i * g.gap, type: g.type, hp: hp * ENEMIES[g.type].toughness, honey: honey * ENEMIES[g.type].toughness,
      })),
    ).sort((a, b) => a.at - b.at).map((q, i) => ({ ...q, route: this.routeFor(q.type, i) }));
    this.waveSize = this.queue.length;
    this.waveTime = 0;
    this.phase = 'wave';
    this.events.push({ t: 'start', level: this.level });
    return true;
  }

  /** Second chance: half health back and the field swept clean. One per run. */
  revive() {
    if (this.phase !== 'over' || this.revived) return false;
    this.revived = true;
    this.hp = Math.ceil(this.maxHp / 2);
    this.enemies = [];
    this.shots = [];
    this.phase = 'wave';
    return true;
  }

  // ---- simulation ------------------------------------------------------

  step() {
    this.time += STEP;
    if (this.phase !== 'wave') { this.moveShots(); return; }
    this.waveTime += STEP;
    while (this.queue.length && this.queue[0]!.at <= this.waveTime) this.spawn(this.queue.shift()!);
    this.moveEnemies();
    if ((this.phase as string) === 'over') return;
    for (const t of this.towers) this.fireTower(t);
    this.fireGuards();
    this.moveShots();
    this.enemies = this.enemies.filter((e) => e.hp > 0);
    if (!this.queue.length && !this.enemies.length) this.finishLevel();
  }

  /** Ground routes in use at a level, as positions in `map.routes`. */
  openRoutes(level = this.level) { return this.map.routes.map((_, i) => i).filter((i) => this.map.routes[i]!.from <= level); }
  /** Bugs take turns, so every way in gets a fair share. */
  private routeFor(type: EnemyType, i: number) {
    if (ENEMIES[type].flies) return i % this.map.air.length;
    const open = this.openRoutes();
    return open[i % open.length]!;
  }
  private pathOf(e: Enemy) { return ENEMIES[e.type].flies ? this.map.air[e.route]! : this.map.routes[e.route]!.path; }

  private spawn(q: { type: EnemyType; hp: number; honey: number; route: number }) {
    const id = this.ids++;
    const e: Enemy = {
      id, type: q.type, hp: q.hp, maxHp: q.hp, honey: q.honey, damage: ENEMIES[q.type].damage * damageScale(this.level),
      dist: 0, x: 0, y: 0, angle: 0, slow: 0, slowLeft: 0, hitAt: -9, lane: q.type === 'stag' ? 0 : ((id * 7) % 11) - 5,
      route: q.route, hidden: false,
    };
    this.place(e);
    this.enemies.push(e);
  }
  private place(e: Enemy) {
    const path = this.pathOf(e);
    path.at(e.dist, e);
    e.hidden = path.underground(e.dist);
    e.x += -Math.sin(e.angle) * e.lane;
    e.y += Math.cos(e.angle) * e.lane;
  }

  private moveEnemies() {
    for (const e of this.enemies) {
      const d = ENEMIES[e.type];
      if (e.slowLeft > 0) e.slowLeft -= STEP; else e.slow = 0;
      e.dist += d.speed * (1 - e.slow) * STEP;
      if (e.dist >= this.pathOf(e).length) {
        e.hp = 0;
        this.hp -= e.damage;
        this.events.push({ t: 'leak', damage: e.damage, x: e.x, y: e.y });
        if (this.hp <= 0) {
          this.hp = 0;
          this.phase = 'over';
          this.events.push({ t: 'over', level: this.level });
          return;
        }
      } else this.place(e);
    }
    this.enemies = this.enemies.filter((e) => e.hp > 0);
  }

  private left(e: Enemy) { return this.pathOf(e).length - e.dist; }

  private pick(x: number, y: number, range: number, air: boolean, how: Targeting, preferUnslowed = false) {
    let best: Enemy | undefined, bestScore = -Infinity;
    for (const e of this.enemies) {
      if (e.hp <= 0 || e.hidden || e.dist < 25 || (!air && ENEMIES[e.type].flies)) continue;
      const dd = (e.x - x) ** 2 + (e.y - y) ** 2;
      if (dd > (range + ENEMIES[e.type].radius) ** 2) continue;
      let score = how === 'first' ? -this.left(e) : how === 'strong' ? e.hp : -dd;
      if (preferUnslowed && (e.slowLeft > 0.4 || ENEMIES[e.type].slowProof)) score -= 1e9;
      if (score > bestScore) { bestScore = score; best = e; }
    }
    return best;
  }

  private fireTower(t: Tower) {
    t.cooldown -= STEP;
    if (t.cooldown > 0) return;
    const d = TOWERS[t.type], s = this.stats(t);
    const target = this.pick(t.x, t.y, s.range, d.hitsAir, t.targeting, t.type === 'sap');
    if (!target) { t.cooldown = 0; return; }
    t.cooldown = 1 / s.rate;
    t.aim = Math.atan2(target.y - (t.y - 16), target.x - t.x);
    t.firedAt = this.time;
    this.events.push({ t: 'shoot', from: t.type, x: t.x, y: t.y });
    if (d.chain) { this.zap(t, target, s.damage, s.chain); return; }
    this.shots.push({
      from: t.type, x: t.x, y: t.y - 18, sx: t.x, sy: t.y - 18, tx: target.x, ty: target.y, target: target.id,
      speed: d.projectileSpeed, damage: s.damage, kind: d.kind, splash: d.splash ?? 0, slow: s.slow, slowTime: d.slowTime ?? 0, air: d.hitsAir,
    });
  }

  private zap(t: Tower, first: Enemy, damage: number, links: number) {
    const points = [{ x: t.x, y: t.y - 26 }];
    const hit = new Set<number>();
    let at: Enemy | undefined = first, power = damage;
    while (at && links-- > 0) {
      points.push({ x: at.x, y: at.y });
      hit.add(at.id);
      this.hurt(at, power, 'spark');
      power *= 0.8;
      let next: Enemy | undefined, near = 62 ** 2;
      for (const e of this.enemies) {
        const dd = (e.x - at.x) ** 2 + (e.y - at.y) ** 2;
        if (e.hp > 0 && !e.hidden && e.dist > 25 && !hit.has(e.id) && dd < near) { near = dd; next = e; }
      }
      at = next;
    }
    this.events.push({ t: 'zap', points });
  }

  private fireGuards() {
    this.guardCooldown -= STEP;
    if (!this.hive.guards || this.guardCooldown > 0) return;
    const e = this.pick(this.map.hive.x, this.map.hive.y, HIVE.guardRange, true, 'first');
    if (!e) return;
    this.guardCooldown = 1 / HIVE.guardRate;
    this.events.push({ t: 'shoot', from: 'guard', x: this.map.hive.x, y: this.map.hive.y });
    this.shots.push({
      from: 'guard', x: this.map.hive.x, y: this.map.hive.y - 8, sx: this.map.hive.x, sy: this.map.hive.y - 8, tx: e.x, ty: e.y, target: e.id,
      speed: 250, damage: this.guardDamage(), kind: 'sharp', splash: 0, slow: 0, slowTime: 0, air: true,
    });
  }

  private moveShots() {
    this.shots = this.shots.filter((s) => {
      const target = this.enemies.find((e) => e.id === s.target && e.hp > 0 && !e.hidden);
      if (target) { s.tx = target.x; s.ty = target.y; }
      const dx = s.tx - s.x, dy = s.ty - s.y, d = Math.hypot(dx, dy), go = s.speed * STEP;
      if (d > go) { s.x += (dx / d) * go; s.y += (dy / d) * go; return true; }
      if (s.splash) {
        for (const e of this.enemies) {
          if (e.hp <= 0 || e.hidden || (!s.air && ENEMIES[e.type].flies)) continue;
          if (Math.hypot(e.x - s.tx, e.y - s.ty) > s.splash + ENEMIES[e.type].radius) continue;
          if (s.slow && !ENEMIES[e.type].slowProof) {
            e.slow = Math.max(e.slow, s.slow * (ENEMIES[e.type].resist?.sticky ?? 1));
            e.slowLeft = s.slowTime;
          }
          this.hurt(e, s.damage, s.kind);
        }
      } else if (target) this.hurt(target, s.damage, s.kind);
      this.events.push({ t: 'hit', kind: s.kind, x: s.tx, y: s.ty, splash: s.splash });
      return false;
    });
  }

  private hurt(e: Enemy, amount: number, kind: DamageKind) {
    if (e.hp <= 0) return;
    e.hp -= amount * (ENEMIES[e.type].resist?.[kind] ?? 1);
    e.hitAt = this.time;
    if (e.hp > 0) return;
    const honey = Math.max(1, Math.round(e.honey * this.honeyBoost));
    this.honey += honey;
    this.kills++;
    this.events.push({ t: 'kill', type: e.type, x: e.x, y: e.y, honey });
  }

  private finishLevel() {
    const honey = Math.round(clearBonus(this.level) * this.honeyBoost);
    const healed = Math.min(this.maxHp - this.hp, this.maxHp * this.repairShare);
    this.honey += honey;
    this.hp += healed;
    this.jelly += jellyForLevel(this.level) * this.boosts.jelly * this.map.jelly;
    this.phase = 'build';
    this.events.push({ t: 'clear', level: this.level, honey, healed });
    this.level++;
  }

  // ---- saving between levels -------------------------------------------

  snapshot(): RunSnapshot {
    return {
      v: 1, map: this.map.id, level: this.level, honey: this.honey, hp: this.hp, kills: this.kills, jelly: this.jelly, revived: this.revived,
      towers: this.towers.map(({ pad, type, levels, targeting, spent }) => ({ pad, type, levels: { ...levels }, targeting, spent })),
      cleared: [...this.cleared], hive: { ...this.hive }, boosts: { ...this.boosts },
    };
  }
  static restore(s: RunSnapshot): Sim {
    const sim = new Sim(s.boosts, mapById(s.map));
    Object.assign(sim, { level: s.level, honey: s.honey, kills: s.kills, jelly: s.jelly, revived: s.revived, hive: { ...s.hive }, cleared: new Set(s.cleared) });
    sim.hp = Math.min(s.hp, sim.maxHp);
    sim.towers = s.towers.map((t) => ({
      ...t, levels: { ...t.levels }, id: sim.ids++, x: sim.map.pads[t.pad]!.x, y: sim.map.pads[t.pad]!.y, cooldown: 0, aim: -Math.PI / 2, firedAt: -9,
    }));
    return sim;
  }
}
