"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

export interface ContentsEntry {
  id: string;
  title: string;
}

/**
 * The essay's contents in a sticky side column, with the section being read
 * marked, as on the DeepMind Institute's essay pages. Shown from the large
 * breakpoint up; narrower screens get the list under the title block.
 */
export function EssayContents({ entries }: { entries: ContentsEntry[] }) {
  const [current, setCurrent] = React.useState<string | null>(null);

  React.useEffect(() => {
    const targets = entries
      .map((entry) => document.getElementById(entry.id))
      .filter((element): element is HTMLElement => element !== null);
    if (targets.length === 0) return;

    // The current section is the last one whose top has passed a line a
    // third of the way down the window.
    const update = () => {
      const line = window.innerHeight / 3;
      let reached: string | null = null;
      for (const target of targets) {
        if (target.getBoundingClientRect().top <= line) reached = target.id;
      }
      setCurrent(reached);
    };
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [entries]);

  return (
    <nav aria-label="Contents" className="sticky top-8">
      <p className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase">
        Contents
      </p>
      <ol className="mt-4 border-l border-story-grid">
        {entries.map((entry) => {
          const active = entry.id === current;
          return (
            <li key={entry.id}>
              <a
                href={`#${entry.id}`}
                aria-current={active ? "location" : undefined}
                className={cn(
                  "-ml-px block border-l py-1.5 pl-4 font-story-serif text-[0.9375rem] leading-snug transition-colors",
                  active
                    ? "border-story-ink text-story-ink"
                    : "border-transparent text-story-muted hover:text-story-ink"
                )}
              >
                {entry.title}
              </a>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}

/** The same list for narrow screens, folded under the title block. */
export function EssayContentsInline({ entries }: { entries: ContentsEntry[] }) {
  return (
    <details className="group/contents border-y border-story-grid py-3 lg:hidden">
      <summary className="cursor-pointer font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase select-none">
        Contents
      </summary>
      <ol className="mt-3 space-y-1.5">
        {entries.map((entry) => (
          <li key={entry.id}>
            <a href={`#${entry.id}`} className="font-story-serif text-base text-story-ink-2 hover:text-story-ink">
              {entry.title}
            </a>
          </li>
        ))}
      </ol>
    </details>
  );
}
