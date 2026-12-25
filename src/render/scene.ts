import { ENEMIES, HIVE, type DamageKind } from '../core/config';
import { FIELD, MEADOW, type GameMap } from '../core/map';
import type { Sim, SimEvent } from '../core/sim';
import { paintGround } from './ground';
import { drawBee, drawEnemy, drawHive, drawMound, drawTower, ellipse, type Ctx } from './sprites';

const TAU = Math.PI * 2;
const calm = matchMedia('(prefers-reduced-motion: reduce)');
export type Pick = { kind: 'hive' } | { kind: 'pad'; pad: number };

interface Bit { x: number; y: number; vx: number; vy: number; life: number; max: number; size: number; color: string; fall: number }
interface Ring { x: number; y: number; r: number; life: number; max: number; color: string }
interface Label { x: number; y: number; text: string; color: string; life: number }
interface Bolt { points: { x: number; y: number }[]; life: number }

const HIT_COLORS: Record<DamageKind, string> = { sharp: '#ff9db3', blast: '#ffd9a0', sticky: '#f2a51a', spark: '#fff6a8' };
const seeded = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

export class Scene {
  private c: Ctx;
  private ground = document.createElement('canvas');
  private groundKey = '';
  private w = 1; private h = 1; private dpr = 1;
  private scale = 1; private ox = 0;
  private bits: Bit[] = []; private rings: Ring[] = []; private labels: Label[] = []; private bolts: Bolt[] = [];
  private shake = 0; private t = 0;

  constructor(readonly canvas: HTMLCanvasElement) {
    this.c = canvas.getContext('2d')!;
  }

  resize() {
    const r = this.canvas.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    this.w = r.width; this.h = r.height;
    this.canvas.width = Math.round(this.w * this.dpr); this.canvas.height = Math.round(this.h * this.dpr);
    this.scale = Math.min(this.w / FIELD.w, this.h / FIELD.h);
    this.ox = (this.w - FIELD.w * this.scale) / 2;
    this.groundKey = '';
  }

  private map: GameMap = MEADOW;
  /** Empties the field and shows a map. */
  open(map: GameMap) {
    this.map = map; this.groundKey = '';
    this.bits = []; this.rings = []; this.labels = []; this.bolts = []; this.shake = 0; }

  /** What did the player tap? Targets are generous so thumbs don't miss. */
  pick(clientX: number, clientY: number): Pick | null {
    const r = this.canvas.getBoundingClientRect();
    const x = (clientX - r.left - this.ox) / this.scale, y = (clientY - r.top) / this.scale;
    let best = -1, near = Math.max(30, 24 / this.scale);
    this.map.pads.forEach((p, i) => { const d = Math.hypot(p.x - x, p.y - 8 - y); if (d < near) { near = d; best = i; } });
    if (Math.hypot(this.map.hive.x - x, this.map.hive.y - y) < Math.min(near, 40)) return { kind: 'hive' };
    return best >= 0 ? { kind: 'pad', pad: best } : null;
  }

  // ---- reacting to the game --------------------------------------------

