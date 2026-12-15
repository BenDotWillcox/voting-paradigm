"use client";

import { useState } from "react";
import { ArrowLeft, ArrowUpRight } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { AppLink as Link } from "./app-link";
import { loadTrace, useBallotTrace, type TraceResult } from "./use-ballot-trace";
import { AxisX, AxisY, useElementWidth } from "@/components/story/chart";
import { Button } from "@/components/ui/button";
import { INK, seriesColor } from "@/lib/story/palette";
import { cn } from "@/lib/utils";
import {
  MAX_SUMMARY_LENGTH,
  MAX_TITLE_LENGTH,
} from "@/lib/validations/delegation-schemas";
import type { MeasureTrace } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { choiceLabel, findQuestion } from "./ballots";
import { updateView } from "./list-view";
import { ballotFilter, ballotHref } from "./votes";
import { percent, personLabel, profileHref } from "./people";

type Draft = { title: string; summary: string; jurisdiction: string };

/** Measures that each show one thing the routing rule does. */
const CASES = [
  { id: "q11", label: "The essay’s tree frog example" },
  { id: "q10", label: "A similar grant on an open ballot" },
  { id: "q25", label: "Two subjects at once" },
  { id: "q60", label: "A site choice reads as land use" },
  { id: "q66", label: "A new flag for the city" },
  { id: "q68", label: "No match on standard time" },
];

const KEPT: Record<MeasureTrace["routing"]["kept"][number]["reason"], string> = {
  direct_vote: "Direct vote",
  no_delegations: "No delegation",
  none_available: "No matching category",
  router_unavailable: "Missing category score",
  loop: "Loop with no ballot",
};

const SOURCE: Record<MeasureTrace["source"], string> = {
  proxy: "Personal proxies",
  recorded: "Recorded judgments",
  fetched: "Judged just now",
  unavailable: "Scoring unavailable",
  limited: "Draft scoring limit reached",
};

const BAR = "bg-story-accent";
const BAR_SOFT = "bg-story-axis";

