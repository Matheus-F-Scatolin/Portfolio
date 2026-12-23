import { rng } from '@/lib/pencil';

// One swipe of a highlighter, as an SVG outline. It is a rounded box (so it can
// shrink into a node exactly as a plain rect would) plus the small deviations of
// a hand: slanted chisel ends, softly uneven long edges, a slight tilt. `hand`
// scales those deviations: 1 is the swipe, 0 the clean rounded box. The edges
// are a function of position, so the ink already laid stays still while the
// swipe is drawn.

export type Box = { x: number; y: number; w: number; h: number; r: number };

export type Swipe = {
  before: number; // overshoot past the word, in marker heights
  after: number;
  poolStart: number; // width of the denser ink where the pen lands and lifts
  poolEnd: number;
  slantStart: number;
  slantEnd: number;
  tilt: number; // rise over the whole swipe
  waves: { amp: number; freq: number; phase: number }[][]; // top, bottom
};

export function swipe(seed: number): Swipe {
  const r = rng(seed * 53 + 29);
  const between = (a: number, b: number) => a + r() * (b - a);
  const wave = () => [
    { amp: between(0.018, 0.03), freq: between(0.55, 0.85), phase: r() * 6.28 },
    { amp: between(0.008, 0.014), freq: between(1.6, 2.3), phase: r() * 6.28 },
  ];
  return {
    before: between(0.06, 0.16),
    after: between(0.05, 0.15),
    poolStart: between(0.2, 0.34),
    poolEnd: between(0.26, 0.44),
    slantStart: between(0.14, 0.24),
    slantEnd: between(0.18, 0.3),
    tilt: between(-0.05, -0.02) * (r() < 0.8 ? 1 : -1),
    waves: [wave(), wave()],
  };
}

const CORNER = 6; // segments per corner: a true circle to the eye at node size
const EDGE = 12; // segments per long edge

/**
 * The outline of the box, or with `part` only the denser ink at its start or
 * end. `unit` is the marker height, fixed while the box itself shrinks.
 */
export function outline(b: Box, s: Swipe, hand: number, unit: number, part?: 'start' | 'end') {
  if (b.w <= 0) return ''; // nothing laid down yet
  const r = Math.min(b.r, b.w / 2, b.h / 2);
  const right = b.x + b.w;
  const lo = part === 'end' ? Math.max(b.x, right - s.poolEnd * unit) : b.x;
  const hi = part === 'start' ? Math.min(right, b.x + s.poolStart * unit) : right;
  let d = '';
  const add = (px: number, py: number) => {
    const x = Math.min(hi, Math.max(lo, px));
    const v = (py - b.y) / b.h; // 0 top, 1 bottom
    const u = (x - b.x) / unit;
    const along = b.w ? (x - b.x) / b.w : 0;
    const wave = (k: number) => s.waves[k].reduce((sum, w) => sum + w.amp * Math.sin(u * w.freq + w.phase), 0);
    const slant = (s.slantStart * (1 - along) + s.slantEnd * along) * (0.5 - v);
    const dx = slant * unit * hand;
    const dy = (wave(0) * (1 - v) + wave(1) * v + s.tilt * (along - 0.5) * Math.min(1, b.w / unit / 4)) * unit * hand;
    d += `${d ? 'L' : 'M'}${(x + dx).toFixed(2)} ${(py + dy).toFixed(2)}`;
  };
  const corner = (cx: number, cy: number, from: number) => {
    for (let i = 0; i <= CORNER; i++) {
      const a = from + (i / CORNER) * (Math.PI / 2);
      add(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    }
  };
  const edge = (x0: number, x1: number, y: number) => {
    for (let i = 1; i < EDGE; i++) add(x0 + ((x1 - x0) * i) / EDGE, y);
  };
  corner(b.x + r, b.y + r, Math.PI);
  edge(b.x + r, right - r, b.y);
  corner(right - r, b.y + r, -Math.PI / 2);
  corner(right - r, b.y + b.h - r, 0);
  edge(right - r, b.x + r, b.y + b.h);
  corner(b.x + r, b.y + b.h - r, Math.PI / 2);
  return `${d}Z`;
}
