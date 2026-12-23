'use client';

import { useEffect, useRef, useState } from 'react';
import { m as motion, useInView, useReducedMotion } from 'framer-motion';
import { handLine, handLoop } from '@/lib/pencil';

type Props = {
  kind?: 'circle' | 'underline';
  seed?: number;
  padX?: number;
  padY?: number;
  /** seconds */
  delay?: number;
  duration?: number;
  className?: string;
};

/**
 * A pencil mark around (or under) its positioned parent, drawn once when the
 * parent scrolls well into view. Decorative: hidden from assistive tech.
 */
export function DrawnMark({
  kind = 'circle',
  seed = 1,
  padX = 14,
  padY = 6,
  delay = 0,
  duration = 0.9,
  className = 'text-signal',
}: Props) {
  const ref = useRef<SVGSVGElement>(null);
  const [size, setSize] = useState<[number, number] | null>(null);
  const seen = useInView(ref, { once: true, margin: '0px 0px -30% 0px' });
  const reduced = useReducedMotion();

  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => setSize([parent.offsetWidth, parent.offsetHeight]);
    const observer = new ResizeObserver(measure);
    observer.observe(parent);
    measure();
    return () => observer.disconnect();
  }, []);

  const d =
    size &&
    (kind === 'circle'
      ? handLoop(size[0] / 2, size[1] / 2, size[0] / 2 + padX, size[1] / 2 + padY, seed)
      : handLine(-2, size[1] + padY, size[0] + 3, size[1] + padY - 1.5, seed, 3, 1.2));

  return (
    <svg
      ref={ref}
      aria-hidden="true"
      className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible ${className}`}
    >
      {d && (
        <motion.path
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={2.2}
          strokeLinecap="round"
          initial={false}
          animate={{ pathLength: seen || reduced ? 1 : 0, opacity: seen || reduced ? 1 : 0 }}
          transition={reduced ? { duration: 0 } : { pathLength: { duration, delay, ease: [0.3, 0.12, 0.6, 0.95] }, opacity: { duration: 0.01, delay } }}
        />
      )}
    </svg>
  );
}
