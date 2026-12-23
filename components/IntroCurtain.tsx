import type { CSSProperties } from 'react';
import { relative } from '@/lib/pencil';
import { signature } from '@/lib/signature';

// The pen starts at once and the full stop lands before the curtain begins to
// dissolve (68% of 1.75s, see app/globals.css).
const START_MS = 60;
const WRITE_MS = 1000;

// Length of an "M x y C ..." pen path, close enough to time it.
function pathLength(d: string) {
  const n = (d.match(/-?[\d.]+/g) ?? []).map(Number);
  let length = 0;
  for (let i = 0; i + 7 < n.length; i += 6) {
    let [px, py] = [n[i], n[i + 1]];
    for (let k = 1; k <= 12; k++) {
      const t = k / 12;
      const u = 1 - t;
      const at = (o: number) =>
        u * u * u * n[i + o] + 3 * u * u * t * n[i + 2 + o] + 3 * u * t * t * n[i + 4 + o] + t * t * t * n[i + 6 + o];
      const [x, y] = [at(0), at(1)];
      length += Math.hypot(x - px, y - py);
      [px, py] = [x, y];
    }
  }
  return length;
}

const lengths = signature.words.map((w) => w.strokes.map((s) => pathLength(s.d)));
const total = lengths.flat().reduce((a, b) => a + b, 0);
// Where on that total each stroke begins, word by word.
const starts = lengths.map((word, w) =>
  word.map((_, i) => [...lengths.slice(0, w).flat(), ...word.slice(0, i)].reduce((a, b) => a + b, 0))
);
const [vx, vy, vw, vh] = signature.viewBox.split(' ').map(Number);

// White curtain that introduces the name, written by pen, then blur-dissolves
// into the page. Server-rendered; the animation is pure CSS (app/globals.css)
// and the inline script in layout.tsx hides it on repeat visits. The floor is
// an iOS-only backup that covers the page under Safari's toolbar.
// The curtain is decoration for assistive tech: the same name is real text in
// the nav.
export default function IntroCurtain() {
  return (
    <>
      <div className="intro-floor" aria-hidden="true" />
      <div className="intro-curtain" aria-hidden="true">
        <div className="px-6 text-center">
          <svg
            viewBox={signature.viewBox}
            data-pen="intro"
            className="mx-auto block h-auto w-[min(clamp(18rem,44vw,38rem),calc(100vw_-_3rem))] text-ink"
          >
            {signature.words.map((word, w) => (
              <g key={w}>
                <mask id={`intro-word-${w}`} maskUnits="userSpaceOnUse" x={vx} y={vy} width={vw} height={vh}>
                  {word.strokes.map((s, i) => {
                    const at = START_MS + (starts[w][i] / total) * WRITE_MS;
                    return (
                      <path
                        key={i}
                        d={relative(s.d)}
                        pathLength={1}
                        className="pen-stroke"
                        strokeWidth={s.w}
                        style={
                          {
                            '--at': `${Math.round(at)}ms`,
                            '--for': `${Math.round((lengths[w][i] / total) * WRITE_MS)}ms`,
                          } as CSSProperties
                        }
                      />
                    );
                  })}
                </mask>
                <path d={relative(word.outline)} fill="currentColor" mask={`url(#intro-word-${w})`} />
              </g>
            ))}
            <circle
              {...signature.dot}
              className="pen-dot fill-signal"
              style={{ '--at': `${START_MS + WRITE_MS}ms` } as CSSProperties}
            />
          </svg>
        </div>
      </div>
    </>
  );
}
