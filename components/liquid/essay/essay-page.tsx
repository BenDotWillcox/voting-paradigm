import * as React from "react";

import { EssayContents, EssayContentsInline, type ContentsEntry } from "@/components/liquid/essay/essay-contents";
import { FigureSlot } from "@/components/liquid/essay/figures/figure-slot";
import { StoryRoot } from "@/components/story/story-layout";
import { EXPLAINER_VIDEO } from "@/lib/liquid/explainer-video";
import type { Essay, EssayBlock, EssayMeta, EssaySection } from "@/lib/liquid/essay/content";
import { storyMono } from "@/lib/story/fonts";
import { cn } from "@/lib/utils";

/** The model card, for readers who want the method. */
const MODEL_CARD_HREF =
  "https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md";

/** Serif reading text for the HTML rendered from a section file. */
const PROSE = cn(
  "font-story-serif text-[1.1875rem] leading-[1.7] text-story-ink",
  "[&_p]:my-6 [&_p]:text-pretty",
  "[&_a]:underline [&_a]:decoration-story-axis [&_a]:underline-offset-4 hover:[&_a]:decoration-story-ink",
  "[&_strong]:font-semibold [&_em]:italic",
  "[&_ul]:my-6 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-2",
  "[&_h3]:mt-10 [&_h3]:mb-2 [&_h3]:text-[1.375rem] [&_h3]:font-medium [&_h3]:leading-snug",
  "[&_blockquote]:my-6 [&_blockquote]:border-l-2 [&_blockquote]:border-story-axis [&_blockquote]:pl-5 [&_blockquote]:text-story-ink-2"
);

const LABEL = "font-story-mono text-[0.6875rem] tracking-[0.12em] uppercase";

function TitleBlock({ meta }: { meta: EssayMeta }) {
  return (
    <header className="pt-14 pb-10 sm:pt-20">
      <p className={cn(LABEL, "text-story-muted")}>Liquid democracy · Essay</p>
      <h1 className="mt-5 font-story-serif text-[2.75rem] leading-[1.05] font-normal tracking-[-0.02em] text-balance sm:text-[4rem]">
        {meta.title}
      </h1>
      <p className="mt-6 font-story-serif text-xl leading-snug text-pretty text-story-ink-2 sm:text-[1.5rem]">
        {meta.subtitle}
      </p>
      <div className={cn(LABEL, "mt-10 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-story-grid pt-4 text-story-muted")}>
        <span>By {meta.byline}</span>
        <span>{meta.date}</span>
        {EXPLAINER_VIDEO ? (
          <a href={EXPLAINER_VIDEO.src} className="text-story-ink hover:underline">
            Watch the explainer ({EXPLAINER_VIDEO.minutes} min)
          </a>
        ) : null}
        <a href={MODEL_CARD_HREF} className="text-story-ink hover:underline">
          How the model was built
        </a>
      </div>
    </header>
  );
}

function Block({ block }: { block: EssayBlock }) {
  if (block.kind === "figure") return <FigureSlot id={block.id} number={block.number} />;
  // The HTML comes from the repository's own section files (lib/liquid/essay/content.ts).
  return <div className={PROSE} dangerouslySetInnerHTML={{ __html: block.html }} />;
}

function Section({ section }: { section: EssaySection }) {
  return (
    <section id={section.id} className="scroll-mt-8" aria-labelledby={section.title ? `${section.id}-heading` : undefined}>
      {section.title ? (
        <h2
          id={`${section.id}-heading`}
          className="mt-20 font-story-serif text-[1.75rem] leading-tight font-normal tracking-[-0.01em] text-balance sm:text-[2rem]"
        >
          {section.title}
        </h2>
      ) : null}
      {section.empty ? (
        <p className="my-6 font-story-serif text-[1.1875rem] text-story-muted italic">Text to come.</p>
      ) : null}
      {section.blocks.map((block, index) => (
        <Block key={index} block={block} />
      ))}
    </section>
  );
}

/**
 * The /liquid essay: a title block, a sticky contents column, and the
 * sections from content/liquid-essay/ with their figures. The frame follows
 * the lab essays the outline names (prompts/demo-5-essay.md); Ben's design
 * pass comes later.
 */
export function EssayPage({ essay }: { essay: Essay }) {
  const entries: ContentsEntry[] = essay.sections
    .filter((section): section is EssaySection & { title: string } => section.title !== null)
    .map((section) => ({ id: section.id, title: section.title }));

  return (
    <StoryRoot className={storyMono.variable}>
      <div className="mx-auto grid max-w-6xl gap-x-16 px-5 sm:px-8 lg:grid-cols-[13rem_minmax(0,1fr)]">
        <aside className="hidden pt-20 lg:block">
          <EssayContents entries={entries} />
        </aside>
        <article className="max-w-[42rem] min-w-0">
          <TitleBlock meta={essay.meta} />
          <EssayContentsInline entries={entries} />
          {essay.sections.map((section) => (
            <Section key={section.id} section={section} />
          ))}
        </article>
      </div>
    </StoryRoot>
  );
}