/** Trace the viewer's current choices through today's network. */
export function RoutingTracer() {
  const { scenario, directory, delegations, proxy, preset, ready } = useAccount();
  const [mode, setMode] = useState<"ballot" | "draft">("ballot");
  const params = useSearchParams();
  const requested = params.get("question");
  const back = ballotHref(ballotFilter(params.get("show")), params.get("at"));
  const questionId = requested && findQuestion(scenario, requested) ? requested : "q11";
  function setQuestionId(id: string) {
    setAllScores(false);
    updateView({ question: id });
  }
  const [draft, setDraft] = useState<Draft>({
    title: "",
    summary: "",
    jurisdiction: scenario.jurisdictions[0]?.id ?? "city",
  });
  const [threshold, setThreshold] = useState(scenario.threshold);
  const ballot = useBallotTrace(mode === "ballot" ? questionId : null, threshold, 180);
  const [submitted, setSubmitted] = useState<TraceResult | null>(null);
  const [posting, setPosting] = useState(false);
  const [allScores, setAllScores] = useState(false);

  const requestKey = JSON.stringify({
    title: draft.title.trim(),
    summary: draft.summary.trim(),
    jurisdiction: draft.jurisdiction,
    preset: preset?.id ?? null,
    viewer_proxy: proxy,
    viewer_delegations: proxy ? [] : delegations.map(({ category, delegate }) => ({ category, delegate })),
    threshold: proxy ? scenario.threshold : threshold,
  });
  const result = mode === "ballot" ? ballot : submitted?.key === requestKey ? submitted : null;
  const trace = result?.trace;
  const updating = mode === "ballot" && ballot.updatingThreshold;
  const error = result?.error;

  // A draft can incur a paid evaluation. Require an explicit submission,
  // including after a failed evaluation or a change to the account.
  const draftReady = ready && !posting && draft.title.trim().length >= 3 && draft.summary.trim().length >= 10;
  async function submitDraft() {
    if (!draftReady) return;
    setPosting(true);
    setSubmitted(null);
    try {
      setSubmitted(await loadTrace(requestKey));
    } finally {
      setPosting(false);
    }
  }

  const place = (id: string) => directory.jurisdictions.get(id) ?? id;

  return (
    <section aria-labelledby="tracer-heading" className="@container">
      <header className="space-y-2">
        <Link className="inline-flex items-center gap-2 text-sm text-story-accent hover:underline" href={back}>
          <ArrowLeft className="size-4" aria-hidden /> Back to My Ballot
        </Link>
        <h2 id="tracer-heading">Explore vote tracing</h2>
        <p className="max-w-2xl text-sm leading-relaxed text-muted-foreground">
          The first person in the chain who votes decides. If nobody votes, your district representative can cover you.
          {proxy && " Personal proxies skip category matching."}
        </p>
      </header>

      <div className="mt-5 grid gap-5 @min-[46rem]:grid-cols-[16rem_minmax(0,1fr)] @min-[46rem]:gap-7">
        <div className="min-w-0 space-y-4">
          <div role="tablist" aria-label="What to trace" className="grid grid-cols-2 rounded-lg border bg-story-surface p-1">
            {(
              [
                ["ballot", "On the ballot"],
                ["draft", "Write your own"],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={mode === id}
                onClick={() => {
                  setMode(id);
                  setAllScores(false);
                }}
                className={cn(
                  "rounded-md px-2 py-2 text-sm transition-colors pointer-coarse:min-h-11",
                  mode === id
                    ? "bg-foreground font-medium text-background"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === "ballot" ? (
            <div className="space-y-4">
              <label className="block space-y-2 text-sm">
                <span className="liquid-label">Measure</span>
                <select
                  value={questionId}
                  onChange={(event) => setQuestionId(event.target.value)}
                  className="w-full cursor-pointer rounded-md border border-story-grid bg-story-surface px-2 py-2 text-sm hover:border-story-axis pointer-coarse:min-h-11"
                >
                  {[...scenario.ballot_papers].reverse().map((paper) => (
                    <optgroup
                      key={paper.id}
                      label={`${paper.title} (${paper.status === "open" ? "open" : "closed"})`}
                    >
                      {paper.questions.map((question) => (
                        <option key={question.id} value={question.id}>
                          {question.title}
                        </option>
                      ))}
                    </optgroup>
                  ))}
                </select>
              </label>
              <Link className="inline-flex items-center gap-1 text-sm text-story-accent hover:underline" href={"/liquid/votes/" + questionId}>
                Open ballot question <ArrowUpRight className="size-4" aria-hidden />
              </Link>
              {!proxy && <details className="space-y-2">
                <summary className="cursor-pointer text-sm text-story-accent">Explore other cases</summary>
                <ul>
                  {CASES.map((entry) => (
                    <li key={entry.id}>
                      <button
                        type="button"
                        aria-pressed={questionId === entry.id}
                        onClick={() => setQuestionId(entry.id)}
                        className="liquid-menu-item w-full px-3 py-2 text-left text-sm transition-colors pointer-coarse:min-h-11"
                      >
                        {entry.label}
                      </button>
                    </li>
                  ))}
                </ul>
              </details>}
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void submitDraft();
              }}
            >
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Title</span>
                <input
                  value={draft.title}
                  maxLength={MAX_TITLE_LENGTH}
                  onChange={(event) => setDraft({ ...draft, title: event.target.value })}
                  placeholder="Dog park at Cannery Yard"
                  className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">What it would do, in a sentence</span>
                <textarea
                  value={draft.summary}
                  maxLength={MAX_SUMMARY_LENGTH}
                  rows={3}
                  onChange={(event) => setDraft({ ...draft, summary: event.target.value })}
                  placeholder="Turns two acres of the Cannery Yard into a fenced off-leash dog park."
                  className="w-full rounded-md border bg-background px-2.5 py-2 text-sm"
                />
              </label>
              <label className="block space-y-1.5 text-sm">
                <span className="font-medium">Issued to</span>
                <select
                  value={draft.jurisdiction}
                  onChange={(event) => setDraft({ ...draft, jurisdiction: event.target.value })}
                  className="w-full rounded-md border bg-background px-2 py-2 text-sm"
                >
                  {scenario.jurisdictions.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.name}
                    </option>
                  ))}
                </select>
              </label>
              <Button type="submit" size="sm" disabled={!draftReady}>
                {posting ? "Tracing…" : "Trace this measure"}
              </Button>
              <p className="text-xs leading-relaxed text-muted-foreground">
                {proxy
                  ? "Drafts have no ballots yet. You can trace the proxy chain without sending the wording to the decision model."
                  : scenario.live_measures
                  ? "Jev checks new wording against the categories. The demo saves the scores. Leave out personal details."
                  : "Live scoring is off for drafted measures. You can trace a draft with saved scores or choose a question on the ballot."}
              </p>
            </form>
          )}

          {!proxy && <div className="space-y-1.5 border-t bg-story-surface py-4 text-sm @min-[46rem]:sticky @min-[46rem]:top-4">
            <span className="flex items-baseline justify-between">
              <span className="font-medium" role="status">{updating ? "Updating trace…" : "Threshold"}</span>
              <span className="font-mono tabular-nums">{threshold.toFixed(2)}</span>
            </span>
            <input
              type="range"
              aria-label="Routing threshold"
              min={0.5}
              max={0.95}
              step={0.05}
              value={threshold}
              onChange={(event) => setThreshold(Number(event.target.value))}
              className="w-full accent-story-ink"
            />
            <span className="block text-xs leading-relaxed text-muted-foreground">
              A category must score at least this for a vote to follow it. The demo runs at{" "}
              {scenario.threshold.toFixed(2)}. Changing this slider only affects this trace.{" "}
              {mode === "draft" && "Submit the draft again to apply a change. "}
              {threshold !== scenario.threshold && (
                <button
                  type="button"
                  className="underline underline-offset-2"
                  onClick={() => setThreshold(scenario.threshold)}
                >
                  Restore ballot threshold
                </button>
              )}
            </span>
          </div>}
        </div>

        <div aria-busy={updating} className="min-w-0 space-y-6 aria-busy:opacity-60">
          {!proxy && threshold !== scenario.threshold && (
            <p role="status" className="rounded-md bg-[var(--sand)]/40 px-3 py-2 text-sm">
              What if the threshold were {threshold.toFixed(2)}? Your ballot still uses {scenario.threshold.toFixed(2)}.
            </p>
          )}
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
          {!trace && !error && (
            <p role="status" className="text-sm text-muted-foreground">
              {mode === "draft" && !posting
                ? "Submit the draft to see its route with these settings."
                : "Tracing…"}
            </p>
          )}
          {trace && trace.viewer_proxy === proxy && (
            <>
              <div className="space-y-2 [overflow-wrap:anywhere]">
                <p className="flex flex-wrap items-center gap-2 text-xs">
                  <span className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-accent uppercase">
                    {SOURCE[trace.source]}
                  </span>
                  <span className="text-muted-foreground">
                    {trace.question.open === null ? "Draft" : trace.question.open ? "Open vote" : "Closed vote replay"}
                    {" · "}{trace.voters} voters in {place(trace.question.jurisdiction)}
                  </span>
                </p>
                <h3 className="font-story-serif text-2xl leading-tight font-medium text-balance">{trace.question.title}</h3>
                <p className="text-sm leading-relaxed text-story-ink-2">{trace.question.summary}</p>
                <p className="text-xs text-muted-foreground">
                  {trace.question.open === null
                    ? "This draft has no ballots. The trace shows where votes would go before anyone votes."
                    : trace.question.open
                      ? !proxy && threshold !== scenario.threshold
                        ? "This is a hypothetical route. Your saved settings and the votes cast so far are unchanged."
                        : "Using current delegations and the ballots cast so far. The outcome can change until voting closes."
                      : "Replaying this question with today’s delegations, as if you skipped it. The closed result stays the same."}
                </p>
                {trace.failures.length > 0 && (
                  <p className="text-sm text-destructive">
                    The decision model could not finish scoring the draft.
                  </p>
                )}
              </div>

              <ViewerPath trace={trace} />
              {!proxy && <Scores trace={trace} all={allScores} onToggle={() => setAllScores((v) => !v)} />}
              <Routing trace={trace} />
              {!proxy && trace.scores.some((s) => s.probability !== null) && <Sweep trace={trace} />}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

/** Show the original voter's path, including the closing edge of any loop. */
function ViewerPath({ trace }: { trace: MeasureTrace }) {
  const { directory, scenario } = useAccount();
  const { viewer } = trace.routing;
  if (!viewer) {
    return <p className="rounded-lg border p-4 text-sm">Your district doesn’t vote on this measure.</p>;
  }
  if (viewer.abstained) {
    return (
      <p className="rounded-lg border p-4 text-sm">
        You chose to abstain. Nobody votes for you on this question, including your representative.
      </p>
    );
  }

  const { chain, resolver, category, set_aside, kept_because, representative } = viewer;
  const question = trace.question.id ? findQuestion(scenario, trace.question.id) : undefined;
  const name = (id: string) => id === directory.viewer ? "You" : personLabel(directory, id);
  const scoreLabel = (text: string) => {
    const score = trace.scores.find((row) => row.text === text)?.probability;
    return score == null ? `“${text}”` : `“${text}” (${score.toFixed(2)})`;
  };
  const yours = resolver === directory.viewer;
  const reason = {
    direct_vote: yours
      ? "You voted directly, so your ballot counts first."
      : `${name(resolver)} is the first person on your chain who voted. Their ballot counts for you.`,
    loop: "The chain loops back before reaching a ballot.",
    no_delegations: trace.viewer_proxy
      ? `${name(resolver)} ${yours ? "have" : "has"} no proxy to pass the vote to.`
      : `${name(resolver)} ${yours ? "have" : "has"} no topic delegates.`,
    none_available: `None of ${yours ? "your" : name(resolver) + "’s"} categories reached the threshold.`,
    router_unavailable: `At least one of ${yours ? "your" : name(resolver) + "’s"} categories has no score for this question.`,
  }[kept_because];

  return (
    <section className="space-y-2 rounded-lg border border-story-rule bg-[var(--ice)]/25 p-5 text-sm leading-relaxed [overflow-wrap:anywhere]">
      <h4 className="liquid-label">Your vote</h4>
      {chain.length > 1 && (
        <p className="text-base font-semibold text-story-ink">
          {chain.map(name).join(" → ")}
        </p>
      )}
      {category && (
        <p>
          Your vote follows {scoreLabel(category)}.
          {set_aside.length > 0 &&
            ` Narrower matches take priority, so the rule sets aside ${set_aside.map(scoreLabel).join(", ")}.`}
        </p>
      )}
      <p>{reason}</p>
      {trace.question.open === false && kept_because === "router_unavailable" && yours && (
        <p>
          This replay is incomplete. Check your custom categories on the{" "}
          <Link className="underline underline-offset-2" href="/liquid/representation">representation page</Link>{" "}
          to see whether a delegate would have voted for you.
        </p>
      )}
      {trace.question.open !== null && (
        <p className="border-t border-story-rule pt-2">
          <strong>{trace.question.open ? "If voting closed now" : "In this replay"}</strong>
          {" · "}
          {representative && (
            <>
              Your district representative,{" "}
              <Link className="underline underline-offset-2" href={profileHref(directory, representative)}>
                {name(representative)}
              </Link>
              {viewer.office_voted
                ? ", would vote for you. "
                : ", also skipped this question. "}
            </>
          )}
          {viewer.choice
            ? <>Your vote would count as <strong>{choiceLabel(question, viewer.choice)}</strong>.</>
            : "Your vote would go uncast."}
        </p>
      )}
    </section>
  );
}

function Step({ number, title, children }: { number: number; title: string; children: React.ReactNode }) {
  return (
    <section className="liquid-panel space-y-4 p-4 sm:p-6">
      <h4 className="flex items-baseline gap-3 text-base font-semibold">
        <span className="liquid-label">{String(number).padStart(2, "0")}</span>
        {title}
      </h4>
      {children}
    </section>
  );
}

/** Every category's score against the threshold, highest first. */
function Scores({ trace, all, onToggle }: { trace: MeasureTrace; all: boolean; onToggle: () => void }) {
  const threshold = trace.routing.threshold;
  const cleared = trace.scores.filter(
    (score) => score.probability !== null && score.probability >= threshold
  ).length;
  const scored = trace.scores.filter((score) => score.probability !== null).length;
  const shown = all ? trace.scores : trace.scores.slice(0, Math.max(6, cleared + 2));
  return (
    <Step number={1} title="Which categories match?">
      {scored === 0 ? (
        <p className="text-sm text-muted-foreground">
          No category has a score for this wording. Nobody can pass on a vote by topic.
        </p>
      ) : (
        <>
          <p className="text-sm text-muted-foreground">
            Jev scored {scored} categories. {cleared} reached {threshold.toFixed(2)}.
            Each voter uses only their own categories.
          </p>
          {scored < trace.scores.length && (
            <p className="text-sm text-muted-foreground">
              {trace.scores.length - scored} unscored. Voters with a missing score
              can still vote directly, but the router stops at them on this question.
            </p>
          )}
          <ul className="space-y-1.5">
            {shown.map((score) => {
              const value = score.probability ?? 0;
              const over = score.probability !== null && value >= threshold;
              return (
                <li
                  key={score.category}
                  className="grid grid-cols-[minmax(0,1fr)_2.75rem] items-center gap-x-3 gap-y-0.5 text-sm sm:grid-cols-[minmax(0,15rem)_minmax(0,1fr)_2.75rem]"
                >
                  <span className="min-w-0">
                    <span className={cn("block [overflow-wrap:anywhere]", over && "font-medium")}>
                      {score.text}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {score.holders} {score.holders === 1 ? "person holds" : "people hold"} it
                      {score.held_by_viewer && " · you do"}
                      {score.inside.length > 0 && " · narrow"}
                    </span>
                  </span>
                  <span className="relative order-last col-span-2 h-2 rounded-full bg-muted sm:order-none sm:col-span-1">
                    <span
                      className={cn("block h-full rounded-full", over ? BAR : BAR_SOFT)}
                      style={{ width: percent(value, 1) }}
                    />
                    <span
                      className="absolute -top-1 h-4 w-px bg-foreground"
                      style={{ left: percent(threshold, 1) }}
                      aria-hidden="true"
                    />
                  </span>
                  <span className="text-right font-mono tabular-nums">
                    {score.probability === null ? "–" : value.toFixed(2)}
                  </span>
                </li>
              );
            })}
          </ul>
          {trace.scores.length > shown.length || all ? (
            <button type="button" aria-expanded={all} className="text-sm underline underline-offset-4" onClick={onToggle}>
              {all ? "Show fewer" : `Show all ${trace.scores.length} categories`}
            </button>
          ) : null}
        </>
      )}
    </Step>
  );
}

/** Counts are per issued vote. Only ballots can count for other people. */
function BallotOutcomes({ trace }: { trace: MeasureTrace }) {
  const { outcomes } = trace.routing;
  if (!outcomes) return null;
  const { direct, delegate, representative, uncast } = outcomes;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        {trace.question.open ? "If voting closed now" : "In this replay"}
      </p>
      <dl className="grid grid-cols-2 gap-px overflow-hidden rounded-md border bg-story-grid sm:grid-cols-4">
        {[
          ["Own ballot", direct],
          [trace.viewer_proxy ? "Proxy ballot" : "Delegate ballot", delegate],
          ["Representative", representative],
          ["Uncast", uncast],
        ].map(([label, value]) => (
          <div key={label} className="flex flex-col-reverse justify-end bg-story-page p-3 [overflow-wrap:anywhere]">
            <dt className="text-xs text-muted-foreground">{label}</dt>
            <dd className="text-xl font-semibold tabular-nums">{value}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm">
        <strong>{trace.voters - uncast} of {trace.voters}</strong> votes count with representative fallback.
      </p>
      <details className="text-sm text-muted-foreground">
        <summary className="cursor-pointer">Compare fallback rules</summary>
        <dl className="mt-2 space-y-2 tabular-nums">
          {[
            ["Representatives cover unmatched questions and chains with no ballot", trace.voters - uncast],
            ["Representatives cover only questions with no matching delegate", outcomes.without_chain_fallback],
            ["No representative fallback", direct + delegate],
          ].map(([label, count]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt>{label}</dt>
              <dd className="shrink-0 font-medium text-foreground">{count} of {trace.voters}</dd>
            </div>
          ))}
        </dl>
      </details>
    </div>
  );
}

/** Separate the route from the final decider. Drafts have routes only. */
function Routing({ trace }: { trace: MeasureTrace }) {
  const { directory } = useAccount();
  const { routing } = trace;
  const [expanded, setExpanded] = useState(false);
  const preview = 4;
  const people = expanded ? routing.resolvers : routing.resolvers.slice(0, preview);
  const draft = trace.question.open === null;
  const kept = routing.kept.reduce((sum, entry) => sum + entry.votes, 0);
  const mostSent = Math.max(1, ...routing.by_category.map((entry) => entry.votes));
  const mostHeld = Math.max(1, ...routing.resolvers.map((entry) => entry.votes));
  const longest = routing.metrics.chain_lengths.reduce((most, entry) => Math.max(most, entry.hops), 0);
  return (
    <Step
      number={trace.viewer_proxy ? 1 : 2}
      title={trace.question.open === null ? "Where would votes go?" : "Whose ballots count?"}
    >
      <BallotOutcomes trace={trace} />
      <p className="text-sm font-medium">{draft ? "Who would hold the votes?" : "Who decides the most votes?"}</p>
      <p className="text-sm text-muted-foreground">
        {draft
          ? "A draft shows where the routes end before anyone casts a ballot."
          : "These totals include the ballots cast by district representatives."}
        {` The largest share ${draft ? "held" : "decided"} by one person is ${percent(routing.metrics.largest_share, 1)}.`}
        {longest > 0 && ` The longest chain is ${longest} ${longest === 1 ? "hop" : "hops"}.`}
        {routing.metrics.loops.length > 0 &&
          ` The router found ${routing.metrics.loops.length} ${routing.metrics.loops.length === 1 ? "loop" : "loops"} without a ballot.`}
      </p>

      {(routing.by_category.length > 0 || routing.resolvers.length > 0) && (
        <div className={cn("grid gap-6", routing.by_category.length > 0 && routing.resolvers.length > 0 && "sm:grid-cols-2")}>
          {routing.by_category.length > 0 && <div className="space-y-2">
            <p className="liquid-label">
              Votes leave under
            </p>
            <ul className="space-y-1.5">
              {routing.by_category.map((entry) => (
                <BarRow
                  key={entry.category}
                  label={entry.category}
                  value={entry.votes}
                  share={entry.votes / mostSent}
                />
              ))}
            </ul>
          </div>}
          {routing.resolvers.length > 0 && <div className="space-y-2">
            <p className="liquid-label">
              {draft ? "Most votes held" : "Most votes decided"}
            </p>
            <ul className="space-y-1.5">
              {people.map((entry) => (
                <BarRow
                  key={entry.person}
                  label={personLabel(directory, entry.person)}
                  href={profileHref(directory, entry.person)}
                  value={entry.votes}
                  share={entry.votes / mostHeld}
                />
              ))}
            </ul>
            {routing.resolvers.length > preview && (
              <button
                type="button"
                aria-expanded={expanded}
                className="text-sm underline underline-offset-4"
                onClick={() => setExpanded((value) => !value)}
              >
                {expanded ? "Show fewer" : `Show more people (${preview} of ${routing.resolvers.length})`}
              </button>
            )}
          </div>}
        </div>
      )}

      {routing.flows.length > 0 && (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">
            Largest flows from category to {draft ? "holder" : "decider"}
          </summary>
          <table className="mt-2 w-full text-left text-sm">
            <thead className="text-xs text-muted-foreground">
              <tr>
                <th className="py-1 pr-3 font-medium">Left under</th>
                <th className="py-1 pr-3 font-medium">{draft ? "Held by" : "Decided by"}</th>
                <th className="py-1 text-right font-medium">Votes</th>
              </tr>
            </thead>
            <tbody>
              {routing.flows.map((flow) => (
                <tr key={`${flow.category}-${flow.resolver}`} className="border-t">
                  <td className="py-1 pr-3 [overflow-wrap:anywhere]">{flow.category}</td>
                  <td className="py-1 pr-3 [overflow-wrap:anywhere]">{personLabel(directory, flow.resolver)}</td>
                  <td className="py-1 text-right font-mono tabular-nums">{flow.votes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}

      {routing.kept.length > 0 && (
        <details className="text-sm text-muted-foreground">
          <summary className="cursor-pointer">
            Why {kept} {kept === 1 ? "route stops" : "routes stop"} at the original voter
          </summary>
          <ul className="mt-2 space-y-1">
            {routing.kept.map((entry) => (
              <li key={entry.reason}>{KEPT[entry.reason]} · {entry.votes}</li>
            ))}
          </ul>
        </details>
      )}
    </Step>
  );
}

function BarRow({
  label,
  value,
  share,
  href,
}: {
  label: string;
  value: number;
  share: number;
  href?: string;
}) {
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_2rem] items-center gap-x-3 gap-y-0.5 text-sm">
      {href ? (
        <Link href={href} className="underline-offset-4 hover:underline [overflow-wrap:anywhere]">
          {label}
        </Link>
      ) : (
        <span className="[overflow-wrap:anywhere]">{label}</span>
      )}
      <span className="text-right font-mono tabular-nums">{value}</span>
      <span className="col-span-2 h-1.5 rounded-full bg-muted" aria-hidden="true">
        <span className={cn("block h-full rounded-full", BAR)} style={{ width: `${share * 100}%` }} />
      </span>
    </li>
  );
}

const CHART = { height: 212, left: 46, right: 20, top: 12, bottom: 28 };

/** The share of votes delegated at each threshold, with the current one marked. */
function Sweep({ trace }: { trace: MeasureTrace }) {
  const { directory } = useAccount();
  const { sweep, routing } = trace;
  const [chart, measured] = useElementWidth<HTMLDivElement>();
  const width = measured || 520;
  const plotWidth = width - CHART.left - CHART.right;
  const plotHeight = CHART.height - CHART.top - CHART.bottom;
  const top = Math.max(0.1, Math.ceil(Math.max(...sweep.map((row) => row.delegated_share)) * 10) / 10);
  const first = sweep[0].threshold;
  const last = sweep[sweep.length - 1].threshold;
  const tickStep = plotWidth < 385 ? 3 : 2;
  const ticks = sweep
    .filter((_, index) => index % tickStep === 0 || index === sweep.length - 1)
    .map((row) => row.threshold);
  const x = (threshold: number) =>
    CHART.left + ((threshold - first) / (last - first)) * plotWidth;
  const y = (share: number) => CHART.top + plotHeight - (share / top) * plotHeight;
  const current = sweep.reduce((best, row) =>
    Math.abs(row.threshold - routing.threshold) < Math.abs(best.threshold - routing.threshold)
      ? row
      : best
  );
  const hasBallots = trace.question.open !== null;

  return (
    <Step number={3} title="What changes when the threshold moves?">
      <p className="text-sm text-muted-foreground">
        A higher threshold rules out more possible matches. These lines show where all {trace.voters} votes
        go before representative fallback.
      </p>
      <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm">
        <span className="inline-flex items-center gap-2">
          <span className="w-5 border-t-2" style={{ borderColor: seriesColor(0) }} />
          Sent to a delegate · {percent(current.delegated_share, 1)}
        </span>
        {hasBallots && (
          <span className="inline-flex items-center gap-2">
            <span className="w-5 border-t-2 border-dashed" style={{ borderColor: seriesColor(1) }} />
            Reached a delegate’s ballot · {percent(current.reached_share, 1)}
          </span>
        )}
      </div>
      <div ref={chart}>
        <svg
          viewBox={`0 0 ${width} ${CHART.height}`}
          className="w-full"
          role="img"
          aria-label={`At threshold ${current.threshold.toFixed(2)}, ${percent(current.delegated_share, 1)} of votes go to a delegate.${
            hasBallots ? ` A delegate voted for ${percent(current.reached_share, 1)}.` : ""
          }`}
        >
          <g transform={`translate(${CHART.left},0)`}>
            <AxisY y={y} ticks={[0, top / 2, top]} format={percent} width={plotWidth} />
          </g>
          <AxisX x={x} ticks={ticks} y={CHART.top + plotHeight} format={(tick) => tick.toFixed(2)} />
          <line
            x1={x(current.threshold)}
            x2={x(current.threshold)}
            y1={CHART.top}
            y2={CHART.top + plotHeight}
            stroke={INK.muted}
            strokeWidth="1"
            strokeDasharray="3 3"
          />
          <polyline
            points={sweep.map((row) => `${x(row.threshold)},${y(row.delegated_share)}`).join(" ")}
            fill="none"
            stroke={seriesColor(0)}
            strokeWidth="2"
            strokeLinejoin="round"
          />
          {hasBallots && (
            <polyline
              points={sweep.map((row) => `${x(row.threshold)},${y(row.reached_share)}`).join(" ")}
              fill="none"
              stroke={seriesColor(1)}
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinejoin="round"
            />
          )}
          {sweep.map((row) => (
            <g key={row.threshold}>
              <title>
                {`${row.threshold.toFixed(2)} · ${percent(row.delegated_share, 1)} sent to a delegate${
                  hasBallots ? ` · ${percent(row.reached_share, 1)} reached a delegate’s ballot` : ""
                }`}
              </title>
              <circle
                cx={x(row.threshold)}
                cy={y(row.delegated_share)}
                r={row === current ? 6 : 4}
                fill={seriesColor(0)}
                stroke={INK.surface}
                strokeWidth="2"
              />
              {hasBallots && row === current && (
                <circle
                  cx={x(row.threshold)}
                  cy={y(row.reached_share)}
                  r={4}
                  fill={seriesColor(1)}
                  stroke={INK.surface}
                  strokeWidth={2}
                />
              )}
            </g>
          ))}
        </svg>
      </div>
      <details className="overflow-x-auto text-sm">
        <summary className="liquid-label cursor-pointer hover:text-foreground">View as a table</summary>
        <table className="mt-2 w-full text-left text-sm">
          <thead className="text-xs text-muted-foreground">
            <tr>
              <th className="py-1 pr-3 font-medium">Threshold</th>
              <th className="py-1 pr-3 text-right font-medium">Sent to a delegate</th>
              {hasBallots && <th className="py-1 pr-3 text-right font-medium">Delegate ballots</th>}
              <th className="py-1 pr-3 text-right font-medium">{hasBallots ? "Largest share after fallback" : "Largest share"}</th>
              <th className="py-1 font-medium">{hasBallots ? "Decided by" : "Held by"}</th>
            </tr>
          </thead>
          <tbody>
            {sweep.map((row) => (
              <tr
                key={row.threshold}
                className={cn("border-t", row.threshold === current.threshold && "bg-accent font-medium")}
              >
                <td className="py-1 pr-3 font-mono tabular-nums">{row.threshold.toFixed(2)}</td>
                <td className="py-1 pr-3 text-right font-mono tabular-nums">
                  {percent(row.delegated_share, 1)}
                </td>
                {hasBallots && (
                  <td className="py-1 pr-3 text-right font-mono tabular-nums">
                    {percent(row.reached_share, 1)}
                  </td>
                )}
                <td className="py-1 pr-3 text-right font-mono tabular-nums">
                  {percent(row.largest_share, 1)}
                </td>
                <td className="py-1">
                  {row.largest_resolver && Math.round(row.largest_share * trace.voters) > 1
                    ? personLabel(directory, row.largest_resolver)
                    : "–"}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </Step>
  );
}
