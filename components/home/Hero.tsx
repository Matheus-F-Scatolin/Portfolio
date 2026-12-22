import type { CSSProperties } from 'react';
import PencilPortrait from '@/components/home/PencilPortrait';

// Offsets the CSS hero choreography in app/globals.css (.rise-line, .fade-up,
// .fade-in). Everything here runs before hydration and is static under
// reduced motion.
const delay = (ms: number) => ({ ['--d' as string]: `${ms}ms` }) as CSSProperties;

// On phones the portrait comes first and takes the height the text leaves, so
// the face, the headline and the links all fit above Safari's toolbar. 22.5rem
// is the rest of that screen: nav, three headline lines, roles, links and
// gaps. The drawing is empty in its last eighth, which the headline moves into.
const phonePortrait =
  '[--w:min(100vw_-_2rem,max(11rem,(100svh_-_22.5rem)*0.92))] mx-auto mb-[calc(var(--w)*-0.12)] w-[var(--w)] md:mb-0 md:mr-0 md:w-full';

// Full height on phones. From md up the hero stops 7rem short of the
// viewport, so the top of the Proof row ("1st of 102") shows in the first
// screen.
export default function Hero() {
  return (
    <section className="relative flex min-h-[100svh] items-center pb-8 pt-[5.25rem] md:pb-16 md:pt-28 md:min-h-[calc(100dvh-7rem)]">
      <div className="mx-auto grid w-full max-w-page px-4 md:gap-10 md:grid-cols-12 md:px-8">
        <div className="md:col-span-7 md:self-center">
          {/* Three masked lines. At the headline's size, "and publish the
              research behind them." is about 16em wide and cannot sit on one
              line in seven columns, so it breaks at the phrase. The size tops
              out where "and publish the research" still fits the column. */}
          <h1 className="text-[min(8.3vw,2.75rem)] font-medium leading-[1.04] tracking-[-0.045em] text-ink md:text-[clamp(2.75rem,4.8vw,4rem)] md:leading-[1.02]">
            <span className="rise-line">
              <span className="text-balance" style={delay(80)}>
                I build AI systems
              </span>
            </span>{' '}
            <span className="rise-line text-tone">
              <span className="text-balance" style={delay(190)}>
                and publish the research
              </span>
            </span>{' '}
            <span className="rise-line text-tone">
              <span className="text-balance" style={delay(300)}>
                behind them.
              </span>
            </span>
          </h1>

          <p
            className="fade-up mt-3.5 max-w-[42ch] text-balance text-[17px] leading-[1.5] text-ink-2 md:mt-7 md:text-[19px] md:leading-[1.55]"
            style={delay(420)}
          >
            <span className="block">AI Engineer at Valor Capital Group.</span>{' '}
            <span className="block">Computer Engineering at Unicamp.</span>
          </p>

          <div className="fade-up mt-5 flex md:mt-9 items-center gap-7" style={delay(520)}>
            <a
              href="#work"
              className="inline-flex items-center rounded-full bg-ink px-6 py-3 text-[15px] font-medium text-paper transition-[background-color,transform] duration-300 ease-out active:scale-[0.98] [@media(hover:hover)_and_(pointer:fine)]:hover:bg-ink-2"
            >
              Selected work
            </a>
            <a
              href="#research"
              className="tap text-[15px] font-medium text-ink underline decoration-ink/25 decoration-1 underline-offset-[6px] transition-colors duration-300 ease-out [@media(hover:hover)_and_(pointer:fine)]:hover:decoration-ink"
            >
              Read the papers
            </a>
          </div>
        </div>

        <div className="order-first md:order-none md:col-span-5 md:col-start-8">
          {/* The width is capped from the viewport height so the portrait
              and the top 7rem of the Proof row share the first screen:
              18rem = pt-28 + pb-16 + 7rem. Never narrower than 18rem. */}
          {/* No frame: the pencil lies straight on the paper. The drawing is
              lined up with the photo it was made from (VIEW in lib/portrait). */}
          <PencilPortrait className={`relative aspect-[4/5] ${phonePortrait} md:ml-auto md:max-w-[max(18rem,calc((100dvh_-_18rem)_*_0.8))]`} />
        </div>
      </div>
    </section>
  );
}
