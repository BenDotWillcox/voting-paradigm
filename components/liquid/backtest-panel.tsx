"use client";

import { useEffect, useState } from "react";
import { History, Loader2, Route as RouteIcon } from "lucide-react";
import { backtestDelegationsAction } from "@/actions/delegation-actions";
import { cn } from "@/lib/utils";
import type { DelegationBacktest, DelegationQuestion } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { CategoryHistory } from "./category-history";
import { choiceLabel, choiceShort, findQuestion } from "./ballots";
import { ago, percent, personName } from "./people";

type Held = { category: string; delegate: string };
type Route = Omit<DelegationBacktest["changed"][number]["after"], "agrees">;
type OpenChange = DelegationBacktest["open_changes"][number];

const SHOWN = 3;

/** A change of ranking matters here even if the first choice is unchanged.
 * Approval ballots, on the other hand, are unordered. */
function voteChanged(question: DelegationQuestion | undefined, { before, after }: OpenChange) {
  const a = before.choice;
  const b = after.choice;
  if (!a || !b) return a !== b;
  return a.length !== b.length || a.some((id, index) =>
    question?.ballot_type === "approval" ? !b.includes(id) : b[index] !== id
  );
}

function OpenChanges({ changes }: { changes: OpenChange[] }) {
  const { scenario, directory } = useAccount();
  const [expanded, setExpanded] = useState(false);
  const name = (id: string) => id === directory.viewer ? "You" : personName(directory, id);

  // Show different ballots first, keeping deadline order within each group.
  const items = changes.map((change) => {
    const question = findQuestion(scenario, change.question_id);
    return { ...change, question, changed: voteChanged(question, change) };
  }).sort((a, b) => Number(b.changed) - Number(a.changed));
  const changed = items.filter((item) => item.changed).length;
  const same = items.length - changed;
  const labels = { before: "Now", after: "Proposed" };
  const sides = ["before", "after"] as const;

  return (
    <div className="@container space-y-2">
      <h4 className="liquid-label flex items-center gap-1.5">
        <RouteIcon className="size-3.5" aria-hidden />
        Open votes · If voting closed now
      </h4>
      <p className="font-medium">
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
          {(expanded ? items : items.slice(0, SHOWN)).map((item) => (
            <li key={item.question_id} className="space-y-2 py-3 last:pb-0">
              <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-1">
                <p className="font-medium">{item.question?.title ?? item.question_id}</p>
                <span className={cn("text-xs", item.changed ? "font-medium text-story-accent" : "text-muted-foreground")}>
                  {item.changed ? "Vote changes" : "Same vote, new route"}
                </span>
              </div>
              <dl className="grid gap-2 @min-[23rem]:grid-cols-2">
                {sides.map((side) => {
                  const { choice, representative, resolver } = item[side];
                  const binary = item.question?.ballot_type === "single_choice" && choice?.[0];
                  return (
                    <div key={side} className="grid grid-cols-[4rem_minmax(0,1fr)] items-baseline gap-x-2 @min-[23rem]:block">
                      <dt className="text-xs text-muted-foreground @min-[23rem]:mb-1">{labels[side]}</dt>
                      <dd>
                        <span className={cn(
                          "inline-block rounded-md px-2 py-0.5 text-[0.8125rem] font-semibold",
                          binary === "yes" ? "bg-[#d8f2e6] text-[#0b6144]" :
                          binary === "no" ? "bg-[#fbe0df] text-[#972f38]" : "bg-muted",
                        )}>
                          {choice ? choiceLabel(item.question, choice) || "None approved" : "Uncast"}
                        </span>
                        <span className="mt-0.5 block text-xs text-story-ink-2">
                          {representative && "District rep · "}{name(representative ?? resolver)}
                          {!choice && " hasn’t voted"}
                        </span>
                      </dd>
                    </div>
                  );
                })}
              </dl>
              <details className="space-y-1.5 text-xs">
                <summary className="cursor-pointer text-story-accent hover:underline">
                  Compare paths<span className="sr-only"> for {item.question?.title}</span>
                </summary>
                {sides.map((side) => {
                  const route = item[side];
                  const path = route.representative ? [...route.chain, route.representative] : route.chain;
                  return (
                    <div key={side}>
                      <p className="text-muted-foreground">
                        {labels[side]} · {route.proxy ? "Personal proxy" : route.category ?? "No delegate"}
                      </p>
                      <p>{path.map(name).join(" → ")}</p>
                      {route.loop && <p>Nobody in this loop has voted. Your district representative can vote for you.</p>}
                      {route.kept_because === "router_unavailable" && <p>A missing category score stops the chain.</p>}
                    </div>
                  );
                })}
              </details>
            </li>
          ))}
        </ul>
      )}
      {items.length > SHOWN && (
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
          ["Stand-in fidelity", percent(before.agreed / questions, 1), percent(after.agreed / questions, 1)],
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
  before, after, beforeProxy = null, afterProxy = null,
}: {
  before: Held[];
  after: Held[];
  beforeProxy?: string | null;
  afterProxy?: string | null;
}) {
  const { scenario, directory, votes, abstentions, preset, historyRevision } = useAccount();
  const [loaded, setLoaded] = useState<{ request: string; data: DelegationBacktest } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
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
  }, [request, historyRevision.replay]);

  const who = (id: string) => (id === directory.viewer ? "you" : personName(directory, id));
  const ballot = (id: string, side: Route) => {
    const person = side.representative
      ? `your representative ${who(side.representative)}`
      : who(side.resolver);
    const outcome = side.choice
      ? `${person} · ${choiceShort(findQuestion(scenario, id), side.choice)}`
      : `${person} skipped it · uncast`;
    const via = side.proxy
      ? side.proxy === side.resolver && !side.representative ? "proxy" : `proxy ${who(side.proxy)}`
      : side.category && `“${side.category}”`;
    return (
      <>
        {outcome}
        {via && <span className="text-xs text-muted-foreground"> via {via}</span>}
        {side.kept_because === "loop" && (
          <span className="block text-xs text-muted-foreground">
            Loop without a ballot · {side.chain.map((person) => person === directory.viewer ? "You" : who(person)).join(" → ")}
          </span>
        )}
      </>
    );
  };

  if (failed === request) {
    return <p role="alert" className="text-sm text-liquid-warning">The vote preview is unavailable.</p>;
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
              <li key={item.question_id} className="border-l-2 border-border pl-3">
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
                    {item.after.agrees ? "Matches" : "Differs from"} this account’s lean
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
      <OpenChanges key={request} changes={result.open_changes} />
      {(Object.keys(votes).length > 0 || abstentions.length > 0) && (
        <p className="text-xs text-muted-foreground">Your direct votes and abstentions stay in place.</p>
      )}
      <details key={request + ":replay"} className="space-y-2 border-t pt-2">
        <summary className="cursor-pointer font-medium">
          <History className="mr-1 inline h-3.5 w-3.5" aria-hidden="true" />
          Looking back
          {result.unjudged_categories.length > 0
            ? " · Check missing scores"
            : ` · ${result.changed.length} of ${result.questions} routes differ`}
        </summary>
        {result.unjudged_categories.length === 0 && (
          <>
            <p className="text-xs text-muted-foreground">
              As on your scorecard, we replay only questions you skipped. Your representative
              covers gaps if they voted. Fidelity is how often the final ballot matches this
              account’s lean, including uncast votes as misses.
            </p>
            <ReplaySummary result={result} />
          </>
        )}
        {body}
      </details>
    </section>
  );
}
