'use client';

import { LazyMotion, MotionConfig, domAnimation } from 'framer-motion';
import { ReactNode } from 'react';

// The site only uses animations and in-view triggers, so the `m` components get
// that part of framer-motion and not drag or layout animations. `strict` throws
// when a full `motion` component is used by mistake.
export default function MotionProvider({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
