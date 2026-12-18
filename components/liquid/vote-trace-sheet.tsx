"use client";

import { useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, Check } from "lucide-react";
import { useBallotTrace } from "./use-ballot-trace";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { DelegationQuestion, MeasureTrace } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink } from "./app-link";
import { AppSheet } from "./app-window";
import { choiceLabel } from "./ballots";
import { percent, personLabel } from "./people";
import { ballotFilter } from "./votes";

type Props = {
  question: DelegationQuestion;
  onClose: () => void;
};

/** A read-only trace of one measure at the account's actual threshold. */
export function VoteTraceSheet({ question, onClose }: Props) {
  const { trace, error, retry } = useBallotTrace(question.id);
  const pathname = usePathname();
  const search = useSearchParams();
  const explore = new URLSearchParams({ question: question.id });
  if (pathname === "/liquid/votes") {
    explore.set("at", question.id);
    explore.set("show", ballotFilter(search.get("show")));
  } else if (pathname === "/liquid/hub") {
    explore.set("from", "delegates");
    explore.set("at", question.id);
    const open = search.get("open");
    if (open) explore.set("open", open);
  }

  return (
    <AppSheet open onClose={onClose}>
      <div className="space-y-5 text-sm">
        <header className="space-y-2">
          <button type="button" onClick={onClose} className="inline-flex min-h-7 items-center gap-1.5 text-story-accent hover:underline">
            <ArrowLeft className="size-4" aria-hidden /> Back
          </button>
          <SheetTitle className="leading-tight">{question.title}</SheetTitle>
          <SheetDescription>
            {trace?.question.open === false
              ? "Replay with today’s delegations, as if you skipped this vote. The closed result stays the same."
              : "How your vote would count if voting closed now."}
          </SheetDescription>
        </header>
        {error ? (
          <p role="alert">{error}{" "}
            <button type="button" className="text-story-accent underline" onClick={retry}>Try again</button>
          </p>
        ) : !trace ? (
          <p role="status" className="text-muted-foreground">Following your vote…</p>
        ) : (
          <>
            <PersonalRoute trace={trace} question={question} />
            {!trace.viewer_proxy && <MyScores trace={trace} />}
            <BallotSources trace={trace} />
          </>
        )}
        <AppLink
          href={`/liquid/trace?${explore}`}
          className="flex min-h-11 items-center justify-between rounded-md border border-story-axis px-3 font-medium text-story-accent hover:bg-accent"
        >
          Explore vote tracing <ArrowRight className="size-4" aria-hidden />
        </AppLink>
      </div>
    </AppSheet>
  );
}

function PersonalRoute({ trace, question }: { trace: MeasureTrace; question: DelegationQuestion }) {
  const { directory } = useAccount();
  const { viewer } = trace.routing;
  if (!viewer) return <p>This question is outside your district. You have no personal vote on it.</p>;
  if (viewer.abstained) return <p>You abstained. Nobody can cast a ballot for you on this question.</p>;

  const { representative, chain, resolver, kept_because, choice } = viewer;
  const name = (id: string) => id === directory.viewer ? "You" : personLabel(directory, id);
  const yours = directory.viewer === resolver;
  const path = representative ? [...chain, representative] : chain;
  const reason = {
    direct_vote: yours
      ? "You voted directly. Your own ballot takes priority."
      : `${name(resolver)} was the first person in your chain to vote.`,
    loop: "Nobody in the loop voted.",
    no_delegations: `${name(resolver)} ${yours ? "have" : "has"} no ${trace.viewer_proxy ? "proxy" : "topic delegate"} to pass the vote to.`,
    none_available: `None of ${yours ? "your" : name(resolver) + "’s"} categories met the threshold.`,
    router_unavailable: `A missing score prevented ${yours ? "you" : name(resolver)} from passing this vote on.`,
  }[kept_because];

  return (
    <section className="space-y-2 rounded-lg border border-story-rule bg-[var(--ice)]/25 p-4">
      <h3 className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <span className="liquid-label">Your vote</span>
        <span className="text-base font-semibold">{choice ? choiceLabel(question, choice) : "Uncast"}</span>
      </h3>
      {path.length > 1 && <p className="font-medium">{path.map(name).join(" → ")}</p>}
      <p className="leading-relaxed text-story-ink-2">
        {reason}{" "}
        {representative && (choice
          ? "Your district representative’s ballot counts for you."
          : "Your district representative also skipped this vote.")}
        {trace.viewer_proxy && " Personal proxies bypass category matching."}
      </p>
    </section>
  );
}

function MyScores({ trace }: { trace: MeasureTrace }) {
  const [expanded, setExpanded] = useState(false);
  const { threshold, viewer } = trace.routing;
  const scores = trace.scores.filter((row) => row.held_by_viewer);
  if (!scores.length || !viewer) return null;
  const routed = viewer.outcome === "delegated" && !viewer.abstained;
  const matches = scores.filter((row) => row.probability !== null && row.probability >= threshold);
  const limit = Math.max(3, matches.length);
  const visible = expanded ? scores : scores.slice(0, limit);

  return (
    <section className="space-y-2">
      <h3 className="font-semibold">Your categories</h3>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Jev scores each topic against this measure. The threshold is {percent(threshold)}.
        {routed && viewer.set_aside.length > 0 && " A narrower match takes priority even if a broader topic scores higher."}
        {(viewer.abstained || viewer.outcome === "direct_vote") && " Your decision overrides these scores."}
      </p>
      <ul className="divide-y divide-story-rule">
        {visible.map((row) => {
          const selected = routed && row.text === viewer.category;
          const broader = routed && viewer.set_aside.includes(row.text);
          return (
            <li key={row.category} className={cn("flex items-center justify-between gap-3 py-2", selected && "font-medium text-liquid-success")}>
              <span>
                {row.text}
                {broader && <span className="block text-xs text-muted-foreground">Set aside for a narrower match</span>}
              </span>
              <span className="inline-flex shrink-0 items-center gap-1 font-mono text-xs">
                {selected && <><Check className="size-4" aria-hidden /><span className="sr-only">Selected</span></>}
                {row.probability === null ? "No score" : percent(row.probability)}
              </span>
            </li>
          );
        })}
      </ul>
      {scores.length > limit && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="text-story-accent hover:underline">
          {expanded ? "Show fewer" : `Show all ${scores.length} categories`}
        </button>
      )}
    </section>
  );
}

function BallotSources({ trace }: { trace: MeasureTrace }) {
  const { outcomes } = trace.routing;
  if (!outcomes) return null;
  const rows = [
    ["Own ballot", outcomes.direct],
    [trace.viewer_proxy ? "Proxy" : "Delegate", outcomes.delegate],
    ["District representative", outcomes.representative],
    ["Uncast", outcomes.uncast],
  ] as const;
  return (
    <section className="space-y-3 border-t border-story-rule pt-4">
      <h3 className="font-semibold">Whose ballots count?</h3>
      <dl className="grid grid-cols-2 gap-3">
        {rows.map(([label, count]) => (
          <div key={label} className="flex flex-col-reverse justify-end">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="font-story-serif text-2xl leading-none tabular-nums">{count}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
