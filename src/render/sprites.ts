import type { EnemyType, TowerType } from '../core/config';

/** All art is drawn here in code. Light comes from the top left. */
export type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function ellipse(c: Ctx, x: number, y: number, rx: number, ry: number, fill: string, rot = 0) {
  c.fillStyle = fill;
  c.beginPath();
  c.ellipse(x, y, rx, ry, rot, 0, TAU);
  c.fill();
}
function line(c: Ctx, w: number, color: string, ...p: number[]) {
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
  c.beginPath(); c.moveTo(p[0]!, p[1]!);
  for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
  c.stroke();
}
function curve(c: Ctx, w: number, color: string, x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) {
  c.strokeStyle = color; c.lineWidth = w; c.lineCap = 'round';
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.stroke();
}
function leaf(c: Ctx, x: number, y: number, len: number, wide: number, rot: number, fill: string, vein: string) {
  c.save(); c.translate(x, y); c.rotate(rot);
  c.fillStyle = fill;
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(len * 0.45, -wide, len, 0); c.quadraticCurveTo(len * 0.45, wide, 0, 0); c.fill();
  line(c, 1, vein, len * 0.12, 0, len * 0.8, 0);
  c.restore();
}

// ---- hive ---------------------------------------------------------------

export const SKINS: Record<string, { name: string; light: string; mid: string; dark: string; door: string }> = {
  straw: { name: 'Straw', light: '#ffd873', mid: '#f0ae35', dark: '#c47a1b', door: '#3a2010' },
  rose: { name: 'Rose', light: '#ffc3c4', mid: '#e98088', dark: '#b54a63', door: '#3f1424' },
  slate: { name: 'Slate', light: '#c3d6dc', mid: '#87a3b0', dark: '#516b7c', door: '#1b2a35' },
};

/** `s` is roughly the hive's half width. `hurt` runs from 0 to 1. */
export function drawHive(c: Ctx, s: number, skin: string, hurt = 0, walls = 0) {
  const k = SKINS[skin] ?? SKINS.straw!;
  ellipse(c, s * 0.28, s * 0.86, s * 1.25, s * 0.34, 'rgba(38,52,20,.32)');
  // bench
  c.fillStyle = '#7a4a26'; c.fillRect(-s * 0.72, s * 0.7, s * 0.2, s * 0.36); c.fillRect(s * 0.52, s * 0.7, s * 0.2, s * 0.36);
  c.fillStyle = '#a86a38'; c.beginPath(); c.roundRect(-s * 1.12, s * 0.58, s * 2.24, s * 0.24, s * 0.08); c.fill();
  c.fillStyle = '#c98848'; c.beginPath(); c.roundRect(-s * 1.12, s * 0.58, s * 2.24, s * 0.09, s * 0.05); c.fill();
  // coils
  const widths = [0.98, 1, 0.94, 0.82, 0.62, 0.36];
  widths.forEach((w, i) => {
    const y = s * (0.45 - i * 0.29), half = s * w, h = s * 0.34;
    c.fillStyle = k.mid; c.beginPath(); c.roundRect(-half, y - h / 2, half * 2, h, h / 2); c.fill();
    c.save(); c.clip();
    c.fillStyle = k.dark; c.beginPath(); c.ellipse(half * 0.72, y + h * 0.3, half * 0.72, h * 0.9, 0, 0, TAU); c.globalAlpha = 0.55; c.fill();
    c.globalAlpha = 1; c.fillStyle = k.light; c.beginPath(); c.ellipse(-half * 0.45, y - h * 0.3, half * 0.5, h * 0.24, 0, 0, TAU); c.fill();
    c.restore();
    c.strokeStyle = k.dark; c.lineWidth = Math.max(1, s * 0.035);
    c.beginPath(); c.moveTo(-half * 0.92, y + h * 0.44); c.quadraticCurveTo(0, y + h * 0.62, half * 0.92, y + h * 0.44); c.stroke();
  });
  // door
  c.fillStyle = k.dark; c.beginPath(); c.arc(0, s * 0.34, s * 0.32, Math.PI, 0); c.lineTo(s * 0.32, s * 0.58); c.lineTo(-s * 0.32, s * 0.58); c.fill();
  c.fillStyle = k.door; c.beginPath(); c.arc(0, s * 0.36, s * 0.24, Math.PI, 0); c.lineTo(s * 0.24, s * 0.58); c.lineTo(-s * 0.24, s * 0.58); c.fill();
  // wall upgrades show as a growing row of stakes
  const stakes = Math.min(walls, 9);
  for (let i = 0; i < stakes; i++) {
    const x = (i % 2 ? 1 : -1) * s * (0.5 + Math.floor((i + 1) / 2) * 0.24);
    c.fillStyle = '#8a5630'; c.beginPath(); c.moveTo(x - s * 0.1, s * 1.04); c.lineTo(x - s * 0.1, s * 0.62); c.lineTo(x, s * 0.46); c.lineTo(x + s * 0.1, s * 0.62); c.lineTo(x + s * 0.1, s * 1.04); c.fill();
    c.fillStyle = '#b87b46'; c.fillRect(x - s * 0.1, s * 0.62, s * 0.07, s * 0.42);
  }
  if (hurt > 0.3) {
    const lw = Math.max(1.4, s * 0.06);
    line(c, lw, k.door, -s * 0.5, -s * 0.5, -s * 0.36, -s * 0.28, -s * 0.52, -s * 0.12, -s * 0.38, s * 0.08);
    if (hurt > 0.55) line(c, lw, k.door, s * 0.3, -s * 0.78, s * 0.42, -s * 0.52, s * 0.28, -s * 0.34, s * 0.46, -s * 0.14);
    if (hurt > 0.78) line(c, lw, k.door, s * 0.66, s * 0.06, s * 0.5, s * 0.22, s * 0.68, s * 0.42);
  }
}

