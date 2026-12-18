"use client";

import { Fragment } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ReplayRow, Setup, SetupKey } from "./representation";
import { VoteDecision } from "./vote-route-badge";

type ReplayTableProps = {
  rows: ReplayRow[];
  trainingRow?: ReplayRow;
  setups: Setup[];
  active: SetupKey;
  expanded: string[];
  onToggle: (id: string) => void;
};

function MatchKey() {
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-liquid-success">
      <Check aria-hidden className="size-3.5" strokeWidth={3} /> Matched you
    </span>
  );
}

export function ReplayTable({ rows, trainingRow, setups, active, expanded, onToggle }: ReplayTableProps) {
  const cell = "flex min-w-0 items-center justify-between gap-2 px-3 py-1.5 @min-[18rem]:block @min-[18rem]:px-0.5 @min-[40rem]:table-cell @min-[40rem]:px-3 @min-[40rem]:py-3";
  const label = "text-xs font-semibold text-story-ink-2 @min-[18rem]:mb-2 @min-[18rem]:flex @min-[18rem]:min-h-8 @min-[18rem]:flex-col @min-[18rem]:justify-center @min-[18rem]:text-[0.6875rem] @min-[40rem]:hidden";
  function heading(setup: Setup) {
    return (
      <>
        <span className="hidden @min-[40rem]:inline">{setup.label}</span>
        <span className="@min-[40rem]:hidden">{setup.short}</span>
        {setup.key === active && <span className="block text-liquid-success">Active</span>}
      </>
    );
  }

  return (
    <div className="liquid-panel [overflow-wrap:anywhere]">
      <div className="flex flex-wrap justify-between gap-x-2 px-3 py-2 text-xs text-story-ink-2 @min-[40rem]:hidden">
        <span>Your choice is simulated</span>
        <MatchKey />
      </div>
      <table aria-label="Replayed votes on skipped measures"
        className="block w-full table-fixed text-center text-[0.8125rem] @min-[40rem]:table">
        <thead className="hidden @min-[40rem]:table-header-group">
          <tr className="text-xs text-story-ink-2">
            <th scope="col" className={cn("py-2 pl-3 text-left font-medium", setups.length > 3 ? "w-[28%]" : "w-1/3")}>
              <span className="block">Measure</span>
              <MatchKey />
            </th>
            <th scope="col" className="px-1 font-semibold">You<span className="block font-normal">Simulated</span></th>
            {setups.map((setup) => (
              <th key={setup.key} scope="col" className="px-1 py-2 font-semibold">{heading(setup)}</th>
            ))}
          </tr>
        </thead>
        <tbody className="block @min-[40rem]:table-row-group">
          {rows.map((row) => {
            const open = expanded.includes(row.id);
            const { question } = row;
            return (
              <Fragment key={row.id}>
                <tr data-training-example={row === trainingRow || undefined}
                  data-training={open ? "replay-detail-" + row.id : undefined}
                  className={cn("grid grid-cols-1 border-t border-story-rule pb-2 @min-[40rem]:table-row",
                  setups.length === 4 ? "@min-[18rem]:grid-cols-5"
                    : setups.length === 3 ? "@min-[18rem]:grid-cols-4" : "@min-[18rem]:grid-cols-3")}>
                  <th scope="row" className={cn("col-span-full px-3 text-left font-medium",
                    row === trainingRow && "bg-accent text-liquid-outgoing")}>
                    <button type="button" aria-expanded={open} aria-controls={open ? "replay-" + row.id : undefined}
                      data-training={"replay-" + row.id}
                      className="flex min-h-11 w-full items-center gap-1.5 py-2 text-left hover:underline"
                      onClick={() => onToggle(row.id)}>
                      <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-story-accent", open && "rotate-180")} />
                      <span>{question.title}</span>
                    </button>
                  </th>
                  <td className={cell}>
                    <span className={label}>You</span>
                    <VoteDecision compact question={question} choice={row.ownChoice} />
                  </td>
                  {setups.map((setup, index) => {
                    const result = row.outcomes[index];
                    return (
                      <td key={setup.key} className={cn(cell, result.agrees && "bg-emerald-500/10")}>
                        <span className={label}>{heading(setup)}</span>
                        <span className="relative inline-block max-w-full">
                          <VoteDecision compact question={question} choice={result.choice}
                            route={setup.kind === "representative" ? undefined : {
                              chain: result.chain,
                              representative: result.via_representative ? result.person : null,
                            }} />
                          {result.agrees && <Check aria-hidden strokeWidth={3}
                            className="absolute -bottom-1 -left-1.5 size-3.5 rounded-full bg-liquid-success p-0.5 text-white ring-1 ring-story-surface" />}
                          {result.agrees !== null && <span className="sr-only">{result.agrees ? "Matched you" : "Differed from you"}</span>}
                        </span>
                      </td>
                    );
                  })}
                </tr>
                {open && (
                  <tr id={"replay-" + row.id} data-training-end={"replay-detail-" + row.id}
                    className="block bg-story-page/60 @min-[40rem]:table-row">
                    <td colSpan={setups.length + 2} className="block px-3 py-3 text-left text-sm leading-relaxed text-story-ink-2 @min-[40rem]:table-cell @min-[40rem]:pl-9">
                      {question.wording || question.summary}
                    </td>
                  </tr>
                )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
