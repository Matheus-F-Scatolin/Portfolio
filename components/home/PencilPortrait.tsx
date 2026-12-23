'use client';

import Image from 'next/image';
import { useEffect, useRef } from 'react';
import { DRAW_TIME, createPortrait, type Portrait } from '@/lib/portrait';

// Named by content (first 8 hex digits of its sha256) and cached for a year:
// new strokes need a new name.
const STROKES = '/portrait-strokes.b52ff4f3.bin';
const STILL = '/portrait-pencil.webp';
const ALT = 'Portrait of me';

/** The pencil starts just after the headline does. */
const LEAD = 150;
/** Strokes not here this long after the intro, ms: the still image steps in. */
const LATE = 1200;
/** Finger travel, px, before a touch counts as a rub and not a tap. */
const SLOP = 6;

// The same deadline as in the effect below, but in the page itself, so that it
// also holds when the scripts are slow or never load. The image is fetched
// first and then fades in whole, unless the strokes got here before it.
const lateScript = `(function(){var b=document.currentScript.parentElement;setTimeout(function(){if(b.dataset.portrait)return;var i=new Image();i.onload=function(){if(!b.dataset.portrait)b.dataset.portrait='late'};i.src='${STILL}'},parseFloat(getComputedStyle(b).getPropertyValue('--intro-delay'))*1000+${LATE})})()`;

let strokes: Promise<Uint8Array> | null = null;
const loadStrokes = () =>
  (strokes ??= fetch(STROKES)
    .then((r) => {
      if (!r.ok) throw new Error(`${STROKES}: ${r.status}`);
      return r.arrayBuffer();
    })
    .then((b) => {
      // The file holds one byte plane after another, which compresses better.
      const planes = new Uint8Array(b);
      const count = planes.length / 8;
      const rows = new Uint8Array(planes.length);
      for (let k = 0; k < 8; k++) for (let i = 0; i < count; i++) rows[i * 8 + k] = planes[k * count + i];
      return rows;
    })
    .catch((e) => {
      strokes = null;
      throw e;
    }));

/** Milliseconds until the intro curtain has gone; 0 when it is not playing. */
function introLeft() {
  if (document.documentElement.dataset.intro === 'done') return 0;
  const curtain = document.querySelector('.intro-curtain')?.getAnimations?.()[0];
  const { endTime } = curtain?.effect?.getComputedTiming() ?? {};
  if (!curtain || typeof endTime !== 'number') return 0;
  return Math.max(0, endTime - Number(curtain.currentTime ?? 0));
}

/**
 * The hero portrait, drawn stroke by stroke once the intro has gone. Rubbing
 * it (pointer over it, or a tap or sideways rub on touch) erases the graphite,
 * and the same strokes are then drawn again. The still image stands in without
 * JS, under reduced motion, with data saver on, without WebGL2 and when the
 * strokes are late
 * (.portrait-still in app/globals.css).
 */
