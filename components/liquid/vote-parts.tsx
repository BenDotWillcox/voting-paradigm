"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INK, SERIES_SLOTS, seriesColor } from "@/lib/story/palette";
import { cn } from "@/lib/utils";
import type {
  DelegationQuestion,
  QuestionResult,
  QuestionTally,
  VoteReceipt,
} from "@/types/delegation";
import { AppLink as Link } from "./app-link";
import { choiceLabel, optionName, type Choice } from "./ballots";
import { percent, personHome, personName, profileHref, type Directory } from "./people";
import { Chain } from "./person-bits";

type VoteProps = {
  question: DelegationQuestion;
  vote: Choice | undefined;
  abstained: boolean;
  personal: boolean;
  onVote: (choice: Choice | "abstain" | null) => void;
};

/** Picking an option only edits a draft. All three methods use the same
 * explicit submit and the same distinction between abstaining and clearing. */
export function VoteInput({ question, vote, abstained, personal, onVote }: VoteProps) {
  const [pending, setPending] = useState<Choice | "abstain" | null>(null);
  const [cleared, setCleared] = useState(false);
  const draft = pending ?? (abstained ? "abstain" : vote ?? []);
  const choices = draft === "abstain" ? [] : draft;
  const ranked = question.ballot_type === "ranked";
  const approval = question.ballot_type === "approval";
  const complete = draft === "abstain"
    ? personal
    : ranked ? choices.length === question.options.length : choices.length > 0;
  const changed = draft === "abstain"
    ? !abstained
    : !vote || choices.length !== vote.length || choices.some((id, i) => id !== vote[i]);
  const saved = !!vote || abstained;

  function choose(id: string) {
    if (!approval) {
      setPending([id]);
      return;
    }
    const selected = new Set(choices);
    if (selected.has(id)) selected.delete(id);
    else selected.add(id);
    // Approval is unordered. Normalize to ballot order before comparing or saving.
    setPending(question.options.map((option) => option.id).filter((key) => selected.has(key)));
  }

  function submit(value: Choice | "abstain" | null) {
    onVote(value);
    setPending(null);
    setCleared(value === null);
  }

  return (
    <form
      className="space-y-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (complete && changed) submit(draft);
      }}
    >
      <fieldset className="min-w-0 border-y border-story-rule py-2">
        <legend className="sr-only">{question.title}</legend>
        {ranked ? (
          <RankedVote question={question} draft={choices} setDraft={setPending} />
        ) : (
          question.options.map((option) => (
            <label key={option.id} className="flex min-h-12 cursor-pointer items-start gap-3 rounded-md px-2 py-3 hover:bg-accent/50">
              <input
                type={approval ? "checkbox" : "radio"}
                name="vote"
                value={option.id}
                checked={choices.includes(option.id)}
                onChange={() => choose(option.id)}
                className="mt-0.5 size-5 shrink-0 cursor-pointer accent-story-ink"
              />
              <span>
                <span className="block font-medium">{option.name}</span>
                {option.note && <span className="mt-1 block text-sm text-muted-foreground">{option.note}</span>}
              </span>
            </label>
          ))
        )}
        {personal && (
          <label className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-3 rounded-md px-2 py-3 hover:bg-accent/50">
            <input
              type={approval || ranked ? "checkbox" : "radio"}
              name="vote"
              value="abstain"
              checked={draft === "abstain"}
              onChange={(event) => setPending(event.target.checked ? "abstain" : [])}
              aria-describedby="abstain-note"
              className="size-5 shrink-0 cursor-pointer accent-story-ink"
            />
            <span className="font-medium">Abstain</span>
            <span id="abstain-note" aria-hidden className="basis-full pl-8 text-sm text-muted-foreground">
              No one will vote for you on this question.
            </span>
          </label>
        )}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" className="h-11 min-w-32" disabled={!complete || !changed}>
          {saved ? "Update vote" : "Cast vote"}
        </Button>
        {saved && (
          <Button type="button" variant="ghost" className="h-11" onClick={() => submit(null)}>
            {abstained ? "Undo abstention" : "Clear vote"}
          </Button>
        )}
      </div>
      <p role="status" className="text-sm leading-relaxed text-muted-foreground">
        {saved ? (
          <>
            <Check className="mr-1 inline size-4 text-liquid-success" aria-hidden />
            {abstained ? "You abstained." : <>You voted <strong className="font-semibold">{choiceLabel(question, vote ?? [])}</strong>.</>}
            {changed
              ? " Your recorded choice stays in place until you update or clear it."
              : personal && (abstained
                ? " Undoing your abstention restores your usual representation."
                : " Clearing your vote restores your usual representation.")}
          </>
        ) : cleared && pending === null && (personal ? "Your usual representation is restored." : "Your vote was cleared.")}
      </p>
    </form>
  );
}