export function drawBee(c: Ctx, t: number, s = 1) {
  const flap = Math.sin(t * 60) * 0.35;
  c.save(); c.scale(s, s);
  ellipse(c, -1, -4.5, 5, 2.6, 'rgba(255,255,255,.85)', -0.9 + flap);
  ellipse(c, -1, 4.5, 5, 2.6, 'rgba(255,255,255,.7)', 0.9 - flap);
  ellipse(c, 0, 0, 6, 4, '#ffc02e');
  c.fillStyle = '#3b2314'; c.fillRect(-2.6, -3.6, 1.8, 7.2); c.fillRect(0.8, -3.7, 1.8, 7.4);
  ellipse(c, 5, 0, 2.6, 2.6, '#3b2314');
  c.restore();
}

// ---- defenders ----------------------------------------------------------

export function drawMound(c: Ctx, hot = false) {
  ellipse(c, 3, 4, 23, 14, 'rgba(38,52,20,.28)');
  ellipse(c, 0, 1, 22, 14, '#7b5230');
  ellipse(c, -1, -1, 20, 12, hot ? '#b98350' : '#9a6a3e');
  ellipse(c, -5, -4, 10, 4, hot ? '#d19d67' : '#b17f4e');
}

export function drawBrambles(c: Ctx) {
  ellipse(c, 3, 5, 23, 13, 'rgba(38,52,20,.28)');
  ellipse(c, 0, 0, 21, 14, '#3f6a35');
  const greens = ['#2f5229', '#4d7d3f'];
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05, x = Math.cos(a) * 12, y = Math.sin(a) * 7;
    c.strokeStyle = greens[i % 2]!; c.lineWidth = 2.6;
    c.beginPath(); c.arc(x, y - 3, 8, a, a + 3.9); c.stroke();
    line(c, 1.6, '#2f5229', x + 6, y - 7, x + 9, y - 11);
  }
  for (const [x, y] of [[-9, -5], [6, -9], [10, 2], [-3, 4]] as const) { ellipse(c, x, y, 2.6, 2.6, '#a92f4b'); ellipse(c, x - 0.8, y - 0.8, 0.9, 0.9, '#f08aa0'); }
}

/**
 * @param aim angle to the last target
 * @param since seconds since the last shot
 * @param tier 0 to 3, grows with upgrades
 */
