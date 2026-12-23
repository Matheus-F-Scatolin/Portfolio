'use client';

import { Fragment, useCallback, useEffect, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react';
import Image from 'next/image';
import { AnimatePresence, m as motion, useInView, useReducedMotion } from 'framer-motion';
import CopyBibtexButton from '@/components/home/CopyBibtexButton';
import { handLine, handLoop } from '@/lib/pencil';
import type { Paper } from '@/lib/profile';

// Longest form first, so "Scatolin, M. F." is never split as "Scatolin, M.".
const SELF = /(Scatolin, M\. F\.|Scatolin, M\.)/;

const textLink =
  'tap text-ink underline decoration-ink/25 underline-offset-[5px] transition-colors duration-300 [@media(hover:hover)_and_(pointer:fine)]:hover:decoration-ink';

export function ExternalLink({
  href,
  children,
  describedBy,
  className = '',
}: {
  href: string;
  children: ReactNode;
  describedBy?: string;
  className?: string;
}) {
  return (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-describedby={describedBy}
      className={`${textLink} ${className}`}
    >
      {children} <span aria-hidden>↗</span>
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  );
}

// "32(1), ..." and "pp. ..." continue the venue; "Submitted." starts a sentence.
function venueJoiner(details: string) {
  return /^[0-9a-z]/.test(details) ? ', ' : '. ';
}

// A long title reads as a large name and a smaller rest. The
// break falls after ":" or "?", or before " using "; the colon stays in the
// text for screen readers and search, but is not drawn.
function splitTitle(title: string): [string, string] {
  const m = title.match(/^(.*?[:?]) (.*)$/) ?? title.match(/^(.*?) (using .*)$/);
  return m ? [m[1], m[2]] : [title, ''];
}

// ---------------------------------------------------------------------------
// Poses. A card is moved with custom properties, so the server can lay out
// both hands and one media query picks: from lg up the cards are held upright,
// side by side; below that they are held sideways, so every title has its own
// full-width strip. x is a CSS length measured across the stage (cqw).
// ---------------------------------------------------------------------------
type Pose = { x: string; y: number; a: number; k: number };

const CARD = 480;
const STRIP = 43; // height of a title strip while another paper is open, small screens
const LONG = 20; // a longer name is set smaller and may take two lines
const middle = 2.5;

function uprightPose(i: number, chosen: number, raised: number, fanned: boolean): Pose {
  const x = (px: number, cqw: number) => `calc(${px.toFixed(1)}px + ${cqw.toFixed(2)}cqw)`;
  if (!fanned) return { x: x(-CARD / 2, 50 + (i - middle) * 0.3), y: 26 - i * 2, a: (i - middle) * 0.8, k: 0.68 };
  if (chosen === i) return { x: '0px', y: 0, a: 0, k: 1 };
  if (chosen >= 0) {
    // The other five close up beside the open paper.
    const j = i > chosen ? i - 1 : i;
    const t = j / 4;
    const a = (j - 2) * 3.6;
    return {
      x: x((1 - t) * 632 - t * 136 - CARD / 2, t * 100),
      y: 40 + 900 * (1 - Math.cos((a * Math.PI) / 180)) * 2 - (raised === i ? 34 : 0),
      a,
      k: 0.49,
    };
  }
  // Neighbours make room for a raised card, most on the side that covers it.
  const d = raised < 0 ? 0 : i - raised;
  const push = d > 0 ? 3 : d < 0 ? -0.8 : 0;
  const a = (i - middle) * 4.6;
  return {
    x: x(-CARD / 2, 50 + (i - middle) * 14 + push),
    y: 2100 * (1 - Math.cos((a * Math.PI) / 180)) - 14 - (d === 0 && raised >= 0 ? 44 : 0),
    a,
    k: 0.68,
  };
}

// Between lg and xl there is no room beside the open paper for a hand held
// upright, so there the other five lie one below the other.
function stackedPose(i: number, chosen: number, upright: Pose): Pose {
  if (chosen < 0 || chosen === i) return upright;
  const j = i > chosen ? i - 1 : i;
  return { x: `calc(100cqw - ${CARD - 8}px)`, y: j * 54 - 112, a: (j - 2) * 0.9, k: 0.56 };
}

// `extra` is the room that two-line names above this card take when closed.
function sidewaysPose(i: number, chosen: number, fanned: boolean, extra: number, tall: number): Pose {
  const top = -5 * STRIP - 8;
  if (!fanned) return { x: '0px', y: top + 90 + i * 8, a: (i - middle) * 0.5, k: 0.84 };
  // The open paper stays in its place in the pile; the ones over it slide down.
  if (chosen === i) return { x: '0px', y: top + i * STRIP, a: 0, k: 1 };
  if (chosen >= 0) {
    const below = i > chosen ? tall - STRIP - 6 : 0;
    return { x: '0px', y: top + i * STRIP + below, a: (i - middle) * 0.6, k: 0.84 };
  }
  return { x: '0px', y: top + 10 + i * 48 + extra, a: (i - middle) * 1.3, k: 0.84 };
}

// A closed card shows its cover: only the title, wrapped to the part that the
// next card leaves free. The full paper fades in as the card is pulled out.
// On small screens the front card has nothing over it, so it stays readable.
const fanStyle = `
.fan{display:grid;container-type:inline-size;padding-top:${5 * STRIP + 8}px}
.fan-card{grid-area:1/1;position:relative;align-self:start;justify-self:center;width:100%;max-width:${CARD}px;transform-origin:50% 0;transform:translate(var(--sx),var(--sy)) rotate(var(--sa)) scale(var(--sk));transition-property:transform}
.fan-face{opacity:0;transition:opacity .45s ease}
.fan-cover{opacity:1;transition:opacity .45s ease}
.fan-card[data-face] .fan-face{opacity:1}
.fan-card[data-face] .fan-cover{opacity:0}
.fan-cover-name{max-height:2.36em;overflow:hidden}
@media (max-width:1023.9px){
.fan{padding-bottom:26px;clip-path:inset(-90px -60px -80px);transition:clip-path .25s ease .6s}
.fan[data-tail]{clip-path:inset(-90px -60px 0);transition-delay:0s}
.fan::after{content:'';position:absolute;z-index:10;inset:auto -60px 0;height:34px;background:linear-gradient(rgb(var(--paper)/0),rgb(var(--paper)));opacity:0;pointer-events:none;transition:opacity .25s ease .6s}
.fan[data-tail]::after{opacity:1;transition-delay:0s}
.fan:not([data-chosen]) .fan-card:last-child .fan-face{opacity:1}
.fan:not([data-chosen]) .fan-card:last-child .fan-cover{opacity:0}
.fan-cover-rest,.fan-cover-drawing{display:none}
.fan[data-chosen] .fan-cover-name{clip-path:inset(0 0 calc(100% - 1.18em) 0);transition:clip-path 0s .4s}
}
@media (min-width:1024px){
.fan{padding-top:24px}
.fan-card{align-self:stretch;justify-self:start;transform-origin:50% 50%;--fit:.9;transform:translate(var(--mx),var(--my)) rotate(var(--ma)) scale(calc(var(--mk) * var(--fit)))}
.fan-card[data-open]{--fit:1}
.fan-cover{max-width:calc(14cqw / .612 - 56px)}
.fan-card:last-child .fan-cover{max-width:none}
.fan-cover-drawing{left:34px;bottom:34px;width:calc(14cqw / .612 - 72px);height:128px}
.fan-cover-name{max-height:none;overflow:visible}
.fan-cover-rest{transition:opacity .45s ease}
.fan[data-chosen] .fan-cover-rest{opacity:0}
}
@media (min-width:1024px) and (max-width:1279.9px){
.fan[data-chosen] .fan-cover-name{clip-path:inset(0 -99px calc(100% - 2.3em) 0);transition:clip-path 0s .4s}
}
@media (min-width:1280px){
.fan-card{--fit:1;transform:translate(var(--ux),var(--uy)) rotate(var(--ua)) scale(var(--uk))}
.fan-cover{max-width:calc(14cqw / .68 - 62px)}
.fan-cover-drawing{width:min(14cqw / .68 - 80px,172px);height:150px}
}
@media (prefers-reduced-motion:reduce){.fan,.fan::after,.fan-card,.fan-card *{transition:none!important}}
`;

// Without JS the papers are a plain list.
const plainList = `<style>.fan{display:block!important;padding-top:0!important}.fan-card{transform:none!important;max-width:760px!important;margin-bottom:24px;box-shadow:none!important}.fan-face{opacity:1!important}.fan-close,.fan-lift,.fan-cover{display:none!important}</style>`;

const OUT = 'cubic-bezier(.2,.6,.2,1)';
const SETTLE = 'cubic-bezier(.62,0,.12,1)';
const GLIDE = 'cubic-bezier(.45,.05,.1,1)';
const GLIDE_MS = 900;
const noSubscribe = () => () => {};

/** A pencil mark over its positioned parent, drawn when the paper has landed. */
function Mark({ kind, delay, className }: { kind: 'circle' | 'underline'; delay: number; className: string }) {
  const ref = useRef<SVGSVGElement>(null);
  const [d, setD] = useState('');
  const reduced = useReducedMotion();
  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const observer = new ResizeObserver(() => {
      const { offsetWidth: w, offsetHeight: h } = parent;
      setD(kind === 'circle' ? handLoop(w / 2, h / 2, w / 2 + 11, h / 2 + 5, 4) : handLine(-2, h, w + 2, h - 1, 3, 2, 1));
    });
    observer.observe(parent);
    return () => observer.disconnect();
  }, [kind]);
  return (
    <motion.svg
      ref={ref}
      aria-hidden
      exit={{ opacity: 0, transition: { duration: reduced ? 0 : 0.2 } }}
      className={`pointer-events-none absolute inset-0 h-full w-full overflow-visible ${className}`}
    >
      {d ? (
        <motion.path
          d={d}
          fill="none"
          stroke="currentColor"
          strokeWidth={kind === 'circle' ? 2 : 1.6}
          strokeLinecap="round"
          initial={reduced ? false : { pathLength: 0, opacity: 0 }}
          animate={{ pathLength: 1, opacity: 1 }}
          transition={{
            pathLength: { duration: kind === 'circle' ? 0.8 : 0.5, delay, ease: [0.3, 0.12, 0.6, 0.95] },
            opacity: { duration: 0.01, delay },
          }}
        />
      ) : null}
    </motion.svg>
  );
}

