'use client';

import { useEffect } from 'react';

/**
 * Marks the intro as over when the homepage is left, so that coming back
 * before the script in app/layout.tsx does it cannot play the curtain again.
 */
export default function IntroSeen() {
  useEffect(
    () => () => {
      document.documentElement.dataset.intro = 'done';
    },
    []
  );
  return null;
}
