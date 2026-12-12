import * as React from "react";

import { DataTable, type DataTableProps } from "@/components/story/story-figure";
import { ESSAY_FIGURES, type EssayFigureId, type EssayFigureKind } from "@/lib/liquid/essay/figures";

const KIND_LABEL: Record<EssayFigureKind, string> = {
  static: "Chart",
  interactive: "Interactive",
  diagram: "Diagram",
};

/**
 * A numbered essay figure: the panel, then "Figure N." and its caption
 * underneath, as in the DeepMind Institute's essays. Every built figure
 * passes its data table, one click away under the caption.
 */
export function EssayFigure({
  number,
  caption,
  table,
  method,
  children,
}: {
  number: number;
  caption: React.ReactNode;
  table?: DataTableProps;
  method?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <figure className="my-12" id={`figure-${number}`}>
      <div className="rounded-lg bg-story-surface p-5 ring-1 ring-story-rule sm:p-7">{children}</div>
      <figcaption className="mt-4 font-story-serif text-[1.0625rem] leading-relaxed text-story-ink-2">
        <span className="font-medium text-story-ink">Figure {number}.</span> {caption}
      </figcaption>
      {table ? (
        <details className="group/table mt-2">
          <summary className="cursor-pointer font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase select-none hover:text-story-ink">
            <span className="group-open/table:hidden">View data</span>
            <span className="hidden group-open/table:inline">Hide data</span>
          </summary>
          <DataTable {...table} />
        </details>
      ) : null}
      {method ? (
        <details className="mt-2">
          <summary className="cursor-pointer font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase select-none hover:text-story-ink">
            How this figure works
          </summary>
          <div className="mt-3 space-y-2 text-sm leading-relaxed text-story-ink-2">{method}</div>
        </details>
      ) : null}
    </figure>
  );
}

/** A figure that isn't built yet: its plan, in the slot it will fill. */
export function PlannedFigure({ id, number }: { id: EssayFigureId; number: number }) {
  const figure = ESSAY_FIGURES[id];
  return (
    <EssayFigure number={number} caption={figure.caption}>
      <div className="flex min-h-56 flex-col justify-between gap-6 rounded-md border border-dashed border-story-axis p-5">
        <div className="flex items-baseline justify-between gap-4">
          <p className="text-base font-semibold text-story-ink">{figure.title}</p>
          <p className="shrink-0 font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase">
            {KIND_LABEL[figure.kind]} · to come
          </p>
        </div>
        <p className="max-w-prose text-sm leading-relaxed text-story-ink-2">{figure.plan}</p>
        <p className="text-xs text-story-muted">{figure.data ? `Data: ${figure.data}` : "A drawing; no data."}</p>
      </div>
    </EssayFigure>
  );
}
