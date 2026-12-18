"use client";

import { useEffect, useState } from "react";
import { History, Loader2, Route as RouteIcon } from "lucide-react";
import { backtestDelegationsAction } from "@/actions/delegation-actions";
import { cn } from "@/lib/utils";
import type { DelegationBacktest } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { CategoryHistory } from "./category-history";
import { choiceShort, findQuestion } from "./ballots";
import { ago, percent, personLabel } from "./people";
import { useTrainingStep } from "./training-bridge";
import { SheetPrompt } from "./training-popup";
import { VoteDecision } from "./vote-route-badge";
import { badgePath } from "./votes";

type Held = { category: string; delegate: string };
type Route = Omit<DelegationBacktest["changed"][number]["after"], "agrees">;
type OpenChange = DelegationBacktest["open_changes"][number];
type TrainingReview = { previewSeen: boolean; next: () => void; back: () => void };
type TaxExercise = "silent" | "newcomer";

const SHOWN = 3;

/** Reserve the wide sheet's inner height while the preview loads. Keep
 * the last child (the sticky action row) at the same height throughout. */
export function ChangeReview({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-[calc(100cqh-2rem)] flex-col gap-4 sm:min-h-[calc(100cqh-5rem-2px)] [&>:last-child]:mt-auto">
      {children}
    </div>
  );
}

/** Only show a separate first handoff when someone else supplies the
 * ballot. The representative always belongs to the original voter. */
function firstHandoff({ chain, representative }: Pick<Route, "chain" | "representative">) {
  return representative || chain.length > 2 ? chain[1] : undefined;
}

function PreviewPath({ route, showTopic, full }: { route: OpenChange["after"]; showTopic: boolean; full?: boolean }) {
  const { directory } = useAccount();
  const { representative, resolver, choice } = route;
  const name = (id: string) => id === directory.viewer ? "You" : personLabel(directory, id);
  const first = firstHandoff(route);
  if (full) {
    const chain = badgePath(route) ?? route.chain;
    return (
      <p className="mt-1 text-xs leading-snug text-story-ink-2">
        {chain.length > 1 && chain.slice(0, -1).map(name).join(" → ") + " → "}
        <strong>{name(representative ?? resolver)}</strong>
        {representative && " · District rep"}
      </p>
    );
  }
  const topic = route.proxy ? "Personal proxy" : route.category ?? (
    route.outcome === "router_unavailable" ? "Missing score" : "No matching topic"
  );

  return (
    <div className="mt-1 space-y-0.5 text-xs leading-relaxed text-story-ink-2">
      {showTopic && <p className="text-muted-foreground">{topic}</p>}
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
        {first && <span>{name(first)} →</span>}
        <strong className="font-medium text-story-ink">{name(representative ?? resolver)}</strong>
        {!choice && " hasn’t voted"}
      </p>
      {route.loop && <p>Nobody in this loop has voted.</p>}
      {route.kept_because === "router_unavailable" && <p>A missing category score stops the chain.</p>}
    </div>
  );
}

