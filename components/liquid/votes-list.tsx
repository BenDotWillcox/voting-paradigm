"use client";

import { useEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowRight, ArrowUp, ArrowUpRight, Clock, UsersRound, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useAccount, type OpenVote } from "./account-provider";
import { AppLink as Link, HUB_HREF } from "./app-link";
import { useListLimit } from "./list-view";
import { BallotDeadline } from "./ballot-deadline";
import { BallotReceipt, VoteTags } from "./ballot-receipt";
import { profileHref, span } from "./people";
import {
  ballotFilter, ballotHref, matchesFilter, outcomeCounts, OUTCOMES, type BallotFilter,
} from "./votes";

function QuestionRow({
  entry, filter, pending,
}: { entry: OpenVote; filter: BallotFilter; pending: boolean }) {
  const { directory, votes } = useAccount();
  const { question, paper, result: { receipt, inbox } } = entry;
  const href = `/liquid/votes/${question.id}?show=${filter}`;
  const cast = votes[question.id];
  const received = inbox.votes_for_others;
  const waiting = receipt?.outcome === "delegated" && !!receipt.representative && !receipt.abstained;
  const notices = (received > 0 || waiting) && (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[0.8125rem] font-medium">
      {received > 0 && (
        <span className="inline-flex items-center gap-1.5 text-liquid-incoming">
          <UsersRound className="size-4 shrink-0" aria-hidden />
          {cast
            ? (received === 1 ? "Your ballot covers 1 other person" : `Your ballot covers ${received} other people`)
            : (received === 1 ? "1 person is relying on you" : `${received} people are relying on you`)}
        </span>
      )}
      {waiting && (
        <span className="inline-flex items-center gap-1.5 text-liquid-warning">
          <Clock className="size-3.5 shrink-0" aria-hidden />
          {receipt.proxy ? "Your proxy hasn’t voted" : "Your delegate hasn’t voted"}
        </span>
      )}
    </div>
  );
  const read = (
    <Button asChild size="sm" variant="outline" className="ml-auto pointer-coarse:min-h-11">
      <Link href={href}>
        {cast || receipt?.abstained ? "Review vote" : "Read and vote"}
        <ArrowRight className="@max-[18rem]:hidden" aria-hidden="true" />
      </Link>
    </Button>
  );

  return (
    <li className="space-y-3 border-b border-story-rule py-5 first:pt-4">
      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <p className="liquid-label">
            {question.label} · {directory.jurisdictions.get(paper.jurisdiction) ?? paper.jurisdiction}
          </p>
          <BallotDeadline days={paper.closes_in_days} />
        </div>
        <h3 className="font-story-serif text-2xl font-medium leading-tight tracking-tight">
          <Link id={`ballot-${question.id}`} href={href} className="underline-offset-4 hover:underline">
            {question.title}
          </Link>
        </h3>
        <p className="max-w-3xl text-sm leading-relaxed text-story-ink-2">{question.summary}</p>
      </div>

      <div aria-busy={pending} className={cn("space-y-2", pending && "opacity-50")}>
        {receipt ? (
          <BallotReceipt directory={directory} question={question} receipt={receipt} compact pending={pending} notices={notices}>
            {read}
          </BallotReceipt>
        ) : (
          <div className="space-y-2 text-sm">
            {cast && <div className="flex flex-wrap gap-2"><VoteTags question={question} choice={cast} source="me" compact /></div>}
            {notices}
            <div className="flex flex-wrap items-center gap-2">
              <p className="min-w-36 flex-1 text-muted-foreground">
                This question is outside your district. You can vote for the people who chose you.
              </p>
              {read}
            </div>
          </div>
        )}
      </div>
    </li>
  );
}