export default function PencilPortrait({ className }: { className: string }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const box = boxRef.current;
    const canvas = canvasRef.current;
    if (!box || !canvas) return;

    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
    const show = (mode: 'live' | 'still') => {
      box.dataset.portrait = mode;
    };

    let gone = false;
    let portrait: Portrait | null = null;
    let data: Uint8Array | null = null;
    let frame = 0;
    let last = 0;
    let wait = 0;
    let late = 0;
    let time = 0; // of the first drawing, ms
    let begun = false;
    let visible = false;
    let healing = false;
    let path: [number, number][] = []; // rubbed since the last frame, in fractions of the box
    let from: [number, number] | null = null; // where the rub got to

    const tick = (now: number) => {
      frame = 0;
      if (!portrait) return;
      const dt = last ? now - last : 0;
      last = now;
      if (time < DRAW_TIME) {
        time += dt;
        portrait.draw(time);
      } else {
        for (const to of path) {
          const [x, y] = from ?? to;
          portrait.erase(x, y, to[0], to[1]);
          from = to;
          healing = true;
        }
        path = [];
        if (healing) healing = portrait.heal(dt / 1000);
      }
      if (time < DRAW_TIME || healing) wake();
      else last = 0;
    };
    const wake = () => {
      if (!frame && portrait && begun && visible && !document.hidden) frame = requestAnimationFrame(tick);
    };
    const rest = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      last = 0;
    };

    /* ---- drawing ---- */
    const fit = () => {
      if (portrait && box.clientWidth) portrait.resize(box.clientWidth, Math.min(2, devicePixelRatio || 1));
    };
    const setUp = () => {
      portrait = data && createPortrait(canvas, data);
      if (!portrait) return show('still');
      fit();
      if (time > 0) portrait.draw(time);
      show('live');
      wake();
    };
    const start = async () => {
      if (data || saveData || reduced.matches) return saveData ? show('still') : undefined;
      try {
        const loaded = await loadStrokes();
        // Behind a still image that is already up, the drawing is ready whole.
        if (box.dataset.portrait === 'late') {
          await Promise.allSettled(box.getAnimations({ subtree: true }).map((a) => a.finished));
          time = DRAW_TIME;
        }
        if (gone || data) return;
        data = loaded;
      } catch {
        return gone ? undefined : show('still');
      }
      clearTimeout(late);
      setUp();
      wait = window.setTimeout(
        () => {
          begun = true;
          wake();
        },
        time ? 0 : introLeft() + LEAD,
      );
    };

    /* ---- rubbing ---- */
    let touch: { id: number; x: number; y: number; rubbing: boolean } | null = null;
    const ready = () => portrait && begun && time >= DRAW_TIME && !reduced.matches;
    const rub = (points: { clientX: number; clientY: number }[]) => {
      if (!ready()) return;
      const r = box.getBoundingClientRect();
      for (const p of points) path.push([(p.clientX - r.left) / r.width, (p.clientY - r.top) / r.height]);
      wake();
    };
    const lift = () => {
      from = null;
      touch = null;
    };
    const down = (e: PointerEvent) => {
      if (e.pointerType !== 'touch' || !e.isPrimary) return;
      from = null;
      touch = { id: e.pointerId, x: e.clientX, y: e.clientY, rubbing: false };
    };
    const move = (e: PointerEvent) => {
      if (e.pointerType === 'touch') {
        if (touch?.id !== e.pointerId) return;
        // Down or up is the page scrolling: only a sideways start is a rub.
        const [dx, dy] = [Math.abs(e.clientX - touch.x), Math.abs(e.clientY - touch.y)];
        if (!touch.rubbing && (dx < SLOP || dx < dy)) return;
        touch.rubbing = true;
      }
      rub([e]);
    };
    const up = (e: PointerEvent) => {
      if (touch?.id !== e.pointerId) return;
      if (!touch.rubbing && Math.hypot(e.clientX - touch.x, e.clientY - touch.y) < SLOP) {
        // A tap rubs once across and back.
        const w = box.clientWidth;
        const { clientX: x, clientY: y } = e;
        rub([
          { clientX: x - w * 0.04, clientY: y + w * 0.015 },
          { clientX: x + w * 0.045, clientY: y - w * 0.02 },
        ]);
      }
      touch = null;
    };

    /* ---- the page around it ---- */
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      if (visible) wake();
      else rest();
    });
    const sized = new ResizeObserver(fit);
    const hidden = () => (document.hidden ? rest() : wake());
    const lost = (e: Event) => {
      e.preventDefault();
      rest();
      portrait = null;
      healing = false;
      path = [];
      if (time > 0) time = DRAW_TIME;
      show('still');
    };
    const onReduced = () => {
      if (!reduced.matches) return void start();
      // The style sheet shows the still image; come back to a whole drawing.
      time = DRAW_TIME;
      path = [];
      wake();
    };

    seen.observe(box);
    sized.observe(box);
    box.addEventListener('pointerdown', down);
    box.addEventListener('pointermove', move);
    box.addEventListener('pointerup', up);
    box.addEventListener('pointercancel', lift);
    box.addEventListener('pointerleave', lift);
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', setUp);
    document.addEventListener('visibilitychange', hidden);
    reduced.addEventListener('change', onReduced);
    late = window.setTimeout(() => {
      if (box.dataset.portrait) return;
      const still = new window.Image();
      still.onload = () => {
        if (!gone && !box.dataset.portrait) box.dataset.portrait = 'late';
      };
      still.src = STILL;
    }, introLeft() + LATE);
    start();

    return () => {
      gone = true;
      clearTimeout(late);
      clearTimeout(wait);
      rest();
      seen.disconnect();
      sized.disconnect();
      box.removeEventListener('pointerdown', down);
      box.removeEventListener('pointermove', move);
      box.removeEventListener('pointerup', up);
      box.removeEventListener('pointercancel', lift);
      box.removeEventListener('pointerleave', lift);
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', setUp);
      document.removeEventListener('visibilitychange', hidden);
      reduced.removeEventListener('change', onReduced);
      portrait?.dispose();
      portrait = null;
    };
  }, []);

  return (
    <div ref={boxRef} role="img" aria-label={ALT} className={`portrait ${className}`} suppressHydrationWarning>
      <script dangerouslySetInnerHTML={{ __html: lateScript }} />
      <link
        rel="preload"
        as="fetch"
        href={STROKES}
        crossOrigin="anonymous"
        media="(prefers-reduced-motion: no-preference)"
      />
      <link rel="preload" as="image" href={STILL} media="(prefers-reduced-motion: reduce)" />
      <noscript>
        <style>{'.portrait-still{display:block!important}'}</style>
      </noscript>
      <Image src={STILL} alt={ALT} fill unoptimized loading="lazy" className="portrait-still" />
      <canvas ref={canvasRef} aria-hidden="true" className="absolute inset-0 h-full w-full" />
    </div>
  );
}
