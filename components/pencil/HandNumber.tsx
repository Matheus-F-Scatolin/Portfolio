'use client';

import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { DrawnMark } from '@/components/pencil/DrawnMark';
import type { HandInk } from '@/lib/handNumbers';

type Props = {
  /** The figure as text: it keeps the layout box and is what assistive tech reads. */
  value: string;
  ink: HandInk;
  /** units per em of the ink */
  em: number;
  /** ms after the hero starts, when the figure is on screen at load */
  loadDelay?: number;
  /** ms after it scrolls into view, when it is not */
  viewDelay?: number;
  /** circle the figure in orange once it is written and well into view.
      Its box, fitted by eye to each figure: left and top in em, height in % of
      twice the line, tilt in degrees */
  loop?: { seed: number; delay: number; left: number; top: number; height: number; tilt: number };
};

const ASCENT = 740; // room above the baseline, in ink units
const HEIGHT = 800;
const BASELINE = 0.84; // of the type it replaces, in em from the top of its line
const WRITE_MS = 900;

/**
 * A handwritten figure laid exactly over the text it stands for. It writes
 * itself with CSS alone (app/globals.css, .pen-stroke), so it is complete
 * without JS and still under reduced motion. The script only holds it back
 * while it is below the fold.
 */
export default function HandNumber({ value, ink, em, loadDelay = 0, viewDelay = 0, loop }: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [phase, setPhase] = useState<'load' | 'wait' | 'write'>('load');
  const [written, setWritten] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let first = true;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          if (!first) setPhase('write');
          io.disconnect();
        } else if (first) {
          setPhase('wait');
        }
        first = false;
      },
      { threshold: 0.6 }
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // The loop waits for the ink. Under reduced motion there is nothing to wait
  // for, and strokes that ended before hydration count as finished.
  useEffect(() => {
    if (phase === 'wait') return;
    let live = true;
    const strokes = ref.current?.getAnimations({ subtree: true }) ?? [];
    Promise.all(strokes.map((a) => a.finished)).then(
      () => live && setWritten(true),
      () => {} // cancelled: the figure went back to waiting
    );
    return () => {
      live = false;
    };
  }, [phase]);

  const total = ink.strokes.reduce((sum, s) => sum + s.len, 0);
  const starts = ink.strokes.map((_, i) => ink.strokes.slice(0, i).reduce((sum, s) => sum + s.len, 0));
  const id = `hand-${value}`;

  return (
    <span className="relative inline-block">
      <span className="opacity-0">{value}</span>
      <svg
        ref={ref}
        aria-hidden="true"
        data-pen={phase}
        viewBox={`${ink.x} ${-ASCENT} ${ink.w} ${HEIGHT}`}
        className="pointer-events-none absolute max-w-none"
        style={
          {
            left: `${(ink.x / em).toFixed(3)}em`,
            top: `${(BASELINE - ASCENT / em).toFixed(3)}em`,
            width: `${(ink.w / em).toFixed(3)}em`,
            height: `${(HEIGHT / em).toFixed(3)}em`,
            '--pen-load': `${loadDelay}ms`,
            '--pen-view': `${viewDelay}ms`,
          } as CSSProperties
        }
      >
        <mask id={id} maskUnits="userSpaceOnUse" x={ink.x} y={-ASCENT} width={ink.w} height={HEIGHT}>
          {ink.strokes.map((s, i) => (
            <path
              key={i}
              d={s.d}
              pathLength={1}
              className="pen-stroke"
              strokeWidth={s.w}
              style={
                {
                  '--at': `${Math.round((starts[i] / total) * WRITE_MS)}ms`,
                  '--for': `${Math.round((s.len / total) * WRITE_MS)}ms`,
                } as CSSProperties
              }
            />
          ))}
        </mask>
        <path d={ink.ink} fill="currentColor" mask={`url(#${id})`} />
      </svg>
      {/* A little left of the figure, clear of the text beside it. Drawn at
          twice the size and halved, so a loop this small keeps a steady line. */}
      {loop && written && (
        <span
          className="absolute w-[calc(200%_+_0.36em)] [&_path]:[stroke-width:4.4]"
          style={{
            left: `${loop.left}em`,
            top: `${loop.top}em`,
            height: `${loop.height}%`,
            transformOrigin: '0 0',
            // halve, then tilt about the loop's own centre
            transform: `scale(0.5) translate(50%, 50%) rotate(${loop.tilt}deg) translate(-50%, -50%)`,
          }}
        >
          <DrawnMark seed={loop.seed} padX={0} padY={0} delay={loop.delay} duration={1.1} />
        </span>
      )}
    </span>
  );
}