/** The paper's pencil drawing. Decorative: the title already names the subject. The files are already at display size, so they skip the optimizer. */
function Drawing({ id, className }: { id: string; className: string }) {
  return (
    <span aria-hidden className={`pointer-events-none select-none ${className}`}>
      <Image src={`/papers/${id}.webp`} alt="" fill unoptimized className="object-contain object-left-bottom" />
    </span>
  );
}

function PaperCard({ paper, open }: { paper: Paper; open: boolean }) {
  const titleId = `paper-${paper.id}`;
  return (
    <>
      <p className="mt-4 text-[14px] leading-[1.5] text-muted lg:text-[15px]">
        {paper.authors.split(SELF).map((part, i, parts) =>
          i % 2 === 1 ? (
            // The comma after the name stays on its line.
            <span key={i} className="whitespace-nowrap">
              <span className="relative inline-block font-medium text-ink">
                {part}
                <AnimatePresence>{open ? <Mark kind="underline" delay={1.05} className="text-ink" /> : null}</AnimatePresence>
              </span>
              {parts[i + 1].startsWith(',') ? ',' : ''}
            </span>
          ) : (
            <Fragment key={i}>{i > 0 ? part.replace(/^,/, '') : part}</Fragment>
          )
        )}{' '}
        ({paper.year}).
      </p>
      <p className="mt-3 text-[14px] leading-[1.5] text-ink-2 lg:text-[15px]">
        <em className="italic">{paper.venue}</em>
        {venueJoiner(paper.details)}
        {paper.details}
      </p>
      <div className="mt-auto flex items-end gap-3 pt-5">
        <div className="min-w-0 grow">
          <p className="flex flex-wrap items-center gap-x-7 gap-y-2 font-mono text-[13px] leading-5 text-ink">
            <span className="relative">
              {paper.role}
              <AnimatePresence>
                {open && !paper.metric ? <Mark kind="underline" delay={1.5} className="text-signal" /> : null}
              </AnimatePresence>
            </span>
            {paper.metric ? (
              <span className="relative">
                {paper.metric}
                <AnimatePresence>
                  {open ? <Mark kind="circle" delay={1.5} className="text-signal" /> : null}
                </AnimatePresence>
              </span>
            ) : null}
          </p>
          <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
            {paper.links.map((link) => (
              <ExternalLink key={link.href} href={link.href} describedBy={titleId} className="text-[14px]">
                {link.label}
              </ExternalLink>
            ))}
            <CopyBibtexButton bibtex={paper.bibtex} describedBy={titleId} />
          </div>
        </div>
        <Drawing id={paper.id} className="relative -mr-1 h-[76px] w-[76px] shrink-0 lg:h-[96px] lg:w-[96px]" />
      </div>
    </>
  );
}

