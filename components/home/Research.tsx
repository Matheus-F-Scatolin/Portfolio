'use client';

import Reveal from '@/components/ui/Reveal';
import SectionHeading from '@/components/ui/SectionHeading';
import PaperFan, { ExternalLink } from '@/components/home/PaperFan';
import { links, papers } from '@/lib/profile';

export default function Research() {
  return (
    <section id="research" aria-labelledby="research-title" className="py-24 md:py-32">
      <div className="mx-auto w-full max-w-page px-4 md:px-8">
        <SectionHeading
          id="research-title"
          lead="Research."
          tail="Six papers, from LLM systems and benchmarks to medical imaging."
        />

        <PaperFan papers={papers} />

        <Reveal className="mt-16 space-y-3 text-[15px] leading-[1.6] text-muted">
          <p className="flex flex-wrap items-baseline gap-x-5 gap-y-1">
            <span>Profiles:</span>
            <ExternalLink href={links.scholar}>Google Scholar</ExternalLink>
            <ExternalLink href={links.researchgate}>ResearchGate</ExternalLink>
            <ExternalLink href={links.orcid}>ORCID</ExternalLink>
          </p>
          <p>
            Additional research: automatic knowledge graph generation and Graph-RAG at Instituto
            Kunumi (2025-2026).
          </p>
        </Reveal>
      </div>
    </section>
  );
}
