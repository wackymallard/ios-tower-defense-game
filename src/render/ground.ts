import type { GameMap, MapId, Point } from '../core/map';
import { FIELD } from '../core/map';
import { drawBrambles, drawHive, drawMound, ellipse, type Ctx } from './sprites';

const seeded = (i: number) => { const v = Math.sin(i * 127.1 + 11.7) * 43758.5453; return v - Math.floor(v); };

interface Theme {
  base: string; dark: string; light: string; tuft: string; tuftLight: string;
  /** Path colours from the outside in, then pebble shade and pebble. */
  path: [string, string, string]; pebble: [string, string];
  bush: [string, string, string];
  shade: string;
  petals: string[]; eye: string;
}
const THEMES: Record<MapId, Theme> = {
  meadow: {
    base: '#74a84c', dark: 'rgba(92,146,60,.55)', light: 'rgba(141,188,92,.4)', tuft: '#5a8f3b', tuftLight: '#93c163',
    path: ['#b98a4e', '#e3c48c', '#edd5a4'], pebble: ['#b98a4e', '#fbebc8'], bush: ['#4a7d38', '#5f9845', '#7cb35a'], shade: 'rgba(48,78,28,.4)',
    petals: ['#fff6e6', '#ffd4dd', '#ffe07a', '#e9dcff'], eye: '#f2a51a',
  },
  creek: {
    base: '#4f9f78', dark: 'rgba(46,130,96,.5)', light: 'rgba(124,196,150,.35)', tuft: '#34805c', tuftLight: '#8bd0a4',
    path: ['#a98a5c', '#dccaa0', '#ebdcb8'], pebble: ['#a98a5c', '#fff8e2'], bush: ['#2c7553', '#3d9069', '#63b388'], shade: 'rgba(20,70,56,.4)',
    petals: ['#ffffff', '#cfe8ff', '#fff2b8', '#ffffff'], eye: '#f2c21a',
  },
  pumpkins: {
    base: '#c39a45', dark: 'rgba(168,120,46,.5)', light: 'rgba(226,190,104,.45)', tuft: '#94702a', tuftLight: '#e6c873',
    path: ['#8f5a33', '#efd9ac', '#f8e8c6'], pebble: ['#b98a4e', '#ffffff'], bush: ['#8c4a1f', '#b3642a', '#d6883e'], shade: 'rgba(92,52,16,.4)',
    petals: ['#d9541e', '#b3341a', '#f0a02c', '#8c5a24'], eye: '#7a3a12',
  },
  rockery: {
    base: '#8b86ad', dark: 'rgba(112,106,150,.55)', light: 'rgba(168,163,200,.4)', tuft: '#6c6793', tuftLight: '#b5b0d4',
    path: ['#6f6a86', '#dcd3c6', '#ebe4d9'], pebble: ['#a39a92', '#ffffff'], bush: ['#5f5b78', '#7b7794', '#a09cb5'], shade: 'rgba(48,42,78,.4)',
    petals: ['#c04c97', '#d977b4', '#a03a86', '#e79ac9'], eye: '#ffe3f3',
  },
  moonlit: {
    base: '#21526a', dark: 'rgba(20,62,86,.6)', light: 'rgba(52,112,132,.4)', tuft: '#173f55', tuftLight: '#3f8296',
    path: ['#5d7f92', '#b4cbd3', '#cbdee3'], pebble: ['#7f9fae', '#f2fbff'], bush: ['#12394f', '#1c4d64', '#2f6b80'], shade: 'rgba(6,24,40,.45)',
    petals: ['#f4fbff', '#bfe9ff', '#fff3b0', '#d9d0ff'], eye: '#ffe98a',
  },
};

export interface View {
  /** What the canvas shows, in field units. */
  x0: number; x1: number; y1: number;
  padOpen: (i: number) => boolean;
  /** Level being played, which decides whether late burrows are dug yet. */
  level: number;
}

function strokePoints(c: Ctx, p: Point[], lead: boolean) {
  c.beginPath();
  if (lead) {
    // Carry the path off past the edge of the screen.
    const a = p[0]!, b = p[8]!, d = Math.hypot(a.x - b.x, a.y - b.y);
    c.moveTo(a.x + ((a.x - b.x) / d) * 900, a.y + ((a.y - b.y) / d) * 900);
    c.lineTo(a.x, a.y);
  } else c.moveTo(p[0]!.x, p[0]!.y);
  for (const q of p) c.lineTo(q.x, q.y);
  c.stroke();
}