/**
 * Six papers held like a hand of cards. Hover or focus raises one; choosing
 * it pulls it out and lays it open in front while the others close up.
 */
export default function PaperFan({ papers }: { papers: Paper[] }) {
  const stage = useRef<HTMLOListElement>(null);
  const titles = useRef<(HTMLButtonElement | null)[]>([]);
  const reduced = useReducedMotion();
  const entered = useInView(stage, { once: true, amount: 0.35 });
  const [chosen, setChosen] = useState(-1);
  // Height of the open paper: on small screens the papers after it lie below it.
  const [tall, setTall] = useState(0);
  const [raised, setRaised] = useState(-1);
  // `inert` would also apply without JS, so it is only added once hydrated.
  const ready = useSyncExternalStore(noSubscribe, () => true, () => false);
  // Large moves are slow and hover is quick. While a large move is on its way
  // (busy), hover waits, so nothing changes direction mid-flight.
  const [tempo, setTempo] = useState<'enter' | 'slow' | 'quick'>('enter');
  const busy = useRef(true);
  const busyTimer = useRef<number>();
  const hold = useCallback((ms: number) => {
    busy.current = true;
    window.clearTimeout(busyTimer.current);
    busyTimer.current = window.setTimeout(() => {
      busy.current = false;
    }, ms);
  }, []);

  useEffect(
    () => () => {
      window.clearTimeout(busyTimer.current);
    },
    []
  );

  useEffect(() => {
    if (entered) hold(1100);
  }, [entered, hold]);

  const raise = (i: number) => {
    if (busy.current) return;
    setTempo('quick');
    setRaised(i);
  };
  const lower = (i: number) => setRaised((r) => (r === i ? -1 : r));

  const settle = useCallback(
    (i: number) => {
      hold(GLIDE_MS);
      setTempo('slow');
      setRaised(-1);
      setChosen(i);
    },
    [hold]
  );

  // Keep the papers below the open one in place when its text wraps anew.
  useEffect(() => {
    const card = titles.current[chosen]?.closest('li');
    if (!card) return;
    const observer = new ResizeObserver(() => setTall(card.offsetHeight));
    observer.observe(card);
    return () => observer.disconnect();
  }, [chosen]);

  const choose = (i: number) => {
    settle(i);
    if (i < 0) return;
    // Bring the whole open paper on screen, clear of the nav. Its resting place
    // is where the layout puts it, whatever the transform says right now.
    const card = titles.current[i]?.closest('li');
    if (!stage.current || !card) return;
    setTall(card.offsetHeight);
    const inPile = window.innerWidth < 1024 ? sidewaysPose(i, i, true, 0, 0).y : 0;
    const top = stage.current.getBoundingClientRect().top + card.offsetTop + inPile;
    const below = top + card.offsetHeight + 16 - window.innerHeight;
    const above = top - 84;
    const by = above < 0 ? above : Math.min(Math.max(below, 0), above);
    if (by) window.scrollBy({ top: by, behavior: reduced ? 'auto' : 'smooth' });
  };

  useEffect(() => {
    if (chosen < 0) return;
    const close = () => settle(-1);
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (stage.current?.contains(document.activeElement)) titles.current[chosen]?.focus({ preventScroll: true });
      close();
    };
    const onClick = (e: MouseEvent) => {
      if (!(e.target as Element).closest?.('.fan-card')) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('click', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('click', onClick);
    };
  }, [chosen, settle]);

  const fanned = entered || (ready && !!reduced);

  return (
    <>
      <style dangerouslySetInnerHTML={{ __html: fanStyle }} />
      <noscript dangerouslySetInnerHTML={{ __html: plainList }} />
      <ol ref={stage} role="list" data-chosen={chosen >= 0 ? '' : undefined} data-tail={chosen >= 0 && chosen < papers.length - 1 ? '' : undefined} className="fan relative mt-10 md:mt-14">
        {papers.map((paper, i) => {
          const open = chosen === i;
          const u = uprightPose(i, chosen, raised, fanned);
          const extra = papers.slice(0, i).filter((p) => splitTitle(p.title)[0].length > LONG).length * 23;
          const s = sidewaysPose(i, chosen, fanned, extra, tall);
          const m = stackedPose(i, chosen, u);
          const [ms, easing] = { enter: [1500, SETTLE], slow: [GLIDE_MS, GLIDE], quick: [480, OUT] }[tempo];
          const [name, rest] = splitTitle(paper.title);
          const style = {
            '--ux': u.x,
            '--uy': `${u.y.toFixed(1)}px`,
            '--ua': `${u.a.toFixed(2)}deg`,
            '--uk': u.k,
            '--mx': m.x,
            '--my': `${m.y.toFixed(1)}px`,
            '--ma': `${m.a.toFixed(2)}deg`,
            '--mk': m.k,
            '--sx': s.x,
            '--sy': `${s.y.toFixed(1)}px`,
            '--sa': `${s.a.toFixed(2)}deg`,
            '--sk': s.k,
            // The papers never change their stacking order, so none passes through another.
            zIndex: i + 1,
            transitionDuration: `${ms}ms`,
            transitionTimingFunction: easing,
          } as CSSProperties;
          const long = name.length > LONG;
          const nameType = `font-medium tracking-[-0.03em] ${
            long
              ? 'text-[23px] leading-[1.18] lg:text-[26px] lg:leading-[1.12] xl:text-[30px]'
              : 'text-[28px] leading-[1.1] lg:text-[34px] xl:text-[40px]'
          }`;
          const restType = 'mt-2 text-[17px] font-medium leading-[1.35] tracking-[-0.012em] text-ink-2 lg:mt-3 lg:text-[20px]';
          const titleId = `paper-${paper.id}`;
          const bodyId = `${titleId}-body`;
          return (
            <li
              key={paper.id}
              data-open={open ? '' : undefined}
              data-face={open ? '' : undefined}
              style={style}
              onPointerEnter={(e) => e.pointerType === 'mouse' && !open && raise(i)}
              onPointerLeave={() => lower(i)}
              className="fan-card flex flex-col bg-white px-[22px] pb-6 pt-[18px] text-left shadow-[0_1px_2px_rgb(14_15_17/0.08),0_14px_34px_-12px_rgb(14_15_17/0.26)] lg:px-10 lg:pb-9 lg:pt-9"
            >
              <span
                aria-hidden
                className={`fan-lift pointer-events-none absolute inset-0 shadow-[0_36px_64px_-32px_rgb(14_15_17/0.3)] transition-opacity duration-700 ${open ? 'opacity-100' : raised === i ? 'opacity-60' : 'opacity-0'}`}
              />
              <svg
                aria-hidden
                viewBox="0 0 480 560"
                preserveAspectRatio="none"
                className="pointer-events-none absolute inset-0 h-full w-full overflow-visible text-ink/55"
              >
                {[
                  handLine(-1, 0, 482, 0, i * 4 + 1, 1.6, 0.8),
                  handLine(480, -2, 480, 562, i * 4 + 2, 1.6, 0.8),
                  handLine(482, 560, -2, 560, i * 4 + 3, 1.6, 0.8),
                  handLine(0, 562, 0, -1, i * 4 + 4, 1.6, 0.8),
                ].map((d) => (
                  <path key={d} d={d} fill="none" stroke="currentColor" strokeWidth={1.2} strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                ))}
              </svg>

              <h3 className="pr-7 lg:pr-6">
                <button
                  type="button"
                  id={titleId}
                  ref={(el) => {
                    titles.current[i] = el;
                  }}
                  aria-expanded={open}
                  aria-controls={bodyId}
                  onClick={() => choose(open ? -1 : i)}
                  onFocus={(e) => !open && e.currentTarget.matches(':focus-visible') && raise(i)}
                  onBlur={() => lower(i)}
                  className={`block w-full text-left text-ink ${
                    open ? '' : "after:absolute after:inset-0 after:z-10 after:content-['']"
                  } ${raised === i ? 'after:-bottom-20' : ''}`}
                >
                  <span className="fan-face block">
                    <span className={`block ${nameType} ${long ? 'lg:max-w-[11.5em]' : ''}`}>
                      {name.replace(/:$/, '')}
                      {name.endsWith(':') ? <span className="sr-only">:</span> : null}
                    </span>{' '}
                    {rest ? <span className={`block text-pretty ${restType}`}>{rest}</span> : null}
                  </span>
                </button>
                <span aria-hidden className="fan-cover pointer-events-none absolute inset-x-[22px] top-[18px] select-none text-ink lg:left-10 lg:right-10 lg:top-9">
                  <span className={`fan-cover-name block ${nameType} ${long ? 'lg:max-w-[11.5em]' : ''}`}>{name.replace(/:$/, '')}</span>
                  {rest ? <span className={`fan-cover-rest block text-pretty ${restType}`}>{rest}</span> : null}
                </span>
              </h3>
              <Drawing id={paper.id} className="fan-cover fan-cover-drawing absolute" />

              <div
                id={bodyId}
                role="group"
                aria-labelledby={titleId}
                className="fan-face flex grow flex-col"
                {...(ready && !open ? ({ inert: '' } as object) : {})}
              >
                <PaperCard paper={paper} open={open} />
              </div>

              <button
                type="button"
                aria-label="Close"
                tabIndex={open ? 0 : -1}
                aria-hidden={!open}
                onClick={() => {
                  titles.current[i]?.focus({ preventScroll: true });
                  choose(-1);
                }}
                className={`fan-close absolute right-1.5 top-1.5 grid size-11 place-items-center rounded-full text-ink transition-opacity duration-300 lg:right-3 lg:top-3 [@media(hover:hover)_and_(pointer:fine)]:hover:bg-panel ${
                  open ? 'opacity-100 delay-500' : 'pointer-events-none invisible opacity-0'
                }`}
              >
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" aria-hidden>
                  <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
                </svg>
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