function OpenChanges({ changes, training, exercise }: {
  changes: OpenChange[];
  training?: TrainingReview;
  exercise?: TaxExercise;
}) {
  const { scenario, directory } = useAccount();
  const [expanded, setExpanded] = useState(false);

  // These exercises trace the tax freeze next, even when only its route changes.
  // Otherwise show changed ballots first, in deadline order within each group.
  const items = changes.map((change) => {
    const question = findQuestion(scenario, change.question_id);
    return { ...change, question, changed: change.before.choice?.[0] !== change.after.choice?.[0] };
  }).sort((a, b) => {
    const taxFirst = exercise ? Number(b.question_id === "q01") - Number(a.question_id === "q01") : 0;
    return taxFirst || Number(b.changed) - Number(a.changed);
  });
  const limit = exercise ? 1 : SHOWN;
  const changed = items.filter((item) => item.changed).length;
  const same = items.length - changed;
  const labels = { before: "Now", after: "Proposed" };
  const sides = ["before", "after"] as const;

  // Draw attention to the actual open vote before the practice confirmation,
  // including chains where the new delegate passes the question to someone else.
  const example = items[0];
  function exerciseText() {
    if (!example) return "This change would leave your open votes in place.";
    const { before, after, question, changed } = example;
    if (!after.choice) return "Nobody in the new chain or your district office has voted yet. Your vote would be uncast.";
    const name = (id: string) => personLabel(directory, id);
    const who = after.representative ? "Nobody in the new chain voted, so your district representative would decide."
      : after.chain.length > 2 ? name(after.chain[1]) + " passed this on. " + name(after.resolver) + " voted first in the chain."
      : name(after.resolver) + " voted directly.";
    const vote = choiceShort(question, after.choice);
    return who + (changed && before.choice
      ? " Your vote would change from " + choiceShort(question, before.choice) + " to " + vote + "."
      : changed ? " Your vote would now count as " + vote + "." : " Your vote would stay " + vote + ".");
  }

  function previewText() {
    if (!example) return "This delegation wouldn’t affect any open votes right now.";
    const { after, question } = example;
    const name = (id: string) => personLabel(directory, id);
    if (!after.choice) return "Neither the chain nor your district representative supplied a ballot. Your vote would be uncast.";
    const vote = choiceShort(question, after.choice);
    if (after.representative) {
      const why = after.loop ? "This chain loops without a ballot." : "Nobody in this chain voted.";
      return `${why} Your district representative’s ${vote} would count.`;
    }
    const voter = name(after.resolver);
    return after.chain.length > 2
      ? `${name(after.chain[1])} passed this question on. ${voter} is the first voter along the chain, so that ${vote} would count.`
      : `${voter} voted ${vote}. That ballot would count for you if voting closed now.`;
  }
  useTrainingStep("delegate", !training ? null : training.previewSeen ? {
    index: 7, title: "Confirm your choice", target: "tax-confirm", mode: "hint", interactive: true,
    text: <><strong>Confirm the new tax delegate</strong> for this exercise. Your saved choices stay the same.</>,
    back: training.back,
  } : {
    index: 6, title: !example ? "No open votes affected" : example.changed ? "Your vote would change" : "Same vote, new route",
    target: "tax-preview", mode: "guide", text: previewText(),
    action: { label: "Continue", onClick: training.next }, back: training.back,
  });

  return (
    <div data-training-evidence={exercise && example ? undefined : true} className="@container space-y-2">
      {exercise && (
        <SheetPrompt step={exercise === "silent" ? "Step 2 of 3" : "Step 1 of 2"} title={example?.question?.title ?? "Your open votes"}>
          {exerciseText()}<br />
          <strong>{exercise === "silent" ? "Select Confirm" : "Select Confirm proxy"}</strong> to try this setup.
        </SheetPrompt>
      )}
      <h4 className="liquid-label flex items-center gap-1.5">
        <RouteIcon className="size-3.5" aria-hidden />
        Open votes · If voting closed now
      </h4>
      <p className="font-medium" data-training={training && !example ? "tax-preview" : undefined}>
        {!items.length ? "None of your open votes would change." : (
          <>
            {changed > 0 && (changed === 1 ? "1 vote would change" : `${changed} votes would change`)}
            {changed > 0 && same > 0 && " · "}
            {same > 0 && (same === 1 ? "1 vote would stay the same on a new route" : `${same} votes would stay the same on new routes`)}
          </>
        )}
      </p>
      {items.length > 0 && (
        <ul className="divide-y divide-story-rule border-t border-story-rule">
          {(expanded ? items : items.slice(0, limit)).map((item) => (
            <li key={item.question_id} data-training-evidence={exercise && item === example ? true : undefined}
              className="space-y-2 py-3 last:pb-0"
              data-training={training && item === example ? "tax-preview" : undefined}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <p className="font-medium">{item.question?.title ?? item.question_id}</p>
                <span className={cn("text-xs", item.changed ? "font-medium text-story-accent" : "text-muted-foreground")}>
                  {item.changed ? "Vote changes" : "Same vote, new route"}
                </span>
              </div>
              <dl className="grid gap-2 @min-[23rem]:grid-cols-2">
                {sides.map((side) => {
                  const { choice } = item[side];
                  return (
                    <div key={side} className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-2 @min-[23rem]:block">
                      <dt className="text-xs text-muted-foreground @min-[23rem]:mb-1">{labels[side]}</dt>
                      <dd>
                        <VoteDecision choice={choice} question={item.question} route={training || exercise ? undefined : item[side]} />
                        <PreviewPath route={item[side]} full={!!training || !!exercise} showTopic={
                          item.before.category !== item.after.category || !!item.before.proxy !== !!item.after.proxy
                        } />
                      </dd>
                    </div>
                  );
                })}
              </dl>
            </li>
          ))}
        </ul>
      )}
      {items.length > limit && (
        <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
          className="py-1 text-sm font-medium text-story-accent hover:underline pointer-coarse:min-h-11">
          {expanded ? "Show fewer open votes" : `Show all ${items.length} affected votes`}
        </button>
      )}
    </div>
  );
}

