export interface Point { x: number; y: number }

export const FIELD = { w: 360, h: 500 };

/** Planting spots. `open: false` ones start covered in brambles. */
export interface Pad extends Point { open: boolean }

/**
 * A line with rounded corners, resampled so distance maps straight to a position.
 * More than one leg means the bugs dig from the end of one leg to the start of the next.
 */
export class Path {
  readonly length: number = 0;
  readonly points: Point[] = [];
  /** The parts above ground, for drawing. */
  readonly legs: Point[][] = [];
  /** Stretches underground, as [from, to] distances. */
  readonly tunnels: [number, number][] = [];
  private static readonly STEP = 2;

  constructor(legs: Point[][], radius: number) {
    legs.forEach((corners, i) => {
      if (i > 0) {
        const a = this.points[this.points.length - 1]!, b = corners[0]!;
        const from = this.length;
        this.add([a, b]);
        this.tunnels.push([from, this.length]);
      }
      this.legs.push(this.add(Path.round(corners, radius)));
    });
  }

  private static round(corners: Point[], radius: number) {
    const raw: Point[] = [corners[0]!];
    for (let i = 1; i < corners.length - 1; i++) {
      const a = corners[i - 1]!, b = corners[i]!, c = corners[i + 1]!;
      const ab = Math.hypot(b.x - a.x, b.y - a.y), bc = Math.hypot(c.x - b.x, c.y - b.y);
      const r = Math.min(radius, ab / 2, bc / 2);
      const p = { x: b.x + ((a.x - b.x) / ab) * r, y: b.y + ((a.y - b.y) / ab) * r };
      const q = { x: b.x + ((c.x - b.x) / bc) * r, y: b.y + ((c.y - b.y) / bc) * r };
      for (let k = 0; k <= 12; k++) {
        const t = k / 12, u = 1 - t;
        raw.push({ x: u * u * p.x + 2 * u * t * b.x + t * t * q.x, y: u * u * p.y + 2 * u * t * b.y + t * t * q.y });
      }
    }
    raw.push(corners[corners.length - 1]!);
    return raw;
  }

  private add(raw: Point[]) {
    const start = this.points.length;
    let carry = 0, total = 0;
    this.points.push(raw[0]!);
    for (let i = 1; i < raw.length; i++) {
      const a = raw[i - 1]!, b = raw[i]!;
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (len === 0) continue;
      let at = Path.STEP - carry;
      while (at <= len) {
        this.points.push({ x: a.x + ((b.x - a.x) * at) / len, y: a.y + ((b.y - a.y) * at) / len });
        at += Path.STEP;
      }
      carry = len - (at - Path.STEP);
      total += len;
    }
    (this as { length: number }).length = start === 0 ? total : (this.points.length - 1) * Path.STEP;
    return this.points.slice(start);
  }

