"use client";

import { useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MeasureTrace } from "@/types/delegation";
import { useAccount, type HeldDelegation } from "./account-provider";
import { categoryKey, percent, personLabel } from "./people";
import { scoreReason } from "./trace-data";

const percentage = new Intl.NumberFormat("en-US", { style: "percent", maximumFractionDigits: 2 });

export function TraceTopics({ trace, delegations, baseline }: {
  trace: MeasureTrace;
  delegations: HeldDelegation[];
  baseline?: MeasureTrace["routing"];
}) {
  const { directory } = useAccount();
  const [all, setAll] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const mine = trace.scores.filter((s) => s.held_by_viewer);
  const rows = all ? trace.scores : mine;
  const { threshold, viewer } = trace.routing;
  const matches = rows.filter((s) => s.probability !== null && s.probability >= threshold).length;
  const limit = Math.max(all ? 8 : 4, matches + 1);
  const delegates = new Map(delegations.map((item) => [categoryKey(item.category), item.delegate]));
  const explanation = all
    ? "Each person uses only their own topics. Selection labels apply to your route."
    : !viewer ? "These scores are for reference. You have no vote on this measure."
    : viewer?.abstained ? "Abstaining stops your vote here."
    : viewer?.outcome === "direct_vote" ? "Your own vote takes priority over these matches."
    : viewer?.set_aside.length ? "When two topics match and one falls inside the other, the narrower topic takes priority."
    : "After broader matches are set aside, the highest remaining score wins. An exact tie goes to the first topic on your list.";

  return (
    <section aria-label="Category matching" className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-story-serif text-2xl font-medium tracking-tight">Which categories match?</h3>
        <div role="group" aria-label="Categories to show" className="inline-flex gap-1 rounded-lg bg-muted p-1">
          {[false, true].map((showAll) => (
            <button key={String(showAll)} type="button" aria-pressed={all === showAll}
              onClick={() => { setAll(showAll); setExpanded(false); }}
              className="min-h-8 rounded-md px-3 text-xs font-medium hover:bg-background aria-pressed:bg-primary aria-pressed:text-primary-foreground">
              {showAll ? "All categories" : "My categories"} · {showAll ? trace.scores.length : mine.length}
            </button>
          ))}
        </div>
      </div>
      {!rows.length ? <p className="text-story-ink-2">You have no topic delegates. Select All categories to see Jev’s scores across the city.</p> : (
        <>
          <p className="text-[0.8125rem] leading-relaxed text-story-ink-2">
            <strong className="font-medium text-foreground">{matches} of {rows.length} meet the {percent(threshold)} threshold.</strong>{" "}
            {explanation}
          </p>
          <ul data-training="trace-topics" className="liquid-panel divide-y divide-story-rule overflow-hidden">
            {(expanded ? rows : rows.slice(0, limit)).map((score, index) => {
              const id = delegates.get(categoryKey(score.text));
              const reason = scoreReason(score, trace.routing, trace.scores);
              const chosen = reason === "Selected";
              const changed = baseline && scoreReason(score, baseline, trace.scores) !== reason;
              const cleared = score.probability !== null && score.probability >= threshold;
              return (
                <li key={score.category} data-training-end={index === matches - 1 || undefined}
                  className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 px-3 py-2.5 text-[0.8125rem] @min-[38rem]:grid-cols-[minmax(11rem,1fr)_1fr_8.25rem] @min-[38rem]:px-4",
                    chosen ? "bg-[#eaf7f2]" : changed && "bg-[var(--sand)]/30")}>
                  <div className="min-w-0 [overflow-wrap:anywhere]">
                    <div className={cn("leading-snug", (cleared || chosen) && "font-medium")}>{score.text}</div>
                    <div className="mt-0.5 text-xs text-muted-foreground">
                      {score.held_by_viewer && id && <span className="text-[#24599b]">{personLabel(directory, id)}</span>}
                      {all && (score.held_by_viewer && id ? " · " : "")}
                      {all && <>{score.holders} {score.holders === 1 ? "person" : "people"}</>}
                    </div>
                  </div>
                  <div className="order-last col-span-2 flex items-center gap-2 @min-[38rem]:order-none @min-[38rem]:col-span-1">
                    <span aria-hidden className="relative h-2 flex-1 rounded-sm bg-story-grid/70">
                      <span className={cn("block h-full rounded-sm", chosen ? "bg-liquid-success" : cleared ? "bg-[#3973ac]" : "bg-story-axis")}
                        style={{ width: percent(score.probability ?? 0, 3) }} />
                      <span className="absolute -top-1 h-4 w-px bg-foreground" style={{ left: percent(threshold, 1) }} />
                    </span>
                    <span className="w-12 text-right font-medium tabular-nums">
                      {score.probability === null ? "—" : percentage.format(score.probability)}
                    </span>
                  </div>
                  <span className={cn("inline-flex items-center justify-self-end gap-1 text-right text-xs",
                    chosen ? "font-semibold text-liquid-success" : "text-story-ink-2")}>
                    {chosen && <Check aria-hidden className="size-3.5" />}{reason}
                  </span>
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            {rows.length > limit && (
              <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
                className="inline-flex min-h-8 items-center gap-1 font-medium text-liquid-outgoing hover:underline">
                {expanded ? "Show fewer" : "Show all " + rows.length + " categories"}
                <ChevronDown aria-hidden className={cn("size-3.5", expanded && "rotate-180")} />
              </button>
            )}
            <span className="ml-auto text-muted-foreground">{trace.source === "fetched" ? "Scored by Jev just now" : "Saved Jev scores"}</span>
          </div>
        </>
      )}
    </section>
  );
}
