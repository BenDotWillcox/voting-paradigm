"use client";

import { ChevronDown, Route } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAccount, type OpenVote } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { BallotDeadline } from "./ballot-deadline";
import { BallotOutcome } from "./ballot-receipt";
import { categoryKey, questionsForTopic } from "./categories";
import { updateView, useListLimit } from "./list-view";
import { personLabel, profileHref } from "./people";
import { PersonAvatar } from "./person-bits";
import { VoteTraceSheet } from "./vote-trace-sheet";
import { outcomeCounts } from "./votes";

export function OpenStatus() {
  const { resolving, error } = useAccount();
  if (error) return <p role="alert" className="text-sm text-liquid-warning">{error}</p>;
  if (resolving) return <p role="status" className="text-sm text-muted-foreground">Updating open questions…</p>;
  return null;
}

function Question({ entry, row }: { entry: OpenVote; row: string }) {
  const { directory } = useAccount();
  const [tracing, setTracing] = useState(false);
  const { paper, question, result: { receipt } } = entry;
  if (!receipt) return null;
  const href = `/liquid/votes/${question.id}?from=delegates&open=${row}`;
  return (
    <li className="space-y-2 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <Link href={href} id={`hub-question-${question.id}`} className="font-medium underline-offset-4 hover:underline">
          {question.title}
        </Link>
        <BallotDeadline days={paper.closes_in_days} />
      </div>
      <BallotOutcome directory={directory} receipt={receipt} question={question} />
      <div className="flex flex-wrap items-center gap-x-5 gap-y-1 text-[0.8125rem] font-medium text-story-accent">
        <button type="button" aria-haspopup="dialog" onClick={() => setTracing(true)}
          className="inline-flex min-h-7 items-center gap-1.5 hover:underline pointer-coarse:min-h-10">
          <Route className="size-4" aria-hidden /> Trace this vote
        </button>
        <Link href={href} className="hover:underline">Read and vote</Link>
      </div>
      {tracing && <VoteTraceSheet question={question} onClose={() => setTracing(false)} />}
    </li>
  );
}

/** Keep a long proxy list in batches. Returning from a measure restores
 * enough questions to make the original link visible again. */
function RoutedQuestions({ entries, row }: { entries: OpenVote[]; row: string }) {
  const at = useSearchParams().get("at");
  const { limit, showMore } = useListLimit(4, entries.findIndex((entry) => entry.question.id === at));
  return (
    <>
      <ul className="divide-y divide-story-rule">
        {entries.slice(0, limit).map((entry) => <Question key={entry.question.id} row={row} entry={entry} />)}
      </ul>
      {limit < entries.length && (
        <Button variant="outline" size="sm" className="mb-3" onClick={showMore}>
          Show more questions ({limit} of {entries.length})
        </Button>
      )}
    </>
  );
}

function coverageText(questions: OpenVote[], proxy: boolean) {
  const { delegate, representative, uncast } = outcomeCounts(questions);
  return [
    delegate && `${delegate} via ${proxy ? "proxy" : "delegate"}`,
    representative && `${representative} via district rep`,
    uncast && `${uncast} uncast`,
  ].filter(Boolean).join(" · ");
}