function hole(c: Ctx, x: number, y: number, open: boolean) {
  ellipse(c, x + 2, y + 4, 25, 17, 'rgba(40,28,20,.25)');
  ellipse(c, x, y, 24, 17, '#7b5230'); ellipse(c, x - 1, y - 2, 22, 14.5, '#a8744a');
  ellipse(c, x, y, 16.5, 10.5, '#24140c'); ellipse(c, x, y + 2.5, 13.5, 7, '#120904');
  if (open) return;
  ellipse(c, x + 1, y - 1, 16, 12.5, '#716c80'); ellipse(c, x - 2, y - 4, 13, 9, '#948fa3'); ellipse(c, x - 5, y - 7, 6, 3.4, '#bdb9c9');
}

function bridge(c: Ctx, x: number, y: number, angle: number) {
  c.save(); c.translate(x, y); c.rotate(angle);
  c.fillStyle = 'rgba(20,50,60,.35)'; c.fillRect(-23, -20, 46, 48);
  c.fillStyle = '#8a5a34'; c.fillRect(-23, -24, 46, 48);
  for (let i = 0; i < 6; i++) { c.fillStyle = i % 2 ? '#c08d58' : '#cd9c66'; c.fillRect(-23 + i * 7.8, -22, 6.8, 44); }
  c.fillStyle = '#6d4425'; c.fillRect(-25, -26, 50, 5); c.fillRect(-25, 21, 50, 5);
  c.fillStyle = '#e0b27c'; c.fillRect(-25, -26, 50, 1.8); c.fillRect(-25, 21, 50, 1.8);
  c.restore();
}

function pumpkin(c: Ctx, x: number, y: number, s: number) {
  ellipse(c, x + s * 0.3, y + s * 0.6, s * 1.25, s * 0.5, 'rgba(80,44,12,.3)');
  for (const [dx, w, col] of [[0.55, 0.6, '#cf5a14'], [-0.55, 0.6, '#e8781f'], [0, 0.62, '#f08a2c']] as const) ellipse(c, x + dx * s, y, w * s, s * 0.78, col);
  ellipse(c, x - s * 0.62, y - s * 0.3, s * 0.2, s * 0.3, '#ffb765');
  c.fillStyle = '#4d6b26'; c.fillRect(x - s * 0.12, y - s * 1.12, s * 0.26, s * 0.42);
}
function rock(c: Ctx, x: number, y: number, s: number) {
  ellipse(c, x + s * 0.3, y + s * 0.5, s * 1.2, s * 0.6, 'rgba(48,42,78,.35)');
  ellipse(c, x, y, s, s * 0.72, '#6a6684'); ellipse(c, x - s * 0.14, y - s * 0.16, s * 0.8, s * 0.52, '#928ea9'); ellipse(c, x - s * 0.34, y - s * 0.32, s * 0.34, s * 0.18, '#c3c0d2');
}
function glowcap(c: Ctx, x: number, y: number, s: number) {
  ellipse(c, x, y - s * 0.6, s * 3.2, s * 2.8, 'rgba(120,240,225,.10)'); ellipse(c, x, y - s * 0.6, s * 1.9, s * 1.7, 'rgba(120,240,225,.16)');
  c.fillStyle = '#d8f5ee'; c.fillRect(x - s * 0.22, y - s * 0.5, s * 0.44, s);
  c.fillStyle = '#62e0cf'; c.beginPath(); c.arc(x, y - s * 0.4, s * 0.9, Math.PI, 0); c.fill();
  ellipse(c, x - s * 0.3, y - s * 0.86, s * 0.24, s * 0.16, '#e6fff9');
}
function flower(c: Ctx, x: number, y: number, s: number, petal: string, eye: string) {
  for (let k = 0; k < 5; k++) ellipse(c, x + Math.cos(k * 1.257) * s * 1.5, y + Math.sin(k * 1.257) * s * 1.2, s, s, petal);
  ellipse(c, x, y, s * 0.9, s * 0.8, eye);
}

