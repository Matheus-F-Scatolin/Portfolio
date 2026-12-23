/**
 * Hand-drawn SVG path data. Every function is pure and seeded: the same seed
 * always gives the same line, so server and client markup agree.
 */

type Point = [number, number];

export function rng(seed: number) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f = (n: number) => n.toFixed(1);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Catmull-Rom curve through the points. */
export function smooth(p: Point[]) {
  let d = `M${f(p[0][0])} ${f(p[0][1])}`;
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i - 1] ?? p[i];
    const b = p[i];
    const c = p[i + 1];
    const e = p[i + 2] ?? c;
    d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
  }
  return d;
}

/**
 * One confident line between two points. Starts and ends exactly on them;
 * `bow` is the sideways drift at the middle in px, `wobble` the small tremor.
 */
export function handLine(x1: number, y1: number, x2: number, y2: number, seed = 1, bow = 3, wobble = 0.8) {
  const r = rng(seed * 97 + 11);
  const length = Math.hypot(x2 - x1, y2 - y1) || 1;
  const steps = Math.max(2, Math.round(length / 90));
  const nx = -(y2 - y1) / length;
  const ny = (x2 - x1) / length;
  const drift = (r() < 0.5 ? -1 : 1) * (0.5 + r() * 0.5) * Math.min(bow, length * 0.03);
  const points: Point[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const ends = i === 0 || i === steps;
    const o = ends ? 0 : drift * Math.sin(t * Math.PI) + (r() - 0.5) * wobble;
    points.push([lerp(x1, x2, t) + nx * o, lerp(y1, y2, t) + ny * o]);
  }
  return smooth(points);
}

/** A loose ellipse that overshoots its own start: the loop that circles a word. */
export function handLoop(cx: number, cy: number, rx: number, ry: number, seed = 1, turns = 1.12) {
  const r = rng(seed * 131 + 7);
  const start = -2.5 + r() * 0.5;
  const n = 16;
  const k = 1 + r() * 0.04;
  const points: Point[] = [];
  for (let i = 0; i <= n * turns; i++) {
    const t = i / n;
    const a = start + t * Math.PI * 2;
    const g = lerp(0.965, 1.04 * k, t / turns);
    points.push([cx + Math.cos(a) * rx * g + (r() - 0.5) * 2, cy + Math.sin(a) * ry * g + (r() - 0.5) * 2]);
  }
  return smooth(points);
}

const SIZE: Record<string, number> = { M: 2, L: 2, Q: 4, C: 6 };

/**
 * The same path in relative commands: shorter, and exact for the whole-number
 * M, L, Q, C and Z paths of the handwriting. Call it on the server.
 */
export function relative(d: string) {
  let out = '';
  let [x, y, x0, y0] = [0, 0, 0, 0];
  let last = '';
  for (const part of d.match(/[A-Z][^A-Z]*/g) ?? []) {
    const command = part[0];
    if (command === 'Z') {
      out += 'z';
      last = 'z';
      [x, y] = [x0, y0];
      continue;
    }
    const n = (part.match(/-?\d+/g) ?? []).map(Number);
    for (let i = 0; i < n.length; i += SIZE[command]) {
      const to = n.slice(i, i + SIZE[command]);
      const by = to.map((v, k) => v - (k % 2 ? y : x));
      const name = command.toLowerCase();
      // A repeated letter can go, except m: further pairs would read as l.
      out += name !== last || name === 'm' ? name : by[0] < 0 ? '' : ' ';
      out += by.map((v, k) => (k && v >= 0 ? ` ${v}` : v)).join('');
      last = name;
      [x, y] = to.slice(-2);
      if (command === 'M') [x0, y0] = [x, y];
    }
  }
  return out;
}