function Assignment({
  category, delegate, votes, warning, onManage, onCompare, row, expanded,
}: {
  category: string | null;
  delegate: string;
  votes: OpenVote[] | null;
  warning?: string;
  onManage: () => void;
  onCompare?: () => void;
  row: string;
  expanded: boolean;
}) {
  const { directory, practice } = useAccount();
  const routed = questionsForTopic(votes ?? [], category);
  const name = category ?? "All topics";
  const count = routed.length;
  const source = category ? "delegate" : "proxy";
  const waiting = routed.filter(({ result }) => result.receipt?.representative).length;

  return (
    <li id={`hub-row-${row}`} tabIndex={-1} className="p-3 @min-[37rem]:px-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 @min-[39rem]:grid-cols-[1.1fr_1fr_1.15fr_auto]">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <span className="font-medium">{name}</span>
          {warning && <span className="mt-1 block text-xs text-liquid-warning">{warning}</span>}
        </div>
        <Link
          href={profileHref(directory, delegate)}
          className="col-start-1 flex min-w-0 items-center gap-2 hover:underline @min-[39rem]:col-start-auto"
        >
          <PersonAvatar directory={directory} id={delegate} size="sm" />
          <span className="[overflow-wrap:anywhere]">{personLabel(directory, delegate)}</span>
        </Link>
        {count > 0 ? (
          <button
            type="button"
            className="col-span-2 flex items-center justify-between gap-2 rounded-md text-left text-story-accent underline-offset-4 hover:bg-accent @min-[39rem]:col-span-1 @min-[39rem]:px-1"
            aria-expanded={expanded}
            onClick={() => updateView({ open: expanded ? null : row, at: null, count: null })}
          >
            <span>
              <span className="sr-only">Open questions for {name} · </span>
              <span className="block font-medium">{count} open {count === 1 ? "question" : "questions"}</span>
              <span className="block text-xs text-story-ink-2">{coverageText(routed, !category)}</span>
            </span>
            <ChevronDown className={cn("size-4 shrink-0", expanded && "rotate-180")} aria-hidden />
          </button>
        ) : (
          <span className="col-span-2 text-muted-foreground @min-[39rem]:col-span-1">
            {votes ? "No open questions" : "—"}
          </span>
        )}
        <div className="col-start-2 row-start-1 row-span-2 flex flex-col gap-1 @min-[39rem]:col-start-4 @min-[39rem]:row-span-1 @min-[48rem]:flex-row">
          {onCompare && (
            <Button size="sm" variant="outline" aria-label={"Compare delegates for " + name} onClick={onCompare}
              className={practice === "delegate" && category === "all things taxes" ? "ring-2 ring-story-accent ring-offset-2" : undefined}
              data-training={category === "all things taxes" ? "tax-compare" : undefined}>
              Compare
            </Button>
          )}
          <Button size="sm" variant={onCompare ? "ghost" : "outline"} aria-label={category ? "Manage " + category : "Change proxy"} onClick={onManage}>
            {category ? "Manage" : "Change proxy"}
          </Button>
        </div>
      </div>
      {expanded && count > 0 && (
        <div className="mt-3 rounded-lg bg-story-page px-3 [overflow-wrap:anywhere] @min-[37rem]:px-4">
          {!!waiting && (
            <p className="pt-3 text-[0.8125rem] text-story-ink-2">
              {waiting === count
                ? `Your ${source} hasn’t voted on ${count === 1 ? "this question" : count === 2 ? "either question" : "these questions"}.`
                : `Your ${source} hasn’t voted on ${waiting} of these ${count} questions.`}{" "}
              If nobody in the chain votes, your district representative can step in.
            </p>
          )}
          <RoutedQuestions entries={routed} row={row} />
        </div>
      )}
    </li>
  );
}

export function DelegationList({ onManage, onProxy }: {
  onManage: (index: number, compare?: boolean) => void;
  onProxy: () => void;
}) {
  const { delegations, proxy, directory, resolving, openVotes, error } = useAccount();
  const params = useSearchParams();
  const expanded = params.get("open");
  const at = params.get("at");
  const votes = resolving || error ? null : openVotes;

  // Return to the originating question, or its row after a direct vote removes it.
  useEffect(() => {
    if (!at || !expanded || !votes) return;
    const frame = requestAnimationFrame(() => {
      const target = document.getElementById(`hub-question-${at}`) ?? document.getElementById(`hub-row-${expanded}`);
      target?.focus({ preventScroll: true });
      target?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [expanded, at, votes]);

  return (
    <div className="space-y-3 text-sm">
      <OpenStatus />
      {proxy || delegations.length > 0 ? (
        <ul className="liquid-panel divide-y">
          {proxy ? (
            <Assignment category={null} delegate={proxy} votes={votes} row="proxy" expanded={expanded === "proxy"} onManage={onProxy} />
          ) : delegations.map((held, index) => {
            const row = String(index + 1);
            return (
              <Assignment
                key={categoryKey(held.category)}
                row={row}
                expanded={expanded === row}
                category={held.category}
                delegate={held.delegate}
                votes={votes}
                warning={
                  votes && !held.judged ? "Scores missing · review this topic"
                  : votes && held.warnings.length ? "Loop without a ballot · representative fallback"
                  : undefined
                }
                onManage={() => onManage(index)}
                onCompare={() => onManage(index, true)}
              />
            );
          })}
        </ul>
      ) : (
        <p className="liquid-panel p-4 text-muted-foreground">
          No topics assigned. You can vote yourself or leave the questions you skip to your district representative.
        </p>
      )}
      {proxy && delegations.length > 0 && (
        <details className="liquid-panel p-3">
          <summary className="cursor-pointer font-medium">Paused topics · {delegations.length}</summary>
          <p className="mt-2 text-muted-foreground">Return to topics to manage these assignments.</p>
          <ul className="mt-2 divide-y">
            {delegations.map((held) => (
              <li key={held.category} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
                <span className="[overflow-wrap:anywhere]">{held.category}</span>
                <Link className="hover:underline" href={profileHref(directory, held.delegate)}>
                  {personLabel(directory, held.delegate)}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
