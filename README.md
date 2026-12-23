# Matheus Ferracciú Scatolin | Portfolio

Personal site of an AI engineer and researcher. Live at [scatolin.com](https://scatolin.com).

Built with Next.js 14 (App Router), TypeScript, Tailwind CSS 3 and framer-motion 12. Native scrolling only; no smooth-scroll library.

## Design

- A white page with dark "stage" panels, one accent color (`--signal`), Schibsted Grotesk for text and IBM Plex Mono for metadata.
- Drawn details in graphite pencil: the hero portrait, the handwritten name and figures, highlighter marks in the graph, and a small drawing on each paper.
- Motion is restrained: a short intro curtain that writes the name (once per session), a portrait that draws itself in the hero, heading wipes, and one scroll set piece.
- **Pencil portrait** (`components/home/PencilPortrait.tsx`): a WebGL2 drawing made stroke by stroke from `public/portrait-strokes.<hash>.bin`. `portrait-pencil.webp` is the still fallback.
- **Research papers** (`components/home/PaperFan.tsx`): a fan of papers on wide screens and a pile on small ones. Papers never change their stacking order while moving, so none passes through another. Keep it that way.
- **Graph of Work** (`components/graph/`): a pinned section that runs a small Graph-RAG pipeline on the site's own profile. Real lines from `public/llms.txt` appear, entities are highlighted, the highlights become nodes of a knowledge graph, and a question is answered by walking it, with citations to llms.txt line numbers. Phones and reduced-motion users get the same chapters as static figures.
- Everything respects `prefers-reduced-motion`.

## Content

`public/llms.txt` is the Master Profile and the single source of truth for facts. `lib/profile.ts` mirrors the facts the homepage renders. Update llms.txt first, then `lib/profile.ts`. Never invent metrics.

## Structure

```
app/
  layout.tsx            fonts, metadata, intro curtain script
  page.tsx              homepage composition
  projects/*/page.tsx   case studies (STELLAR, KernelNet, Brain MRI Pipeline)
components/
  Nav.tsx               floating nav, flips to dark over data-surface="dark"
  IntroCurtain.tsx      intro curtain that writes the name
  home/                 Hero, PencilPortrait, Proof, SelectedWork, Experience, Education,
                        Research, PaperFan, SiteFooter
  pencil/               hand-drawn marks, handwritten figures and name
  graph/                Graph of Work (data, SVG figure, scroll choreography)
  ui/                   Reveal, SectionHeading
  CaseStudy.tsx         case study building blocks
lib/
  profile.ts            facts rendered on the homepage
  motion.ts             shared easing curves and durations
  pencil.ts             seeded hand-drawn SVG paths
  portrait.ts           WebGL2 renderer for the pencil portrait
  signature.ts          the handwritten name, stroke by stroke
  handNumbers.ts        the handwritten figures in Proof
public/
  llms.txt              agent-readable Master Profile
  portrait-strokes.*    strokes of the hero portrait, named by content
  portrait-pencil.webp  its still image
  signature.svg         the finished handwritten name
  papers/               one drawing per research paper
  portrait.jpg          photo used in the social preview image
  gallery/, previews/, film/
```

## Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Production build: `npm run build && npm start`.