export function drawTower(c: Ctx, type: TowerType, aim: number, since: number, t: number, tier: number) {
  const kick = Math.max(0, 1 - since / 0.22), sway = Math.sin(t * 1.7) * 0.05, g = (type === 'thorn' ? 1.16 : 1) + tier * 0.09;
  c.save(); c.scale(g, g);
  if (type === 'thorn') {
    for (let i = 0; i < 4 + tier; i++) leaf(c, 0, 0, 17, 6, (i / (4 + tier)) * TAU + 0.4 + sway, i % 2 ? '#4d8d3a' : '#3c7530', '#2f5d26');
    curve(c, 5, '#3c7530', 0, 0, -5, -10, 0, -18); curve(c, 2, '#6db04f', -1.5, 0, -6, -10, -1.5, -17);
    c.translate(0, -19); c.rotate(aim); c.translate(-kick * 5, 0);
    for (const a of [-0.9, 0.9]) leaf(c, -4, 0, 13, 5, a, '#ff8fa8', '#d9476c');
    c.fillStyle = '#e2476f'; c.beginPath(); c.moveTo(-9, 0); c.quadraticCurveTo(-7, -10, 5, -5); c.lineTo(12, 0); c.lineTo(5, 5); c.quadraticCurveTo(-7, 10, -9, 0); c.fill();
    c.fillStyle = '#ff9db3'; c.beginPath(); c.ellipse(-3, -3.4, 5, 1.8, 0.1, 0, TAU); c.fill();
    c.fillStyle = '#fff3d6'; c.beginPath(); c.moveTo(9, -3); c.lineTo(19 + tier, 0); c.lineTo(9, 3); c.fill();
  } else if (type === 'sap') {
    for (let i = 0; i < 3 + tier; i++) leaf(c, 0, 1, 18, 6, -0.3 + (i / (2 + tier)) * 3.7 + sway, '#2f8577', '#1f5f56');
    c.save(); c.translate(0, 2); c.scale(1 + kick * 0.12, 1 - kick * 0.14);
    c.fillStyle = '#1f8f88'; c.beginPath(); c.moveTo(-6, 0); c.quadraticCurveTo(-15, -14, -9, -27); c.lineTo(9, -27); c.quadraticCurveTo(15, -14, 6, 0); c.fill();
    c.fillStyle = '#5fcabb'; c.beginPath(); c.moveTo(-5, -2); c.quadraticCurveTo(-12, -14, -7, -26); c.lineTo(-3, -26); c.quadraticCurveTo(-7, -14, -3, -2); c.fill();
    ellipse(c, 0, -27, 11, 5, '#ffe2a0'); ellipse(c, 0, -26.6, 8, 3.3, '#f2990f');
    ellipse(c, -2.5, -27.4, 3, 1.1, '#ffd36b');
    c.fillStyle = '#f2990f'; c.beginPath(); c.roundRect(5, -26, 3.6, 8 + Math.sin(t * 2) * 2, 2); c.fill();
    c.restore();
  } else if (type === 'puffball') {
    c.save(); c.scale(1 + kick * 0.16, 1 - kick * 0.2);
    c.fillStyle = '#f4e4c3'; c.beginPath(); c.moveTo(-8, 2); c.quadraticCurveTo(-4, -8, -6, -16); c.lineTo(6, -16); c.quadraticCurveTo(4, -8, 8, 2); c.fill();
    c.fillStyle = '#d6bd90'; c.beginPath(); c.moveTo(8, 2); c.quadraticCurveTo(4, -8, 6, -16); c.lineTo(1, -16); c.quadraticCurveTo(2, -8, 3, 3); c.fill();
    c.fillStyle = '#d9561f'; c.beginPath(); c.moveTo(-19, -14); c.quadraticCurveTo(-17, -35, 0, -35); c.quadraticCurveTo(17, -35, 19, -14); c.quadraticCurveTo(0, -8, -19, -14); c.fill();
    c.fillStyle = '#f58240'; c.beginPath(); c.moveTo(-18, -16); c.quadraticCurveTo(-16, -34, -1, -34); c.quadraticCurveTo(-3, -22, -18, -16); c.fill();
    for (const [x, y, r] of [[-8, -25, 3.6], [5, -29, 2.8], [10, -19, 3.4], [-1, -17, 2.4]] as const) ellipse(c, x, y, r, r * 0.8, '#fff3d6');
    ellipse(c, 0, -35, 5 + tier, 2.4, '#7c2c10');
    c.restore();
    if (tier > 0) { ellipse(c, 13, -5, 6, 4.4, '#e2682d'); c.fillStyle = '#f4e4c3'; c.fillRect(11, -3, 4, 6); }
  } else {
    leaf(c, 0, 1, 17, 6, 0.5 + sway, '#4d8d3a', '#2f5d26'); leaf(c, 0, 1, 17, 6, 2.7 - sway, '#3c7530', '#2f5d26');
    curve(c, 4, '#3c7530', 0, 1, -12, -20, 0, -36); curve(c, 1.6, '#6db04f', -1, 0, -13, -20, -1, -35);
    curve(c, 3, '#3c7530', 0, -36, 7, -39, 8, -31);
    const glow = 0.45 + Math.sin(t * 3) * 0.12 + kick * 0.5;
    ellipse(c, 8, -23, 17, 17, `rgba(255,240,120,${glow * 0.35})`);
    ellipse(c, 8, -23, 11, 11, `rgba(255,246,170,${glow * 0.5})`);
    c.fillStyle = kick > 0.3 ? '#fffbe0' : '#ffe45c'; c.beginPath(); c.moveTo(3, -31); c.quadraticCurveTo(-1, -16, 8, -15); c.quadraticCurveTo(17, -16, 13, -31); c.fill();
    c.fillStyle = '#4d8d3a'; c.beginPath(); c.moveTo(1, -29); c.quadraticCurveTo(8, -36, 15, -29); c.lineTo(8, -27); c.fill();
    ellipse(c, 8, -21, 2.6, 3.4, '#f2990f');
  }
  c.restore();
}

