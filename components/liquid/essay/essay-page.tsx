import * as React from "react";
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpRight } from "lucide-react";

import { AppInvitation } from "./app-invitation";
import { AppLink, RestoreEssayPosition } from "./app-link";
import { EssayContents } from "@/components/liquid/essay/essay-contents";
import { LiquidMotion, MotionButton, SectionLink, TitleArtwork } from "@/components/liquid/essay/liquid-motion";
import { FigureSlot } from "@/components/liquid/essay/figures/figure-slot";
import { StoryRoot } from "@/components/story/story-layout";
import { EXPLAINER_VIDEO } from "@/lib/liquid/explainer-video";
import type { Essay, EssayBlock, EssayMeta, EssaySection } from "@/lib/liquid/essay/content";
import { storyMono } from "@/lib/story/fonts";
import { cn } from "@/lib/utils";
import styles from "./essay.module.css";

/** The model card, for readers who want the method. */
const MODEL_CARD_HREF =
  "https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md";

/** Serif reading text for the HTML rendered from a section file. */
const PROSE = cn(
  styles.prose,
  "font-story-serif text-[1.1875rem] leading-[1.7] text-story-ink sm:text-xl",
  "[&_p]:my-6 [&_p]:text-pretty",
  "[&_a]:underline [&_a]:decoration-story-axis [&_a]:underline-offset-4 hover:[&_a]:decoration-story-ink",
  "[&_strong]:font-semibold [&_em]:italic",
  "[&_ul]:my-6 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-6 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-2",
  "[&_h3]:mt-10 [&_h3]:mb-2 [&_h3]:text-[1.375rem] [&_h3]:font-medium [&_h3]:leading-snug",
  "[&_blockquote]:my-6 [&_blockquote]:border-l-2 [&_blockquote]:border-story-axis [&_blockquote]:pl-5 [&_blockquote]:text-story-ink-2"
);

function TitleBlock({ meta }: { meta: EssayMeta }) {
  // A colon in the Markdown title separates the main line from its qualifier.
  const split = meta.title.indexOf(": ");
  return (
    <header id="title" className={styles.cover}>
      <TitleArtwork />
      <div className={styles.titleBlock}>
        <p className={styles.kicker}>Research essay</p>
        <h1 className="font-story-serif" aria-label={meta.title}>
          {split < 0 ? meta.title : (
            <>
              {meta.title.slice(0, split)}
              <span className="sr-only">: </span>
              <em>{meta.title.slice(split + 2)}</em>
            </>
          )}
        </h1>
        <p className={cn(styles.subtitle, "font-story-serif")}>{meta.subtitle}</p>
        <div className={styles.credits}>
          <span>By {meta.byline}</span>
          {meta.date && <span>{meta.date}</span>}
          {EXPLAINER_VIDEO ? (
            <a href={EXPLAINER_VIDEO.src}>
              Watch the explainer ({EXPLAINER_VIDEO.minutes} min)
            </a>
          ) : null}
          <a href={MODEL_CARD_HREF}>
            How the model was built <ArrowUpRight aria-hidden size={15} />
          </a>
        </div>
        <div className={styles.begin}>
          <SectionLink sectionId="opening">
            <span>Read the research</span>
            <ArrowDown aria-hidden size={19} />
            <small>Explore the model and results.</small>
          </SectionLink>
          <AppLink>
            <span>Try liquid democracy</span>
            <ArrowRight aria-hidden size={19} />
            <small>Vote as a resident of Port Alder.</small>
          </AppLink>
        </div>
      </div>
      <MotionButton />
    </header>
  );
}

function Block({ block }: { block: EssayBlock }) {
  if (block.kind === "app") return <AppInvitation preview={block.preview} />;
  if (block.kind === "figure") return <FigureSlot id={block.id} number={block.number} />;
  // The HTML comes from the repository's own section files (lib/liquid/essay/content.ts).
  return <div className={PROSE} dangerouslySetInnerHTML={{ __html: block.html }} />;
}

function Section({ section, index }: { section: EssaySection; index: number }) {
  return (
    <section
      id={section.id}
      tabIndex={-1}
      className={styles.section}
      aria-label={section.title ? undefined : "Opening"}
      aria-labelledby={section.title ? `${section.id}-heading` : undefined}
    >
      {section.title ? (
        <h2
          id={`${section.id}-heading`}
          className="font-story-serif text-[1.75rem] leading-tight font-normal tracking-[-0.015em] text-balance sm:text-[2.125rem]"
        >
          <span aria-hidden className={styles.number}>{String(index).padStart(2, "0")}</span>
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

export function EssayPage({ essay }: { essay: Essay }) {
  const entries = essay.sections.map(({ id, title }) => ({ id, title: title ?? "Opening" }));

  return (
    <StoryRoot className={cn("liquid-theme", storyMono.variable, styles.essay)}>
      <main>
        <LiquidMotion>
          <TitleBlock meta={essay.meta} />
          <div className={styles.reader}>
            <EssayContents entries={entries} />
            <article className="min-w-0">
              {essay.sections.map((section, index) => (
                <Section key={section.id} index={index} section={section} />
              ))}
              <a className={styles.back} href="#title">
                Back to title <ArrowUp aria-hidden size={16} />
              </a>
            </article>
          </div>
          <RestoreEssayPosition />
        </LiquidMotion>
      </main>
    </StoryRoot>
  );
}