/** Restore the question on return, or the next one if voting removed it from the filter. */
function BallotQuestions({ entries, filter, pending }: {
  entries: OpenVote[];
  filter: BallotFilter;
  pending: boolean;
}) {
  const at = useSearchParams().get("at");
  const restored = useRef(false);
  const { directory } = useAccount();
  const shown = entries.filter((entry) => matchesFilter(entry, filter, directory.viewer));
  const position = entries.findIndex((entry) => entry.question.id === at);
  const next = position >= 0
    ? entries.slice(position).find((entry) => matchesFilter(entry, filter, directory.viewer))
    : undefined;
  const anchor = position >= 0 ? (next ?? shown[shown.length - 1])?.question.id : undefined;
  const { limit, showMore } = useListLimit(5, anchor ? shown.findIndex((entry) => entry.question.id === anchor) : -1);
  useEffect(() => {
    if (position < 0 || !anchor || pending || restored.current) return;
    const frame = requestAnimationFrame(() => {
      const item = document.getElementById(`ballot-${anchor}`);
      item?.focus({ preventScroll: true });
      item?.scrollIntoView({ block: "center" });
      restored.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor, position, pending]);

  if (!shown.length) {
    return (
      <p role="status" className="py-6 text-sm text-muted-foreground">
        {pending ? "Updating questions…" : filter === "all"
          ? "There are no open questions for you right now."
          : "No open questions match this filter."}
      </p>
    );
  }
  return (
    <>
      <ol aria-label="Open questions">
        {shown.slice(0, limit).map((entry) => (
          <QuestionRow key={entry.question.id} entry={entry} filter={filter} pending={pending} />
        ))}
      </ol>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
        {shown.length > limit && (
          <Button type="button" variant="outline" size="sm" onClick={showMore}>
            Show more questions ({limit} of {shown.length})
          </Button>
        )}
        <button type="button" className="ml-auto inline-flex min-h-9 items-center gap-1.5 text-sm text-story-accent hover:underline"
          onClick={() => {
            const title = document.getElementById("ballot-title");
            title?.focus({ preventScroll: true });
            title?.scrollIntoView({ block: "start" });
          }}>
          Back to top <ArrowUp aria-hidden className="size-4" />
        </button>
      </div>
    </>
  );
}

export function VotesList() {
  const { directory, openVotes, error, resolving, proxy } = useAccount();
  const filter = ballotFilter(useSearchParams().get("show"));
  if (!openVotes) {
    return (
      <div className="space-y-3">
        <h2>My Ballot</h2>
        <p role={error ? "alert" : "status"} className="text-sm text-muted-foreground">
          {error ?? "Finding your open questions…"}
        </p>
      </div>
    );
  }

  const pending = resolving || !!error;
  const entries = openVotes.filter((entry) => matchesFilter(entry, "all", directory.viewer));
  const counts = outcomeCounts(entries);
  const issued = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const count = (key: BallotFilter) => entries.filter((entry) => matchesFilter(entry, key, directory.viewer)).length;
  const receivedQuestions = count("received");
  const labels: Record<BallotFilter, string> = {
    all: "All open", attention: "Awaiting your vote", received: "Voting for others", sent: "Sent",
    you: "You", delegate: proxy ? "Proxy" : "Delegates", representative: "District rep",
    abstained: "Abstained", uncast: "Uncast",
  };
  const filters = ["all", "received"] as const;
  const outcomeSelected = filter !== "all" && filter !== "received";
  return (
    <div className="@container">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <div>
          <h2 id="ballot-title" tabIndex={-1} className="scroll-mt-5">My Ballot</h2>
          <p className="mt-1 text-sm leading-relaxed text-muted-foreground" role="status">
            {pending
              ? error ?? "Updating your votes…"
              : <>
                  {entries.length > 0 && <>Next deadline in <strong className="font-semibold text-story-ink">{span(entries[0].paper.closes_in_days)}</strong>.{" "}</>}
                  {receivedQuestions > 0
                    ? `You represent others on ${receivedQuestions} ${receivedQuestions === 1 ? "question" : "questions"}.`
                    : "No votes from others have reached you."}
                </>}
          </p>
        </div>
        <Link
          href={HUB_HREF}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-story-accent underline-offset-4 hover:underline"
        >
          Manage delegations <ArrowRight className="size-4" aria-hidden="true" />
        </Link>
      </header>

      <section
        aria-label="If voting closed now"
        className="liquid-panel mb-4 bg-linear-to-r from-[var(--ice)]/25 to-[var(--sky)]/20 @min-[43rem]:flex @min-[43rem]:items-center"
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 px-3 pt-3 text-sm @min-[43rem]:block @min-[43rem]:shrink-0 @min-[43rem]:px-5 @min-[43rem]:py-3">
          <h3 className="font-medium">If voting closed now</h3>
          <p className="text-xs text-muted-foreground @min-[43rem]:mt-1">
            {pending ? "Updating…" : `${issued} personal ${issued === 1 ? "vote" : "votes"}`}
          </p>
        </div>
        <div className="grid min-w-0 flex-1 grid-cols-[0.72fr_1.18fr_1fr_1.18fr_0.92fr] divide-x divide-story-rule py-2 @min-[23rem]:grid-cols-5">
          {OUTCOMES.map((outcome) => (
            <Link
              key={outcome}
              replace
              href={ballotHref(filter === outcome ? "all" : outcome)}
              aria-current={filter === outcome ? "true" : undefined}
              aria-label={`${outcome === "representative" ? "District representative" : labels[outcome]} · ${pending ? "pending" : counts[outcome]}${filter === outcome ? ", clear filter" : ""}`}
              className="flex min-w-0 flex-col items-center justify-start gap-1 px-0.5 py-1 text-center hover:bg-accent aria-current:bg-story-ink aria-current:text-story-surface"
            >
              <span className="font-story-serif text-2xl font-medium leading-none tabular-nums @min-[35rem]:text-3xl">
                {pending ? "–" : counts[outcome]}
              </span>
              <span className="text-[0.65rem] leading-tight @min-[23rem]:text-xs @min-[43rem]:text-[0.8125rem]">
                {labels[outcome]}
              </span>
            </Link>
          ))}
        </div>
      </section>

      <nav className="flex items-center gap-2 border-b border-story-rule text-xs @min-[20rem]:gap-4 @min-[23rem]:text-sm @min-[32rem]:gap-6" aria-label="Ballot views">
        {filters.map((key) => (
          <Link
            key={key} replace href={ballotHref(key)} aria-current={filter === key ? "true" : undefined}
            className="-mb-px inline-flex items-center gap-1.5 border-b-2 border-transparent py-2.5 font-medium text-muted-foreground hover:text-foreground aria-current:border-story-ink aria-current:text-story-ink pointer-coarse:min-h-11"
          >
            {labels[key]} <span className="font-mono text-[0.7rem] @max-[19rem]:sr-only">{pending ? "–" : count(key)}</span>
          </Link>
        ))}
        <Link href={profileHref(directory, directory.viewer) + "?tab=history"}
          className="ml-auto inline-flex items-center gap-1 py-2.5 font-medium text-story-accent hover:underline pointer-coarse:min-h-11">
          History <ArrowUpRight className="size-4" aria-hidden />
        </Link>
      </nav>
      {outcomeSelected && (
        <Link href="/liquid/votes" replace className="mt-3 inline-flex items-center gap-1.5 rounded-md bg-accent px-2 py-1 text-xs font-medium hover:underline">
          {labels[filter]} <X className="size-3.5" aria-hidden /><span className="sr-only">Clear filter</span>
        </Link>
      )}
      {filter === "attention" && (
        <p className="mt-3 text-sm text-muted-foreground">
          These questions have reached you. If you skip one, each voter’s district representative can still vote for them.
        </p>
      )}
      {filter === "received" && (
        <p className="mt-3 text-sm text-muted-foreground">
          Other people have passed their votes to you on these questions. If you vote, your ballot counts for them too.
        </p>
      )}
      {filter === "sent" && (
        <p className="mt-3 text-sm text-muted-foreground">
          These questions went to a delegate or proxy. Your district representative may cover a question if the chain has no ballot.
        </p>
      )}
      <BallotQuestions key={filter} entries={entries} filter={filter} pending={pending} />
    </div>
  );
}