// ---- bugs ---------------------------------------------------------------

function legs(c: Ctx, t: number, speed: number, reach: number, color: string, w: number, from = -4, gap = 4) {
  for (let i = 0; i < 3; i++) {
    const swing = Math.sin(t * speed + i * 2.1) * 2.4, x = from + i * gap;
    line(c, w, color, x, 0, x + swing * 0.5, -reach * 0.65, x + swing + (i - 1) * 2, -reach);
    line(c, w, color, x, 0, x - swing * 0.5, reach * 0.65, x - swing + (i - 1) * 2, reach);
  }
}

/** Drawn facing right, centred on the body. */
export function drawEnemy(c: Ctx, type: EnemyType, t: number, flash: boolean) {
  const F = (normal: string) => (flash ? '#fff6e0' : normal);
  switch (type) {
    case 'ant':
      legs(c, t, 16, 8, '#3d1414', 1.5, -3, 3);
      ellipse(c, -6.5, 0, 5.5, 4.4, F('#6b2222')); ellipse(c, -8, -1.4, 2.6, 1.3, F('#a34a40'));
      ellipse(c, 0, 0, 3.2, 2.8, F('#571a1a')); ellipse(c, 5.6, 0, 3.8, 3.5, F('#6b2222'));
      line(c, 1.1, '#3d1414', 8, -2, 11, -5, 13, -4.5); line(c, 1.1, '#3d1414', 8, 2, 11, 5, 13, 4.5);
      break;
    case 'aphid':
      legs(c, t, 20, 5.5, '#6d7a1d', 1.1, -2, 2.2);
      ellipse(c, -1, 0, 5.6, 4.4, F('#b9cc3f')); ellipse(c, -2.4, -1.5, 2.6, 1.4, F('#e6f089'));
      ellipse(c, 4.4, 0, 2.3, 2.3, F('#93a52b')); ellipse(c, 5.2, -1.1, 0.8, 0.8, '#2f3510'); ellipse(c, 5.2, 1.1, 0.8, 0.8, '#2f3510');
      break;
    case 'beetle':
      legs(c, t, 11, 12, '#1c1b40', 2, -5, 5);
      ellipse(c, 8.6, 0, 4.6, 5.4, F('#2a285c'));
      ellipse(c, -1, 0, 10.5, 9, F('#403d8c')); ellipse(c, -3, 3.4, 7.5, 4.6, F('#312f70'));
      ellipse(c, -3, -4, 5.6, 2.2, F('#8480d6'), -0.12);
      line(c, 1.2, '#1c1b40', 7, 0, -11, 0);
      line(c, 1.4, '#1c1b40', 12, -2.4, 15, -4.4); line(c, 1.4, '#1c1b40', 12, 2.4, 15, 4.4);
      break;
    case 'wasp': {
      const f = Math.sin(t * 55) * 0.3;
      ellipse(c, -1, -7, 9, 3.4, 'rgba(255,255,255,.8)', -1 + f); ellipse(c, -1, 7, 9, 3.4, 'rgba(255,255,255,.65)', 1 - f);
      c.fillStyle = F('#ef5a24'); c.beginPath(); c.moveTo(-15, 0); c.quadraticCurveTo(-8, -6.5, 0, -2.6); c.lineTo(0, 2.6); c.quadraticCurveTo(-8, 6.5, -15, 0); c.fill();
      if (!flash) { c.fillStyle = '#2b1210'; c.fillRect(-5, -4.2, 2.2, 8.4); c.fillRect(-9.4, -4, 2.2, 8); }
      line(c, 1.4, '#2b1210', -15, 0, -19, 0);
      ellipse(c, 2.6, 0, 4, 3.4, F('#2b1210')); ellipse(c, 7.6, 0, 3.2, 3.2, F('#ef5a24'));
      ellipse(c, 8.6, -1.8, 1.3, 1.3, '#2b1210'); ellipse(c, 8.6, 1.8, 1.3, 1.3, '#2b1210');
      break;
    }
    case 'snail': {
      const s = 1 + Math.sin(t * 4) * 0.07;
      c.fillStyle = F('#cfa56b'); c.beginPath(); c.moveTo(-16 * s, 0); c.quadraticCurveTo(-8, -6, 8, -5); c.quadraticCurveTo(18 * s, -5, 18 * s, 0); c.quadraticCurveTo(18 * s, 5, 8, 5); c.quadraticCurveTo(-8, 6, -16 * s, 0); c.fill();
      line(c, 1.6, '#a87c45', 14, -2.4, 21, -5); line(c, 1.6, '#a87c45', 14, 2.4, 21, 5);
      ellipse(c, 21, -5, 1.6, 1.6, '#3b2314'); ellipse(c, 21, 5, 1.6, 1.6, '#3b2314');
      ellipse(c, -2, 0, 11.5, 10.5, F('#8c3f66')); ellipse(c, 0.5, 2.4, 8.5, 7.5, F('#6f2d50'));
      c.strokeStyle = F('#d98aae'); c.lineWidth = 2.2; c.lineCap = 'round'; c.beginPath();
      for (let a = 0; a < 11; a += 0.3) { const r = 0.6 + a * 0.75; c.lineTo(-2 + Math.cos(a) * r, Math.sin(a) * r * 0.92); }
      c.stroke();
      break;
    }
    case 'stag':
      legs(c, t, 7, 23, '#1a0d12', 3.4, -9, 9);
      c.strokeStyle = F('#4a1622'); c.lineWidth = 4.4; c.lineCap = 'round';
      for (const k of [-1, 1]) {
        c.beginPath(); c.moveTo(20, 5 * k); c.quadraticCurveTo(34, 16 * k, 41, 4 * k); c.stroke();
        c.beginPath(); c.moveTo(32, 10.5 * k); c.lineTo(31, 5 * k); c.stroke();
      }
      ellipse(c, 17, 0, 8.5, 10, F('#3a101b')); ellipse(c, -3, 0, 20, 16.5, F('#6d1f31'));
      ellipse(c, -6, 6, 15, 9, F('#531424')); ellipse(c, -6, -8, 10, 3.6, F('#c05a6c'), -0.12);
      line(c, 2, '#2a0a13', 14, 0, -23, 0);
      ellipse(c, 21, -5, 2, 2, '#ffd36b'); ellipse(c, 21, 5, 2, 2, '#ffd36b');
      break;
  }
}
