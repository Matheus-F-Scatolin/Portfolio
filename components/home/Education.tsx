'use client';

import Image from 'next/image';
import { AnimatePresence, m as motion, useInView, useReducedMotion, useScroll, useTransform, type MotionValue } from 'framer-motion';
import { Fragment, useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import SectionHeading from '@/components/ui/SectionHeading';
import { educationStory, schools, type School } from '@/lib/profile';
import { duration, ease } from '@/lib/motion';

type SchoolId = School['id'];

const byId = new Map(schools.map((school) => [school.id, school]));
const indexOrder: SchoolId[] = ['unicamp', 'ie', 'canada', 'ilimit'];

// Every word of the paragraph gets its own slice of the scroll. Words keep the
// space around them, so the text wraps exactly as plain text would. A school
// name is a button, which wraps as one box, so punctuation right after it
// (", with") is pulled next to it and kept on its line.
const punctuation = /^[,.;:]/;
const segments = (() => {
  let n = 0;
  const toWords = (text: string) => (text.match(/\s*\S+\s*/g) ?? []).map((word) => ({ word, i: n++ }));
  const out = educationStory.map((segment, s) => {
    const text = educationStory[s - 1]?.school ? segment.text.replace(punctuation, '') : segment.text;
    const words = toWords(text);
    const glued = segment.school ? educationStory[s + 1]?.text.match(punctuation)?.[0] : undefined;
    // The glued mark fades with the last word of the name.
    return { ...segment, words, after: glued ? { word: glued, i: words[words.length - 1].i } : null };
  });
  return { out, total: n };
})();

// The paragraph as pieces that never break across lines: single words, and
// school names with their punctuation. A phone photo opens between two of them.
type Piece = { at: number; word: string; i: number } | { at: number; segment: (typeof segments.out)[number] };
const pieces: Piece[] = segments.out
  .flatMap<{ word: string; i: number } | { segment: (typeof segments.out)[number] }>((segment) =>
    segment.school ? [{ segment }] : segment.words
  )
  .map((piece, at) => ({ ...piece, at }));

// Each word fades from 45% to full ink as the paragraph crosses the screen.
// Opacity only, so it stays on the compositor. 45% ink on paper still clears
// 3:1 at this size if someone stops mid-way. The spans carry data-reveal, so
// reduced motion and no-JS show the finished paragraph (globals.css and the
// noscript style in layout.tsx).
function Word({ progress, i, children }: { progress: MotionValue<number>; i: number; children: ReactNode }) {
  const span = 0.12;
  const start = (i / segments.total) * (1 - span);
  const opacity = useTransform(progress, [start, start + span], [0.45, 1]);
  return (
    <motion.span data-reveal="" style={{ opacity }}>
      {children}
    </motion.span>
  );
}

const wide = () => window.matchMedia('(min-width: 768px)').matches;
const finePointer = () => window.matchMedia('(hover: hover) and (pointer: fine)').matches;

function SchoolCard({ school, onClose }: { school: School; onClose: () => void }) {
  return (
    <div className="relative">
      {school.photo ? (
        <div className="relative h-[15.5rem] overflow-hidden rounded-[16px] bg-panel md:h-[13.75rem]">
          <Image
            src={school.photo.src}
            alt={school.photo.alt}
            fill
            unoptimized
            loading="eager"
            className="object-cover"
            style={school.photo.position ? { objectPosition: school.photo.position } : undefined}
          />
        </div>
      ) : null}
      <button
        type="button"
        onClick={onClose}
        aria-label={`Close ${school.short} details`}
        className="absolute right-2 top-2 grid size-11 place-items-center rounded-full bg-paper/90 text-ink backdrop-blur transition-colors duration-300 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-panel"
      >
        <svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
          <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
        </svg>
      </button>
      <div className={`px-1.5 pb-1 pt-3.5 md:px-2 ${school.photo ? '' : 'pr-14'}`}>
        <p className="font-mono text-[12px] leading-[18px] text-muted md:text-[13px]">
          {school.dates} · {school.place}
        </p>
        <p className="mt-2 text-[17px] font-medium leading-[1.35] tracking-[-0.01em] text-ink">{school.name}</p>
        <p className="mt-0.5 text-[15px] leading-[1.5] text-ink-2">{school.program}</p>
        <p className="mt-2.5 font-mono text-[12px] leading-[18px] text-ink-2 md:text-[13px]">{school.detail}</p>
      </div>
    </div>
  );
}

// On phones the lines of the paragraph part and the photo opens between them,
// right under the name that was tapped.
function PhotoSlot({ school, onClose }: { school: School; onClose: () => void }) {
  const reduce = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  // If the photo would end below the screen, bring it up, but never so far
  // that the tapped line goes under the nav.
  useEffect(() => {
    const slot = ref.current;
    if (!slot) return;
    const top = slot.getBoundingClientRect().top;
    const height = slot.firstElementChild!.getBoundingClientRect().height;
    const by = Math.min(top + height + 16 - window.innerHeight, top - 128);
    if (by > 0) window.scrollBy({ top: by, behavior: reduce ? 'auto' : 'smooth' });
  }, [reduce]);

  return (
    <motion.div
      ref={ref}
      id={`education-photo-${school.id}`}
      role="region"
      aria-label={school.name}
      initial={{ height: 0, opacity: 0 }}
      animate={{ height: 'auto', opacity: 1 }}
      exit={{ height: 0, opacity: 0 }}
      transition={{ duration: reduce ? 0 : duration.reveal, ease: ease.out }}
      className="overflow-hidden tracking-normal md:hidden"
    >
      <div className="pb-5 pt-3">
        <SchoolCard school={school} onClose={onClose} />
      </div>
    </motion.div>
  );
}

// One first-person paragraph instead of a list. School names are buttons that
// open a card with that school's details: on click anywhere, and on hover with
// a mouse. From md up the card floats under the name. On phones it opens inside
// the paragraph (PhotoSlot), and several can be open, so opening one never
// moves the line under the finger. The index row under it keeps the facts skimmable.
export default function Education() {
  const wrapRef = useRef<HTMLDivElement>(null);
  const textRef = useRef<HTMLDivElement>(null);
  const buttons = useRef(new Map<SchoolId, HTMLButtonElement>());
  const closeTimer = useRef<number>();
  const [open, setOpen] = useState<{ id: SchoolId; pinned: boolean } | null>(null);
  const openRef = useRef(open);
  const [anchor, setAnchor] = useState({ left: 0, top: 0 });

  // Phones: which photos are open, and the piece each one follows.
  const pieceEls = useRef<(HTMLElement | null)[]>([]);
  const [slots, setSlots] = useState<Partial<Record<SchoolId, { after: number; open: boolean }>>>({});
  const near = useInView(wrapRef, { once: true, margin: '600px 0px' });

  useEffect(() => {
    openRef.current = open;
  }, [open]);

  // The photos are ready before anyone taps a name.
  useEffect(() => {
    if (!near) return;
    for (const { photo } of schools) if (photo) new window.Image().src = photo.src;
  }, [near]);

  // The last piece on the line where a school's name ends.
  const lineEnd = useCallback((id: SchoolId) => {
    const at = pieces.findIndex((piece) => 'segment' in piece && piece.segment.school === id);
    const line = pieceEls.current[at]!.getBoundingClientRect().bottom;
    let last = at;
    while (last + 1 < pieces.length) {
      const next = pieceEls.current[last + 1]!.getBoundingClientRect();
      if (next.top + next.height / 2 > line) break;
      last++;
    }
    return last;
  }, []);

  const toggleSlot = (id: SchoolId) =>
    setSlots((now) => ({
      ...now,
      [id]: now[id]?.open ? { ...now[id], open: false } : { after: lineEnd(id), open: true },
    }));

  // The lines break elsewhere at another width, so close the photos.
  useLayoutEffect(() => {
    let width = window.innerWidth;
    const onResize = () => {
      if (window.innerWidth === width) return;
      width = window.innerWidth;
      setSlots({});
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const { scrollYProgress } = useScroll({ target: textRef, offset: ['start 0.85', 'end 0.55'] });

  const place = useCallback((id: SchoolId) => {
    const button = buttons.current.get(id);
    const wrap = wrapRef.current;
    if (!button || !wrap) return;
    const b = button.getBoundingClientRect();
    const w = wrap.getBoundingClientRect();
    const cardWidth = 340;
    setAnchor({
      left: Math.max(0, Math.min(b.left - w.left - 16, w.width - cardWidth)),
      top: b.bottom - w.top + 14,
    });
  }, []);

  const show = useCallback(
    (id: SchoolId, pinned: boolean) => {
      window.clearTimeout(closeTimer.current);
      place(id);
      setOpen((current) => (current?.pinned && !pinned ? current : { id, pinned }));
    },
    [place]
  );

  const close = useCallback((refocus = false) => {
    window.clearTimeout(closeTimer.current);
    if (refocus && openRef.current) buttons.current.get(openRef.current.id)?.focus();
    setOpen(null);
  }, []);

  const closeSoon = () => {
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(() => setOpen((current) => (current?.pinned ? current : null)), 180);
  };

  // Escape closes; a click outside closes a pinned card; a resize re-anchors.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') close(true);
    };
    const onDown = (e: PointerEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) close();
    };
    const onResize = () => place(open.id);
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
      window.removeEventListener('resize', onResize);
    };
  }, [open, close, place]);

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  const current = open ? byId.get(open.id) : undefined;

  return (
    <section id="education" aria-labelledby="education-title" className="pb-24 pt-8 md:pb-32 md:pt-16">
      <div className="mx-auto w-full max-w-page px-4 md:px-8">
        <SectionHeading id="education-title" lead="Education." />

        <div ref={wrapRef} className="relative mt-8 md:mt-12">
          {/* A div, since the photos open inside it on phones. */}
          <div
            ref={textRef}
            className="max-w-[1100px] text-[26px] font-medium leading-[1.25] tracking-[-0.02em] text-ink md:text-pretty md:text-[clamp(2rem,3vw,2.5rem)] md:leading-[1.22] md:tracking-[-0.025em]"
          >
            {pieces.map((piece) => {
              const setEl = (el: HTMLElement | null) => {
                pieceEls.current[piece.at] = el;
              };
              const photos = schools.map((school) => {
                const slot = slots[school.id];
                if (slot?.after !== piece.at) return null;
                return (
                  <AnimatePresence key={school.id}>
                    {slot.open ? (
                      <PhotoSlot
                        school={school}
                        onClose={() => {
                          buttons.current.get(school.id)?.focus({ preventScroll: true });
                          toggleSlot(school.id);
                        }}
                      />
                    ) : null}
                  </AnimatePresence>
                );
              });
              if ('word' in piece) {
                return (
                  <Fragment key={piece.at}>
                    <span ref={setEl}>
                      <Word progress={scrollYProgress} i={piece.i}>
                        {piece.word}
                      </Word>
                    </span>
                    {photos}
                  </Fragment>
                );
              }
              const { segment } = piece;
              const id = segment.school!;
              const floating = open?.id === id;
              const inline = Boolean(slots[id]?.open);
              const expanded = floating || inline;
              return (
                <Fragment key={piece.at}>
                  <span ref={setEl} className="whitespace-nowrap">
                    <button
                      type="button"
                      ref={(el) => {
                        if (el) buttons.current.set(id, el);
                      }}
                      aria-expanded={expanded}
                      aria-controls={floating ? 'education-card' : inline ? `education-photo-${id}` : undefined}
                      onClick={() => {
                        if (!wide()) toggleSlot(id);
                        else if (floating && open?.pinned) close();
                        else show(id, true);
                      }}
                      onMouseEnter={() => finePointer() && wide() && show(id, false)}
                      onMouseLeave={() => finePointer() && wide() && closeSoon()}
                      className={`inline cursor-pointer whitespace-normal text-left underline decoration-[1.5px] underline-offset-[6px] transition-[text-decoration-color] duration-300 md:decoration-2 md:underline-offset-8 ${
                        expanded ? 'decoration-ink' : 'decoration-ink/45 md:decoration-ink/25 [@media(hover:hover)_and_(pointer:fine)]:hover:decoration-ink'
                      }`}
                    >
                      {segment.words.map(({ word, i }) => (
                        <Word key={i} progress={scrollYProgress} i={i}>
                          {word}
                        </Word>
                      ))}
                    </button>
                    {segment.after ? (
                      <Word progress={scrollYProgress} i={segment.after.i}>
                        {segment.after.word}
                      </Word>
                    ) : null}
                  </span>
                  {photos}
                </Fragment>
              );
            })}
          </div>

          <AnimatePresence>
            {current ? (
              <motion.div
                key={current.id}
                id="education-card"
                role="region"
                aria-label={current.name}
                onMouseEnter={() => window.clearTimeout(closeTimer.current)}
                onMouseLeave={() => finePointer() && closeSoon()}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: duration.ui, ease: ease.out }}
                style={{ ['--x' as string]: `${anchor.left}px`, ['--y' as string]: `${anchor.top}px` }}
                className="absolute left-[var(--x)] top-[var(--y)] z-10 hidden w-[340px] rounded-surface border border-line bg-white p-3 shadow-[0_28px_56px_-28px_rgb(14_15_17/0.35)] md:block"
              >
                <SchoolCard school={current} onClose={() => close(true)} />
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        <ul role="list" className="mt-10 border-t border-line md:mt-20 md:grid md:grid-cols-4 md:gap-x-8 md:pt-5">
          {indexOrder.map((id) => {
            const school = byId.get(id)!;
            return (
              <li
                key={id}
                className="flex items-baseline justify-between gap-3 border-b border-line py-4 md:block md:border-0 md:py-0"
              >
                <p className="text-[15px] font-medium leading-[1.5] text-ink">{school.short}</p>
                <p className="font-mono text-[12px] leading-[18px] text-muted md:mt-1 md:text-[13px]">
                  {school.years} · {school.place.split(',')[0]}
                </p>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