  react(e: SimEvent) {
    if (e.t === 'hit') {
      if (e.splash) this.rings.push({ x: e.x, y: e.y, r: e.splash, life: 0.3, max: 0.3, color: HIT_COLORS[e.kind] });
      this.burst(e.x, e.y, e.kind === 'blast' ? 9 : 3, HIT_COLORS[e.kind], e.kind === 'blast' ? 70 : 45, 2.4);
    } else if (e.t === 'zap') {
      this.bolts.push({ points: e.points, life: 0.16 });
      for (const p of e.points.slice(1)) this.burst(p.x, p.y, 3, '#fff6a8', 60, 1.8);
    } else if (e.t === 'kill') {
      const big = e.type === 'stag';
      this.burst(e.x, e.y, big ? 40 : 6, '#ffb52e', big ? 150 : 70, big ? 4.5 : 3, 160);
      this.labels.push({ x: e.x, y: e.y - 8, text: `+${e.honey}`, color: '#fff3d6', life: 0.8 });
    } else if (e.t === 'leak') {
      this.shake = Math.min(9, 3 + e.damage * 0.08);
      this.burst(this.map.hive.x, this.map.hive.y - 10, 12, '#f0ae35', 110, 3.4, 200);
      this.labels.push({ x: this.map.hive.x, y: this.map.hive.y - 44, text: `-${Math.round(e.damage)}`, color: '#ff8a70', life: 1 });
    } else if (e.t === 'clear') {
      this.labels.push({ x: this.map.hive.x, y: this.map.hive.y - 50, text: `+${e.honey} honey`, color: '#ffe07a', life: 1.4 });
    }
  }
  celebrate(x: number, y: number) {
    this.rings.push({ x, y: y - 8, r: 34, life: 0.35, max: 0.35, color: '#fff3d6' });
    this.burst(x, y - 14, 10, '#ffe07a', 90, 2.6, 120);
  }
  private burst(x: number, y: number, n: number, color: string, speed: number, size: number, fall = 40) {
    if (this.bits.length > 350) return;
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU, v = speed * (0.4 + Math.random() * 0.8), life = 0.3 + Math.random() * 0.35;
      this.bits.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - fall * 0.25, life, max: life, size: size * (0.6 + Math.random() * 0.7), color, fall });
    }
  }

  // ---- the scenery (drawn once, then reused) ---------------------------

  private paint(sim: Sim) {
    const dug = sim.openRoutes().length;
    const key = `${this.canvas.width}x${this.canvas.height}|${[...sim.cleared].join()}|${dug}`;
    if (key === this.groundKey) return;
    this.groundKey = key;
    this.ground.width = this.canvas.width; this.ground.height = this.canvas.height;
    const c = this.ground.getContext('2d')!, k = this.dpr * this.scale;
    c.setTransform(k, 0, 0, k, this.ox * this.dpr, 0);
    const x0 = -this.ox / this.scale - 20;
    paintGround(c, sim.map, { x0, x1: FIELD.w - x0, y1: this.h / this.scale + 20, padOpen: (i) => sim.padOpen(i), level: sim.level });
  }

  // ---- one frame -------------------------------------------------------

  draw(sim: Sim, picked: Pick | null, skin: string, dt: number, preview: number | null) {
    this.t += dt;
    const c = this.c, t = this.t;
    this.paint(sim);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.drawImage(this.ground, 0, 0);
    this.shake = Math.max(0, this.shake - dt * 24);
    const j = calm.matches ? 0 : this.shake, k = this.dpr * this.scale;
    c.setTransform(k, 0, 0, k, (this.ox + Math.sin(t * 71) * j) * this.dpr, Math.cos(t * 63) * j * this.dpr);

    const wantsPlant = sim.phase === 'build' && !picked && sim.towers.length === 0;
    sim.map.pads.forEach((p, i) => {
      const on = picked?.kind === 'pad' && picked.pad === i;
      if (!sim.padOpen(i) || sim.towerAt(i)) { if (on && !sim.towerAt(i)) this.halo(p.x, p.y, 25, 17, '#fff3d6', t); return; }
      if (on) { c.save(); c.translate(p.x, p.y); drawMound(c, true); c.restore(); }
      if (on || wantsPlant) this.halo(p.x, p.y, 25, 17, on ? '#fff3d6' : '#ffe07a', t);
      c.strokeStyle = on || wantsPlant ? '#fff3d6' : 'rgba(255,243,214,.6)'; c.lineWidth = 3; c.lineCap = 'round';
      c.beginPath(); c.moveTo(p.x - 5, p.y - 1); c.lineTo(p.x + 5, p.y - 1); c.moveTo(p.x, p.y - 6); c.lineTo(p.x, p.y + 4); c.stroke();
    });

    if (picked?.kind === 'hive') this.reach(this.map.hive.x, this.map.hive.y, HIVE.guardRange);
    if (picked?.kind === 'pad') {
      const tower = sim.towerAt(picked.pad), p = sim.map.pads[picked.pad]!;
      const r = tower ? sim.stats(tower).range : preview;
      if (r) this.reach(p.x, p.y, r);
    }

    if (sim.phase === 'build') this.entrances(sim, t);
    // Walking bugs, then everything that stands up, then flyers.
    for (const e of sim.enemies) if (!ENEMIES[e.type].flies) this.bug(e, sim.time, t);
    c.save(); c.translate(this.map.hive.x, this.map.hive.y - 6);
    drawHive(c, 27, skin, 1 - sim.hp / sim.maxHp, sim.hive.walls); c.restore();
    for (const tw of [...sim.towers].sort((a, b) => a.y - b.y)) {
      const total = tw.levels.power + tw.levels.speed + tw.levels.range;
      c.save(); c.translate(tw.x, tw.y - 1);
      if (picked?.kind === 'pad' && picked.pad === tw.pad) this.halo(0, 1, 25, 17, '#fff3d6', t, true);
      drawTower(c, tw.type, tw.aim, sim.time - tw.firedAt, t + tw.id, total >= 18 ? 3 : total >= 9 ? 2 : total >= 3 ? 1 : 0);
      c.restore();
      if (total) this.tag(tw.x + 15, tw.y + 9, String(total + 1));
    }
    const bees = 3 + Math.min(5, sim.hive.guards);
    for (let i = 0; i < bees; i++) {
      const a = t * (0.9 + i * 0.13) + i * 2.1, x = this.map.hive.x + Math.cos(a) * (34 + i * 3), y = this.map.hive.y - 18 + Math.sin(a * 1.3) * 20;
      c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2); drawBee(c, t + i, 0.72); c.restore();
    }
    for (const e of sim.enemies) if (ENEMIES[e.type].flies) this.bug(e, sim.time, t);
    for (const s of sim.shots) this.shot(s);
    this.effects(dt);
  }

  private halo(x: number, y: number, rx: number, ry: number, color: string, t: number, local = false) {
    const c = this.c, p = calm.matches ? 0 : Math.sin(t * 4) * 1.6;
    c.strokeStyle = color; c.lineWidth = 2.5;
    c.beginPath(); c.ellipse(x, local ? y : y, rx + p, ry + p, 0, 0, TAU); c.stroke();
  }
  private reach(x: number, y: number, r: number) {
    const c = this.c;
    c.fillStyle = 'rgba(255,243,214,.16)'; c.strokeStyle = 'rgba(255,243,214,.75)'; c.lineWidth = 1.6;
    c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); c.stroke();
  }
  private tag(x: number, y: number, text: string) {
    const c = this.c;
    ellipse(c, x, y, 8, 8, '#3a2315'); c.fillStyle = '#ffe07a'; c.font = '800 10px Grandstander, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(text, x, y + 1);
  }

  /** Between levels, arrows show which ways in the next wave will use. */
  private entrances(sim: Sim, t: number) {
    const c = this.c, open = sim.openRoutes(), at = { x: 0, y: 0, angle: 0 }, seen: string[] = [];
    if (sim.map.routes.length < 2) return;
    for (const i of open) {
      const { path } = sim.map.routes[i]!;
      // A burrow's arrow sits at its mouth. Everything else gets one where the path comes on screen.
      const start = sim.map.routes[i]!.from > 1 && path.tunnels.length ? path.tunnels[0]![0] - 46 : path.points.findIndex((p) => p.x > 4 && p.x < FIELD.w - 4 && p.y > 4 && p.y < Math.min(FIELD.h, this.h / this.scale) - 4) * 2 + 4;
      path.at(start, at);
      const key = `${Math.round(at.x / 20)},${Math.round(at.y / 20)}`;
      if (seen.includes(key)) continue;
      seen.push(key);
      const slide = calm.matches ? 0 : (t * 14) % 12;
      for (let k = 0; k < 3; k++) {
        path.at(start + k * 12 + slide, at);
        c.save(); c.translate(at.x, at.y); c.rotate(at.angle);
        c.globalAlpha = calm.matches ? 1 : Math.sin(((k * 12 + slide) / 36) * Math.PI);
        c.strokeStyle = '#d8402c'; c.lineWidth = 5; c.lineCap = 'round'; c.lineJoin = 'round';
        c.beginPath(); c.moveTo(-4, -8); c.lineTo(4, 0); c.lineTo(-4, 8); c.stroke();
        c.restore();
      }
    }
    c.globalAlpha = 1;
  }

  private bug(e: Sim['enemies'][number], now: number, t: number) {
    if (e.hidden) return;
    // Bugs fade in at the edge, and shrink as they climb in and out of a burrow.
    const mouth = ENEMIES[e.type].flies ? 99 : Math.min(99, ...this.map.routes[e.route]!.path.tunnels.flat().map((m) => Math.abs(m - e.dist)));
    const grow = Math.min(1, 0.3 + mouth / 22);
    this.c.globalAlpha = Math.min(1, e.dist / 25);
    const c = this.c, d = ENEMIES[e.type], lift = d.flies ? 9 + Math.sin(t * 5 + e.id) * 2 : 0;
    ellipse(c, e.x + 3, e.y + (d.flies ? 13 : 3), d.radius * 1.05, d.radius * 0.6, 'rgba(60,40,15,.28)');
    if (e.slowLeft > 0) ellipse(c, e.x, e.y + 1, d.radius * 1.35, d.radius * 0.95, 'rgba(242,153,15,.55)');
    c.save(); c.translate(e.x, e.y - lift); c.rotate(e.angle); c.scale(grow, grow);
    drawEnemy(c, e.type, t * (1 - e.slow) + e.id, now - e.hitAt < 0.07);
    c.restore();
    if (e.hp < e.maxHp) {
      const w = d.radius * 2, y = e.y - lift - d.radius - 8;
      c.fillStyle = '#3a2315'; c.beginPath(); c.roundRect(e.x - w / 2 - 1, y - 1, w + 2, 5, 2.5); c.fill();
      c.fillStyle = e.hp / e.maxHp > 0.4 ? '#8fd14f' : '#ff7a4d'; c.beginPath(); c.roundRect(e.x - w / 2, y, Math.max(1.5, w * (e.hp / e.maxHp)), 3, 1.5); c.fill();
    }
    c.globalAlpha = 1;
  }

  private shot(s: Sim['shots'][number]) {
    const c = this.c, a = Math.atan2(s.ty - s.y, s.tx - s.x);
    c.save();
    if (s.from === 'puffball' || s.from === 'sap') {
      const full = Math.hypot(s.tx - s.sx, s.ty - s.sy) || 1, done = Math.hypot(s.x - s.sx, s.y - s.sy) / full;
      const arc = Math.sin(Math.min(1, done) * Math.PI) * (s.from === 'puffball' ? 34 : 14);
      ellipse(c, s.x + 2, s.y + 3, 5, 3, 'rgba(60,40,15,.25)');
      c.translate(s.x, s.y - arc);
      if (s.from === 'puffball') { ellipse(c, 0, 0, 6.5, 6.5, '#f4e4c3'); ellipse(c, -2, -2, 2.6, 2.2, '#fff'); ellipse(c, 2, 2.4, 1.6, 1.4, '#d9561f'); }
      else { ellipse(c, 0, 0, 5, 5, '#f2990f'); ellipse(c, -1.5, -1.6, 1.8, 1.4, '#ffe39a'); }
    } else {
      c.translate(s.x, s.y); c.rotate(a);
      if (s.from === 'guard') drawBee(c, this.t, 0.9);
      else { c.fillStyle = '#fff3d6'; c.beginPath(); c.moveTo(7, 0); c.lineTo(-6, -2.6); c.lineTo(-6, 2.6); c.fill(); c.fillStyle = '#e2476f'; c.fillRect(-9, -1.4, 4, 2.8); }
    }
    c.restore();
  }

  private effects(dt: number) {
    const c = this.c;
    this.rings = this.rings.filter((r) => (r.life -= dt) > 0);
    for (const r of this.rings) {
      const p = 1 - r.life / r.max;
      c.globalAlpha = 1 - p; c.strokeStyle = r.color; c.lineWidth = 5 * (1 - p) + 1;
      c.beginPath(); c.arc(r.x, r.y, r.r * (0.35 + p * 0.65), 0, TAU); c.stroke();
    }
    this.bolts = this.bolts.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bolts) {
      c.globalAlpha = b.life / 0.16; c.lineCap = 'round'; c.lineJoin = 'round';
      c.beginPath(); c.moveTo(b.points[0]!.x, b.points[0]!.y);
      for (let i = 1; i < b.points.length; i++) {
        const p = b.points[i - 1]!, q = b.points[i]!;
        for (const m of [0.33, 0.66]) c.lineTo(p.x + (q.x - p.x) * m + (Math.random() - 0.5) * 12, p.y + (q.y - p.y) * m + (Math.random() - 0.5) * 12);
        c.lineTo(q.x, q.y);
      }
      c.strokeStyle = '#ffcf3a'; c.lineWidth = 5; c.stroke(); c.strokeStyle = '#fffbe0'; c.lineWidth = 2; c.stroke();
    }
    this.bits = this.bits.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bits) {
      b.x += b.vx * dt; b.y += b.vy * dt; b.vy += b.fall * dt;
      c.globalAlpha = Math.min(1, (b.life / b.max) * 1.6); c.fillStyle = b.color;
      c.beginPath(); c.arc(b.x, b.y, b.size * (0.5 + (b.life / b.max) * 0.5), 0, TAU); c.fill();
    }
    this.labels = this.labels.filter((l) => (l.life -= dt) > 0);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    for (const l of this.labels) {
      l.y -= 26 * dt; c.globalAlpha = Math.min(1, l.life * 3);
      c.font = '800 13px Grandstander, sans-serif'; c.strokeStyle = '#3a2315'; c.lineWidth = 3.5;
      c.strokeText(l.text, l.x, l.y); c.fillStyle = l.color; c.fillText(l.text, l.x, l.y);
    }
    c.globalAlpha = 1;
  }

  // ---- title picture ---------------------------------------------------

  /** `floor` is where the menu buttons begin, so the picture always sits above them. */
  drawTitle(skin: string, dt: number, floor: number) {
    this.t += dt;
    const c = this.c, w = this.w, h = this.h, t = calm.matches ? 0 : this.t, road = floor - 38, base = road - h * 0.105, s = Math.min(w * 0.22, base * 0.21);
    c.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    const sky = c.createLinearGradient(0, 0, 0, base);
    sky.addColorStop(0, '#ffb84d'); sky.addColorStop(1, '#ffe6a6');
    c.fillStyle = sky; c.fillRect(0, 0, w, h);
    ellipse(c, w / 2 + s * 1.25, base - s * 2.1, s * 0.72, s * 0.72, '#fff4cf');
    const hill = (y: number, amp: number, phase: number, color: string) => {
      c.fillStyle = color; c.beginPath(); c.moveTo(0, h); c.lineTo(0, y);
      for (let x = 0; x < w + 12; x += 12) c.lineTo(x, y + Math.sin((x / Math.max(w, 420)) * 5 + phase) * amp);
      c.lineTo(w + 12, h); c.fill();
    };
    hill(base - h * 0.16, h * 0.022, 0.6, '#e9c169'); hill(base - h * 0.11, h * 0.026, 2.7, '#b9bd5c'); hill(base - h * 0.055, h * 0.02, 4.6, '#8fb353'); hill(base, h * 0.012, 1.4, '#74a84c');
    c.save(); c.translate(w / 2, base - s * 0.72); drawHive(c, s, skin); c.restore();
    for (let i = 0; i < 16; i++) {
      const x = ((seeded(i + 2) * 1.1 - 0.05) * w), y = base + h * 0.012 + seeded(i + 22) * h * 0.04, z = 0.8 + seeded(i + 4) * 0.7;
      if (Math.abs(x - w / 2) < s * 1.35 && y < base + h * 0.05) continue;
      c.strokeStyle = '#4f8536'; c.lineWidth = 2.6 * z; c.beginPath(); c.moveTo(x, y + 22 * z); c.quadraticCurveTo(x + Math.sin(t + i) * 3, y + 8 * z, x, y); c.stroke();
      const col = ['#fff6e6', '#ff9db3', '#ffd34d'][i % 3]!;
      for (let k = 0; k < 6; k++) ellipse(c, x + Math.cos(k * 1.047) * 5.4 * z, y + Math.sin(k * 1.047) * 4.6 * z, 3.6 * z, 3.2 * z, col);
      ellipse(c, x, y, 3.4 * z, 3 * z, '#c9731a');
    }
    c.fillStyle = '#b98a4e'; c.fillRect(0, road - 19, w, 44); c.fillStyle = '#e8cd97'; c.fillRect(0, road - 19, w, 38);
    const march = ['ant', 'ant', 'beetle', 'aphid', 'aphid', 'snail', 'ant'] as const;
    const span = w + 120;
    march.forEach((type, i) => {
      const x = ((t * 22 + i * (span / march.length)) % span) - 60;
      ellipse(c, x + 3, road + 6, 15, 6, 'rgba(60,40,15,.25)');
      c.save(); c.translate(x, road); c.scale(1.35, 1.35); drawEnemy(c, type, t + i, false); c.restore();
    });
    for (let i = 0; i < 7; i++) {
      const a = t * (0.5 + i * 0.07) + i * 1.8, x = w / 2 + Math.cos(a) * s * (1.4 + (i % 3) * 0.28), y = base - s * 0.9 + Math.sin(a * 1.4) * s * 0.85;
      c.save(); c.translate(x, y); c.scale(Math.sin(a) > 0 ? -1 : 1, 1); drawBee(c, t + i, 1.5); c.restore();
    }
  }
}