/** Paints everything on a map that never moves. The canvas must already be scaled to field units. */
export function paintGround(c: Ctx, map: GameMap, v: View) {
  const t = THEMES[map.id], { x0, x1, y1 } = v, area = (x1 - x0) * y1;
  const X = (i: number) => x0 + seeded(i) * (x1 - x0), Y = (i: number) => seeded(i) * y1;
  c.fillStyle = t.base; c.fillRect(x0 - 40, -40, x1 - x0 + 80, y1 + 80);
  for (let i = 0; i < area / 9000; i++) ellipse(c, X(i), Y(i + 500), 34 + seeded(i + 90) * 50, 18 + seeded(i + 91) * 20, i % 2 ? t.dark : t.light);
  for (let i = 0; i < area / 330; i++) {
    const x = X(i + 1000), y = Y(i + 3000), s = 3 + seeded(i + 40) * 3;
    c.strokeStyle = i % 3 ? t.tuft : t.tuftLight; c.lineWidth = 1.4; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 2, y - s); c.lineTo(x, y); c.lineTo(x + 1, y - s * 1.2); c.moveTo(x, y); c.lineTo(x + 3.4, y - s * 0.8); c.stroke();
  }
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (map.water) for (const [w, color, dx] of [[38, 'rgba(20,70,56,.35)', 2], [34, '#c9b98a', 0], [28, '#3f9fc4', 0], [18, '#5cb9d8', -2]] as const) {
    c.save(); c.translate(dx, 0); c.strokeStyle = color; c.lineWidth = w; strokePoints(c, map.water.points, false); c.restore();
  }

  const walks = map.routes.flatMap((r) => r.path.legs.map((p, i) => ({ p, lead: i === 0 })));
  for (const [w, color, dy] of [[50, t.shade, 4], [47, t.path[0], 1.5], [42, t.path[1], 0], [30, t.path[2], -1]] as const) {
    c.save(); c.translate(0, dy); c.strokeStyle = color; c.lineWidth = w;
    for (const { p, lead } of walks) strokePoints(c, p, lead);
    c.restore();
  }
  const trail = walks.flatMap((w) => w.p);
  for (let i = 0; i < 90; i++) {
    const p = trail[Math.floor(seeded(i + 7) * trail.length)]!;
    const x = p.x + (seeded(i + 60) - 0.5) * 34, y = p.y + (seeded(i + 160) - 0.5) * 34, r = 1 + seeded(i + 9) * 1.6;
    ellipse(c, x + 0.6, y + 0.8, r, r * 0.7, t.pebble[0]); ellipse(c, x, y, r, r * 0.7, t.pebble[1]);
  }
  if (map.water) {
    const crossed: Point[] = [];
    for (const { p } of walks) for (let i = 4; i < p.length - 4; i++) {
      const q = p[i]!;
      if (!map.water.points.some((w) => Math.hypot(w.x - q.x, w.y - q.y) < 2.4) || crossed.some((k) => Math.hypot(k.x - q.x, k.y - q.y) < 40)) continue;
      crossed.push(q);
      bridge(c, q.x, q.y, Math.atan2(p[i + 4]!.y - p[i - 4]!.y, p[i + 4]!.x - p[i - 4]!.x));
    }
    for (let i = 0; i < 16; i++) {
      const w = map.water.points[Math.floor(seeded(i + 21) * map.water.points.length)]!;
      if (trail.some((p) => Math.hypot(p.x - w.x, p.y - w.y) < 34)) continue;
      const x = w.x + (seeded(i + 31) - 0.5) * 10;
      ellipse(c, x, w.y, 5.5, 4, '#2f8f62'); ellipse(c, x - 1, w.y - 0.8, 4, 2.6, '#58b683');
      if (i % 3 === 0) flower(c, x + 1, w.y - 1, 1.5, '#ffd9ea', '#ffc93a');
    }
  }

  // Decorations keep clear of anything the player needs to see.
  const sparse = trail.filter((_, i) => i % 4 === 0);
  // That includes the stretch of path beyond the field that wide screens show.
  for (const { p, lead } of walks) if (lead) {
    const a = p[0]!, b = p[8]!, d = Math.hypot(a.x - b.x, a.y - b.y);
    for (let k = 8; k < 900; k += 8) sparse.push({ x: a.x + ((a.x - b.x) / d) * k, y: a.y + ((a.y - b.y) / d) * k });
  }
  const wet = map.water?.points.filter((_, i) => i % 4 === 0) ?? [];
  const free = (x: number, y: number, r: number) =>
    !sparse.some((p) => Math.hypot(p.x - x, p.y - y) < 26 + r) && !wet.some((p) => Math.hypot(p.x - x, p.y - y) < 18 + r) &&
    !map.pads.some((p) => Math.hypot(p.x - x, (p.y - 8 - y) * 0.8) < 26 + r) && Math.hypot(map.hive.x - x, map.hive.y - y) > 44 + r;
  for (let i = 0; i < area / 1500; i++) {
    const x = X(i + 5000), y = Y(i + 6000), s = 1.5 + seeded(i + 33) * 0.8, petal = t.petals[i % 4]!;
    if (map.id === 'pumpkins') {
      if (free(x, y, 9) && i % 4 === 0) pumpkin(c, x, y, 6.5 + seeded(i + 12) * 3.5);
      else if (free(x, y, 0)) { ellipse(c, x + 0.8, y + 1, 4, 2, 'rgba(80,44,12,.25)', i); ellipse(c, x, y, 4, 2, petal, i); }
    } else if (map.id === 'rockery') {
      if (free(x, y, 9) && i % 4 === 0) rock(c, x, y, 7 + seeded(i + 12) * 4);
      else if (free(x, y, 2)) for (let k = 0; k < 6; k++) ellipse(c, x + (seeded(i * 7 + k) - 0.5) * 11, y + (seeded(i * 9 + k) - 0.5) * 7, 1.7, 1.7, t.petals[(i + k) % 4]!);
    } else if (map.id === 'moonlit') {
      if (free(x, y, 5) && i % 3 === 0) glowcap(c, x, y, 4 + seeded(i + 12) * 1.8);
      else if (free(x, y, 1)) flower(c, x, y, s * 0.8, petal, t.eye);
    } else if (free(x, y, 3)) flower(c, x, y, s, petal, i % 4 === 2 ? '#c9731a' : t.eye);
  }
  // Bushes fill the space beside the field on wide screens.
  const room = -x0 - 54;
  if (room >= 10) for (let i = 0; i < 40; i++) {
    const x = i % 2 ? FIELD.w + 34 + seeded(i + 70) * room : -34 - seeded(i + 70) * room, y = 20 + (i / 40) * y1;
    const lane = map.routes.some(({ path }) => { const p = path.points[0]!; return (p.x < 0 || p.x > FIELD.w) && Math.abs(p.y - y) < 60; });
    if (lane) continue;
    ellipse(c, x + 6, y + 10, 30, 14, t.shade);
    ellipse(c, x, y, 28, 20, t.bush[0]); ellipse(c, x - 6, y - 6, 19, 12, t.bush[1]); ellipse(c, x - 10, y - 10, 9, 5, t.bush[2]);
  }

  for (const r of map.routes) for (let i = 1; i < r.path.legs.length; i++) {
    const a = r.path.legs[i - 1]!.at(-1)!, b = r.path.legs[i]![0]!;
    hole(c, a.x, a.y, r.from <= v.level); hole(c, b.x, b.y, r.from <= v.level);
  }
  map.pads.forEach((p, i) => { c.save(); c.translate(p.x, p.y); if (v.padOpen(i)) drawMound(c); else drawBrambles(c); c.restore(); });
}

/** A small picture of a map for the map list. */
export function thumbnail(map: GameMap, skin: string, w: number, h: number) {
  const cv = document.createElement('canvas'), k = Math.max(w / FIELD.w, h / FIELD.h) * 2;
  cv.width = w * 2; cv.height = h * 2;
  const c = cv.getContext('2d')!;
  c.setTransform(k, 0, 0, k, (w * 2 - FIELD.w * k) / 2, (h * 2 - FIELD.h * k) / 2);
  paintGround(c, map, { x0: -10, x1: FIELD.w + 10, y1: FIELD.h + 20, padOpen: (i) => map.pads[i]!.open, level: 99 });
  c.translate(map.hive.x, map.hive.y - 6);
  drawHive(c, 36, skin);
  return cv;
}