  at(dist: number, out: { x: number; y: number; angle: number }) {
    const f = Math.max(0, Math.min(dist / Path.STEP, this.points.length - 1.001));
    const i = Math.floor(f), t = f - i;
    const a = this.points[i]!, b = this.points[i + 1]!;
    out.x = a.x + (b.x - a.x) * t;
    out.y = a.y + (b.y - a.y) * t;
    if (a.x !== b.x || a.y !== b.y) out.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  underground(dist: number) { return this.tunnels.some(([a, b]) => dist > a && dist < b); }
  /** How far a bug travels where defenders can reach it. */
  get exposed() { return this.tunnels.reduce((n, [a, b]) => n - (b - a), this.length); }
}

export interface Route {
  path: Path;
  /** The level at which bugs start using it. */
  from: number;
}

export type MapId = 'meadow' | 'creek' | 'pumpkins' | 'rockery' | 'moonlit';

export interface GameMap {
  id: MapId;
  name: string;
  /** How it reads mid-sentence, as in "Clear level 10 in the Meadow". */
  inText: string;
  /** The one new idea this map adds. */
  twist: string;
  hive: Point;
  pads: Pad[];
  routes: Route[];
  air: Path[];
  water?: Path;
  /** Extra strength, reached in full at level 10. Tuned with `npm run balance`. */
  threat: number;
  /** Multiplies the royal jelly earned. */
  jelly: number;
  /** Shown as a level starts. */
  news: Record<number, string>;
}

// Coordinates are written as x, y pairs to keep the maps readable.
const pts = (...n: number[]): Point[] => Array.from({ length: n.length / 2 }, (_, i) => ({ x: n[i * 2]!, y: n[i * 2 + 1]! }));
const walk = (from: number, ...legs: number[][]): Route => ({ from, path: new Path(legs.map((l) => pts(...l)), 40) });
const fly = (...n: number[]) => new Path([pts(...n)], 70);
const spots = (open: number[], brambles: number[]): Pad[] => [
  ...pts(...open).map((p) => ({ ...p, open: true })), ...pts(...brambles).map((p) => ({ ...p, open: false })),
];

/** In the order they unlock. Never reorder a map's planting spots: saved games refer to them by position. */
export const MAPS: GameMap[] = [
  {
    id: 'meadow', name: 'Meadow', inText: 'the Meadow', twist: 'One long winding path.',
    hive: { x: 180, y: 438 }, threat: 1, jelly: 1,
    routes: [walk(1, [66, -40, 58, 80, 300, 68, 306, 178, 60, 190, 54, 294, 302, 282, 308, 384, 180, 392, 180, 424])],
    air: [fly(210, -40, 262, 96, 110, 214, 246, 330, 180, 420)],
    pads: [
      { x: 112, y: 134, open: true }, { x: 184, y: 130, open: true }, { x: 252, y: 126, open: false },
      { x: 108, y: 244, open: false }, { x: 180, y: 240, open: true }, { x: 252, y: 234, open: true },
      { x: 108, y: 344, open: true }, { x: 180, y: 340, open: true }, { x: 252, y: 334, open: false },
      { x: 148, y: 28, open: false }, { x: 236, y: 24, open: false },
      { x: 100, y: 412, open: true }, { x: 262, y: 432, open: false },
    ],
    news: {
      4: 'Wasps fly over the path and take a shortcut.',
      5: 'Beetle shells shrug off thorns. Try puffballs.',
      7: 'Snails are tough and cannot be slowed.',
    },
  },
  {
    id: 'creek', name: 'Creek', inText: 'the Creek', twist: 'Two ways in that join halfway.',
    hive: { x: 180, y: 440 }, threat: 2, jelly: 1.5,
    routes: [
      walk(1, [64, -40, 60, 96, 180, 116, 180, 200, 60, 208, 54, 304, 300, 296, 306, 392, 180, 398, 180, 426]),
      walk(3, [300, -40, 304, 96, 180, 116, 180, 200, 60, 208, 54, 304, 300, 296, 306, 392, 180, 398, 180, 426]),
    ],
    air: [fly(150, -40, 80, 130, 280, 250, 110, 350, 180, 422), fly(330, -40, 310, 150, 90, 250, 270, 350, 180, 422)],
    water: new Path([pts(222, -260, 214, -20, 228, 70, 216, 150, 232, 226, 218, 300, 238, 382, 230, 460, 250, 560, 240, 900)], 40),
    pads: spots(
      [122, 160, 266, 158, 118, 256, 268, 236, 120, 348, 178, 346, 176, 54],
      [178, 254, 322, 238, 62, 356, 118, 40, 116, 408, 274, 446],
    ),
    news: { 1: 'Two paths meet here. Guard the place they join.', 3: 'Bugs are using the right-hand path now too.' },
  },
  {
    id: 'pumpkins', name: 'Pumpkin patch', inText: 'the Pumpkin patch', twist: 'The path splits, so you defend both sides.',
    hive: { x: 180, y: 440 }, threat: 3, jelly: 2,
    routes: [
      walk(1, [180, -40, 180, 62, 50, 70, 44, 172, 126, 182, 126, 270, 46, 280, 46, 376, 180, 392, 180, 426]),
      walk(1, [180, -40, 180, 62, 310, 70, 316, 172, 234, 182, 234, 270, 314, 280, 314, 376, 180, 392, 180, 426]),
    ],
    air: [fly(60, -40, 40, 130, 200, 230, 70, 340, 180, 422), fly(300, -40, 320, 130, 160, 230, 290, 340, 180, 422)],
    pads: spots(
      [180, 122, 180, 180, 180, 238, 180, 340, 116, 126, 244, 126, 118, 330, 242, 330],
      [180, 290, 60, 226, 300, 226, 92, 24, 268, 24, 84, 434, 276, 434],
    ),
    news: { 1: 'The path splits. Half the bugs go each way.' },
  },
  {
    id: 'rockery', name: 'Rockery', inText: 'the Rockery', twist: 'Bugs dig through burrows and pop up on the other side.',
    hive: { x: 180, y: 444 }, threat: 4, jelly: 3,
    routes: [
      walk(1, [-40, 50, 130, 44, 130, 128, 50, 136, 50, 188], [232, 250, 310, 256, 314, 356, 180, 374, 180, 430]),
      walk(1, [400, 50, 230, 44, 230, 128, 310, 136, 310, 188], [128, 250, 50, 256, 46, 356, 180, 374, 180, 430]),
    ],
    air: [fly(-40, 120, 90, 90, 250, 200, 90, 310, 180, 424), fly(400, 120, 270, 90, 110, 200, 270, 310, 180, 424)],
    pads: spots(
      [180, 62, 180, 118, 180, 230, 180, 318, 70, 90, 290, 90, 106, 306, 254, 306],
      [180, 172, 108, 186, 252, 186, 88, 424, 272, 424, 180, 14],
    ),
    news: { 1: 'Bugs dig here. Nothing can hit them underground.' },
  },
  {
    id: 'moonlit', name: 'Moonlit garden', inText: 'the Moonlit garden', twist: 'Your hive is in the middle and bugs come from both ends.',
    hive: { x: 180, y: 250 }, threat: 6.5, jelly: 4,
    routes: [
      walk(1, [40, -40, 40, 440, 224, 448, 224, 330, 188, 276]),
      walk(1, [320, 540, 320, 60, 136, 52, 136, 170, 172, 226]),
      walk(6, [40, -40, 40, 220, 92, 222], [166, 392, 224, 392, 224, 330, 188, 276]),
      walk(6, [320, 540, 320, 280, 268, 278], [194, 108, 136, 108, 136, 170, 172, 226]),
    ],
    air: [fly(-40, 380, 80, 360, 120, 170, 260, 140, 192, 236), fly(400, 120, 280, 140, 240, 330, 100, 360, 168, 264)],
    pads: spots(
      [88, 92, 272, 408, 206, 166, 154, 334, 104, 276, 256, 224, 104, 392, 256, 108],
      [88, 158, 272, 342, 104, 334, 256, 166, 88, 34, 272, 466],
    ),
    news: { 1: 'Bugs come from the top and the bottom at once.', 6: 'Some bugs found burrows. They cut the walk in half.' },
  },
];
export const MEADOW = MAPS[0]!;
/** Clearing this level on a map opens the next one. */
export const UNLOCK_LEVEL = 10;
export const mapById = (id: string | undefined) => MAPS.find((m) => m.id === id) ?? MEADOW;

const mean = (n: number[]) => n.reduce((a, b) => a + b, 0) / n.length;
export const walkLength = (m: GameMap) => mean(m.routes.filter((r) => r.from === 1).map((r) => r.path.exposed));
export const flyLength = (m: GameMap) => mean(m.air.map((p) => p.length));
