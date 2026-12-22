import type { ReactNode } from 'react';
import { excerptLines, mentions, type ExcerptLine } from './data';
import { outline, swipe } from './marker';

// Phone version of the chapter 1 figure: the same llms.txt lines as HTML,
// wrapping naturally, with the entity mentions marked.

// The marker swipe of the drawn figure as a background. A data URI cannot read
// CSS variables, so the signal token is written out.
function swipeBackground(index: number, chars: number) {
  const s = swipe(index + 1);
  const w = chars * 7.2 + 6;
  const h = 16;
  const box = { x: 2, y: 1.2, w: w - 4, h: h - 2.4, r: 2.5 };
  const pools = outline(box, s, 1, h, 'start') + outline(box, s, 1, h, 'end');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w.toFixed(1)} ${h}" preserveAspectRatio="none" fill="#FF5A1F"><path d="${outline(box, s, 1, h)}" fill-opacity=".3"/><path d="${pools}" fill-opacity=".14"/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
}

function marked(line: ExcerptLine): ReactNode[] {
  const spans = mentions
    .filter((m) => m.line === line.line)
    .map((m) => ({ start: m.start, end: m.start + m.text.length, index: m.index }))
    .sort((a, b) => a.start - b.start);

  const out: ReactNode[] = [];
  let cursor = 0;
  for (const s of spans) {
    if (s.start > cursor) out.push(line.text.slice(cursor, s.start));
    out.push(
      <mark
        key={s.start}
        // The padding is wider than the space it takes: the swipe runs past the word.
        style={{ backgroundImage: swipeBackground(s.index, s.end - s.start) }}
        className="-mx-[2px] bg-transparent bg-[length:100%_100%] bg-no-repeat px-[3px] text-stage-ink [box-decoration-break:clone] [-webkit-box-decoration-break:clone]"
      >
        {line.text.slice(s.start, s.end)}
      </mark>
    );
    cursor = s.end;
  }
  if (cursor < line.text.length) out.push(line.text.slice(cursor));
  return out;
}

export default function Excerpt({ className = '' }: { className?: string }) {
  return (
    <figure className={className}>
      <figcaption className="sr-only">Selected lines of llms.txt with the entity mentions highlighted.</figcaption>
      <ol className="space-y-2 font-mono text-[12px] leading-[1.7] text-stage-label">
        {excerptLines.map((line) => (
          <li key={line.line} className="grid grid-cols-[2rem_minmax(0,1fr)] gap-x-3">
            <span className="text-right tabular-nums text-stage-muted">{line.line}</span>
            <span className="break-words">{marked(line)}</span>
          </li>
        ))}
      </ol>
    </figure>
  );
}