function ReplaySummary({ result }: { result: DelegationBacktest }) {
  const { before, after, questions } = result;
  if (!questions) return null;
  return (
    <table className="w-full text-right text-xs tabular-nums">
      <thead>
        <tr>
          <th scope="col" className="py-1 text-left font-medium">{questions} skipped questions</th>
          <th scope="col" className="font-medium">Before</th>
          <th scope="col" className="font-medium">After</th>
        </tr>
      </thead>
      <tbody>
        {[
          ["Matched", before.agreed, after.agreed],
          ["Disagreed", before.disagreed, after.disagreed],
          ["Uncast", before.not_voted, after.not_voted],
          ["Cast by representative", before.representative, after.representative],
          ["Agreement", percent(before.agreed / questions, 1), percent(after.agreed / questions, 1)],
        ].map(([label, current, proposed]) => (
          <tr key={label} className="border-t last:font-semibold">
            <th scope="row" className="py-1 text-left font-normal">{label}</th>
            <td>{current}</td>
            <td>{proposed}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/**
 * Preview current routes before saving and let the viewer replay past votes.
 */
export function BacktestPanel({
  before, after, beforeProxy = null, afterProxy = null, training, exercise,
}: {
  before: Held[];
  after: Held[];
  beforeProxy?: string | null;
  afterProxy?: string | null;
  training?: TrainingReview;
  exercise?: TaxExercise;
}) {
  const { scenario, directory, votes, abstentions, preset, historyRevision } = useAccount();
  const [loaded, setLoaded] = useState<{ request: string; data: DelegationBacktest } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [all, setAll] = useState(false);
  const request = JSON.stringify({
    before: before.map(({ category, delegate }) => ({ category, delegate })),
    after: after.map(({ category, delegate }) => ({ category, delegate })),
    threshold: scenario.threshold,
    viewer_direct: [...Object.keys(votes), ...abstentions],
    before_proxy: beforeProxy,
    after_proxy: afterProxy,
    preset: preset?.id ?? null,
  });

  // Keep other in-progress category checks mounted when one finishes.
  const result = loaded?.request === request ? loaded.data : null;
  useEffect(() => {
    let current = true;
    setFailed(null);
    setAll(false);
    void backtestDelegationsAction(JSON.parse(request)).then((answer) => {
      if (!current) return;
      if (answer.isSuccess && answer.data) {
        setLoaded({ request, data: answer.data });
      } else setFailed(request);
    }).catch(() => {
      if (current) setFailed(request);
    });
    return () => {
      current = false;
    };
  }, [request, historyRevision.replay, attempt]);

  const who = (id: string) => (id === directory.viewer ? "you" : personLabel(directory, id));
  const ballot = (id: string, side: Route) => {
    const first = firstHandoff(side);
    const person = who(side.representative ?? side.resolver);
    const via = side.proxy ? "proxy" : side.category && `“${side.category}”`;
    return (
      <>
        {first && <>{who(first)} → </>}
        {person} · <VoteDecision choice={side.choice} question={findQuestion(scenario, id)} route={side} compact />
        {via && <span className="ml-3 text-xs text-muted-foreground">via {via}</span>}
        {side.kept_because === "loop" && (
          <span className="block text-xs text-muted-foreground">
            Loop without a ballot
          </span>
        )}
      </>
    );
  };

  if (failed === request) {
    return (
      <p role="alert" className="text-sm text-liquid-warning">
        The vote preview is unavailable.
        {(training || exercise) && <button type="button" className="ml-1 underline" onClick={() => setAttempt((n) => n + 1)}>Try again</button>}
      </p>
    );
  }
  if (!result) {
    return (
      <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Checking open and past votes…
      </p>
    );
  }
  let body: React.ReactNode;
  if (result.unjudged_categories.length > 0) {
    body = (
      <>
        <p className="text-muted-foreground">
          Check the remaining categories to compare routes on the votes you skipped.
          This step is optional. The scorecard can also check your saved categories.
        </p>
        {result.unjudged_categories.map((category) => (
          <CategoryHistory key={category} category={category} scope="replay" />
        ))}
      </>
    );
  } else if (result.changed.length === 0) {
    body = (
      <p className="text-muted-foreground">
        The routes would stay the same on all {result.questions} closed questions you skipped.
      </p>
    );
  } else {
    const shown = all ? result.changed : result.changed.slice(0, SHOWN);
    body = (
      <>
        <p>
          <span className="font-medium">
            {result.changed.length} of the {result.questions}
          </span>{" "}
          closed questions you skipped would have followed a different route. The final ballot may be the same.
        </p>
        <ul className="space-y-2 pt-1">
          {shown.map((item) => {
            const question = findQuestion(scenario, item.question_id);
            return (
              <li key={item.question_id} className="space-y-1.5 border-l-2 border-border pl-3 pr-2">
                <p className="font-medium">{item.title}</p>
                <p className="font-mono text-xs text-muted-foreground">
                  {item.label} · closed {ago(item.closed_days_ago)}
                </p>
                <p className="text-muted-foreground">Before · {ballot(item.question_id, item.before)}</p>
                <p>After · {ballot(item.question_id, item.after)}</p>
                {item.after.agrees !== null && (
                  <p
                    className={cn(
                      "text-xs",
                      item.after.agrees ? "text-liquid-success" : "text-liquid-warning",
                    )}
                  >
                    {item.after.agrees ? "Matches" : "Differs from"} your simulated choice
                    {" · "}{choiceShort(question, item.own_choice)}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
        {result.changed.length > SHOWN && (
          <button
            type="button"
            className="text-xs underline underline-offset-4 hover:text-foreground"
            onClick={() => setAll(!all)}
          >
            {all ? "Show fewer" : `Show all ${result.changed.length}`}
          </button>
        )}
      </>
    );
  }

  return (
    <section className="liquid-panel space-y-3 p-3 text-sm [overflow-wrap:anywhere]" aria-live="polite">
      <OpenChanges key={request} changes={result.open_changes} training={training} exercise={exercise} />
      {(Object.keys(votes).length > 0 || abstentions.length > 0) && (
        <p className="text-xs text-muted-foreground">Your direct votes and abstentions stay in place.</p>
      )}
      <details key={request + ":replay"} className="space-y-2 border-t pt-2">
        <summary className="cursor-pointer font-medium">
          <History className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          Looking back{beforeProxy && beforeProxy === afterProxy && " with your active proxy"}
          {result.unjudged_categories.length > 0
            ? " · Check missing scores"
            : ` · ${result.changed.length} of ${result.questions} routes differ`}
        </summary>
        {result.unjudged_categories.length === 0 && (
          <>
            <p className="text-xs text-muted-foreground">
              As in My Representation, we replay only questions you skipped. Agreement counts
              matches with your simulated choices. Your representative covers unanswered votes.
              Uncast votes count as misses.
            </p>
            <ReplaySummary result={result} />
          </>
        )}
        {body}
      </details>
    </section>
  );
}