function RankedVote({ question, draft, setDraft }: {
  question: DelegationQuestion;
  draft: Choice;
  setDraft: (next: Choice) => void;
}) {
  const unranked = question.options.filter((option) => !draft.includes(option.id));
  const move = (index: number, by: number) => {
    const next = [...draft];
    [next[index], next[index + by]] = [next[index + by], next[index]];
    setDraft(next);
  };
  const note = (id: string) => question.options.find((option) => option.id === id)?.note;

  return (
    <div className="space-y-3">
      {draft.length > 0 && (
        <ol className="space-y-2">
          {draft.map((id, index) => (
            <li
              key={id}
              className="flex flex-wrap items-start gap-3 rounded-lg border border-story-accent bg-accent p-3 text-sm"
            >
              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-xs font-semibold text-primary-foreground tabular-nums">
                {index + 1}
              </span>
              <span className="min-w-24 flex-1">
                <span className="block font-medium">{optionName(question, id)}</span>
                {note(id) && <span className="block text-muted-foreground">{note(id)}</span>}
              </span>
              <span className="ml-auto flex shrink-0 gap-1">
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 pointer-coarse:size-10"
                  disabled={index === 0}
                  aria-label={`Move ${optionName(question, id)} up`}
                  onClick={() => move(index, -1)}
                >
                  <ArrowUp className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 pointer-coarse:size-10"
                  disabled={index === draft.length - 1}
                  aria-label={`Move ${optionName(question, id)} down`}
                  onClick={() => move(index, 1)}
                >
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-8 pointer-coarse:size-10"
                  aria-label={`Take ${optionName(question, id)} out of the ranking`}
                  onClick={() => setDraft(draft.filter((other) => other !== id))}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </Button>
              </span>
            </li>
          ))}
        </ol>
      )}

      {unranked.length > 0 && (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">
            {draft.length === 0
              ? "Pick your first choice, then the next, until every option is placed."
              : "Pick your next choice."}
          </p>
          <ul className="space-y-2">
            {unranked.map((option) => (
              <li key={option.id}>
                <button
                  type="button"
                  onClick={() => setDraft([...draft, option.id])}
                  className="flex w-full items-start gap-3 rounded-lg border p-3 text-left text-sm transition-colors hover:bg-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
                >
                  <span
                    className="mt-0.5 h-5 w-5 shrink-0 rounded-full border border-dashed border-story-axis"
                    aria-hidden="true"
                  />
                  <span>
                    <span className="block font-medium">{option.name}</span>
                    {option.note && (
                      <span className="block text-muted-foreground">{option.note}</span>
                    )}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {draft.length > 0 && (
        <Button type="button" size="sm" variant="ghost" onClick={() => setDraft([])}>
          Start ranking over
        </Button>
      )}
    </div>
  );
}

type ReceiptProps = {
  directory: Directory;
  receipt: VoteReceipt;
  closed: boolean;
};

/** How the routing rule handled the viewer's vote on one question. */
export function Receipt({ directory, receipt, closed }: ReceiptProps) {
  if (receipt.abstained) {
    return (
      <p className="text-sm">
        Abstaining stops your own vote here. {!closed && "Undo your abstention to restore your usual representation."}
      </p>
    );
  }
  if (receipt.outcome === "direct_vote" && receipt.choice) {
    return (
      <p className="text-sm">
        A direct vote takes priority over all delegation rules. {!closed && "Clear it to restore your usual representation."}
      </p>
    );
  }
  const viewerResolves = receipt.resolver === directory.viewer;
  const setAside = new Set(receipt.set_aside);

  let headline: string;
  if (receipt.proxy) {
    headline = `Your vote went to your personal proxy, ${personName(directory, receipt.proxy)}.`;
  } else if (receipt.outcome === "delegated") {
    headline = `Your vote followed your delegation for “${receipt.category}”.`;
  } else if (receipt.outcome === "no_delegations") {
    headline = "You chose no delegate for this question.";
  } else if (receipt.outcome === "none_available") {
    headline = "None of your categories met the threshold for this question.";
  } else {
    headline = "A category score was missing, so the router could not select a delegate.";
  }

  const holds: Record<VoteReceipt["kept_because"], string> = {
    direct_vote: "was the first person in the chain to cast a ballot",
    no_delegations: receipt.proxy ? "has no personal proxy to pass this to" : "has handed nothing over",
    none_available: "has no category that covers this question",
    router_unavailable: "has a category with no judgment for this question",
    loop: "is part of a loop",
  };

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-2">
        <p>{headline}</p>
        {receipt.chain.length > 1 && (
          <Chain directory={directory} chain={receipt.chain} />
        )}
        {receipt.loop ? (
          <p className="text-muted-foreground">
            Nobody in this loop {closed ? "voted" : "has voted yet"}. Each vote goes
            back to its original voter’s district representative.
          </p>
        ) : !viewerResolves && (
          <p className="text-muted-foreground">
            {personName(directory, receipt.resolver)} ({personHome(directory, receipt.resolver)}){" "}
            {holds[receipt.kept_because]}.
            {receipt.representative && (closed
              ? " Nobody in the chain voted."
              : " Nobody in the chain has voted yet.")}
          </p>
        )}
        {receipt.representative && (
          <p>
            The fallback is your district representative,{" "}
            <Link href={profileHref(directory, receipt.representative)} className="font-medium underline underline-offset-4">
              {personName(directory, receipt.representative)}
            </Link>
            . Their ballot counts for you only if they vote.
          </p>
        )}
      </div>

      {receipt.scores.length > 0 && (
        <details className="space-y-2">
          <summary className="cursor-pointer font-medium text-story-accent hover:underline">
            Compare {receipt.scores.length} category {receipt.scores.length === 1 ? "score" : "scores"}
          </summary>
          <p className="text-muted-foreground">
            How well does this question fit each category? The model scores each one
            against a {percent(receipt.threshold)} threshold.
          </p>
          <ul className="divide-y divide-story-grid/70">
            {receipt.scores.map((score) => {
              const cleared = score.probability >= receipt.threshold;
              const won = receipt.outcome === "delegated" && score.text === receipt.category;
              const status = won
                ? "sent here"
                : setAside.has(score.text)
                  ? "gave way to a narrower category"
                  : cleared
                    ? receipt.outcome === "router_unavailable"
                      ? "matched, other scores missing"
                      : "cleared, scored lower"
                    : "below the threshold";
              return (
                <li
                  key={score.category}
                  className="grid items-center gap-2 py-3 sm:grid-cols-[minmax(0,1fr)_10rem] sm:gap-4"
                >
                  <div className="min-w-0 space-y-2">
                    <div className="flex justify-between gap-3">
                      <span className={cn("[overflow-wrap:anywhere]", won && "font-medium")}>{score.text}</span>
                      <span className="tabular-nums">{score.probability.toFixed(2)}</span>
                    </div>
                    <div aria-hidden="true" className="relative h-2.5 rounded-xs bg-story-grid/50">
                      <div
                        className="h-full rounded-xs"
                        style={{
                          width: percent(score.probability, 1),
                          background: won ? seriesColor(0) : cleared ? INK.secondary : INK.axis,
                        }}
                      />
                      <div
                        className="absolute -inset-y-1 w-px bg-story-ink ring-1 ring-story-surface/60"
                        style={{ left: percent(receipt.threshold, 1) }}
                      />
                    </div>
                  </div>
                  <span className={cn("text-xs", won ? "font-semibold" : "text-muted-foreground")}>{status}</span>
                </li>
              );
            })}
          </ul>
        </details>
      )}
    </div>
  );
}

/**
 * One count of a question. A yes/no question is a single split bar; a choice
 * among several options is a row per option, most votes first, with the
 * rounds of an instant-runoff count listed under it.
 */
export function TallyBar({
  label,
  tally,
  question,
}: {
  label: string;
  tally: QuestionTally;
  question: DelegationQuestion;
}) {
  const cast = tally.total_ballots - tally.abstentions;

  if (question.ballot_type === "single_choice") {
    const segments = question.options.map((option, index) => ({
      label: option.name,
      count: tally.counts[option.id] ?? 0,
      color: index < SERIES_SLOTS ? seriesColor(index) : INK.muted,
    }));
    if (tally.abstentions > 0) {
      segments.push({ label: "Uncast", count: tally.abstentions, color: INK.empty });
    }
    return (
      <div className="space-y-2 text-sm">
        <div className="flex flex-wrap justify-between gap-x-4 gap-y-1">
          <span>{label}</span>
          <span className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums text-muted-foreground">
            {segments.map(({ label, count, color }) => (
              <span key={label} className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-xs" style={{ background: color }} aria-hidden="true" />
                {label} {count}
              </span>
            ))}
          </span>
        </div>
        <div className="flex h-3 gap-0.5 overflow-hidden rounded-xs" aria-hidden="true">
          {segments.map(({ label, count, color }) =>
            count > 0 ? <div key={label} style={{ flex: count, background: color }} /> : null
          )}
        </div>
      </div>
    );
  }

  const ranked = tally.method === "irv";
  const final = ranked ? tally.rounds[tally.rounds.length - 1]?.counts : undefined;
  const rows = [...question.options].sort(
    (a, b) =>
      (final?.[b.id] ?? -1) - (final?.[a.id] ?? -1) ||
      (tally.counts[b.id] ?? 0) - (tally.counts[a.id] ?? 0)
  );
  const most = Math.max(1, ...rows.map((option) => tally.counts[option.id] ?? 0));
  return (
    <div className="space-y-2 text-sm">
      <div className="flex flex-wrap justify-between gap-x-4">
        <span>{label}</span>
        <span className="tabular-nums text-muted-foreground">
          {cast} ballots cast{tally.abstentions > 0 && ` · Uncast ${tally.abstentions}`}
        </span>
      </div>
      <ul className="space-y-1.5">
        {rows.map((option) => {
          const votes = tally.counts[option.id] ?? 0;
          const won = tally.winners.includes(option.id);
          return (
            <li key={option.id} className="grid grid-cols-[minmax(0,11rem)_minmax(0,1fr)_2.5rem] items-center gap-3">
              <span className={cn("truncate", won && "font-medium")}>{option.name}</span>
              <span className="h-3 overflow-hidden rounded-xs bg-story-grid/50" aria-hidden="true">
                <span
                  className="block h-full rounded-xs"
                  style={{ width: `${(votes / most) * 100}%`, background: won ? seriesColor(0) : INK.axis }}
                />
              </span>
              <span className="text-right tabular-nums">{votes}</span>
            </li>
          );
        })}
      </ul>
      <p className="text-xs text-muted-foreground">
        {ranked ? "First choices." : "Approvals; a ballot can approve several."}
        {ranked &&
          tally.rounds.slice(0, -1).map((round) => {
            const next = tally.rounds[round.round]?.counts ?? {};
            const standing = Object.entries(next)
              .map(([id, votes]) => `${optionName(question, id)} ${votes}`)
              .join(", ");
            return ` Round ${round.round}: ${round.eliminated
              .map((id) => optionName(question, id))
              .join(" and ")} dropped, leaving ${standing}.`;
          })}
      </p>
    </div>
  );
}

/** How much of one question's vote ended up in few hands. */
export function Concentration({
  directory,
  result,
}: {
  directory: Directory;
  result: QuestionResult;
}) {
  const { metrics } = result;
  const longest = metrics.chain_lengths.reduce((most, entry) => Math.max(most, entry.hops), 0);
  const stats = [
    { label: "Via delegates", value: percent(metrics.delegated_share, 1) },
    { label: "Via district representatives", value: percent(metrics.representative_share, 1) },
    {
      label: metrics.largest_resolver
        ? `Largest share, held by ${personName(directory, metrics.largest_resolver)}`
        : "Largest share held by one person",
      value: percent(metrics.largest_share, 1),
    },
    { label: "Gini of voting weight", value: metrics.gini.toFixed(2) },
    {
      label:
        metrics.loops.length > 0
          ? `Longest chain · ${metrics.loops.length} ${metrics.loops.length === 1 ? "loop" : "loops"}`
          : "Longest chain",
      value: `${longest} hop${longest === 1 ? "" : "s"}`,
    },
  ];
  return (
    <dl className="grid grid-cols-2 gap-3 pt-1 sm:grid-cols-3 lg:grid-cols-5">
      {stats.map((stat) => (
        <div key={stat.label} className="liquid-panel p-3">
          <dd className="text-lg font-semibold tabular-nums">{stat.value}</dd>
          <dt className="text-xs leading-snug text-muted-foreground">{stat.label}</dt>
        </div>
      ))}
    </dl>
  );
}
