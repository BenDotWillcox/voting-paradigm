"use client";

import { useState } from "react";
import { Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { INK, seriesColor } from "@/lib/story/palette";
import { cn } from "@/lib/utils";
import type {
  DelegationQuestion,
  QuestionResult,
  QuestionTally,
  VoteReceipt,
} from "@/types/delegation";
import { AppLink as Link } from "./app-link";
import { choiceLabel, type Choice } from "./ballots";
import { percent, personHome, personName, profileHref, type Directory } from "./people";
import { useTrainingStep } from "./training-bridge";
import { Chain } from "./person-bits";

type VoteProps = {
  question: DelegationQuestion;
  vote: Choice | undefined;
  abstained: boolean;
  personal: boolean;
  training?: boolean;
  onVote: (choice: Choice | "abstain" | null) => void;
};

/** Choosing a radio button only changes a draft until the user confirms. */
export function VoteInput({ question, vote, abstained, personal, training, onVote }: VoteProps) {
  const [pending, setPending] = useState<string | null>(null);
  const [cleared, setCleared] = useState(false);
  const current = abstained ? "abstain" : vote?.[0];
  const draft = pending ?? current;
  const changed = draft !== current;
  const saved = !!current;

  const picked = pending === "yes" || pending === "no";
  useTrainingStep("vote", !training || saved ? null : picked ? {
    index: 4, target: "cast", title: "Cast your vote", interactive: true,
    text: pending === "yes"
      ? <>Yes matches your delegate. <strong>Switch to No</strong> to see the result change, or <strong>select Cast vote</strong> to keep your Yes.</>
      : <>You chose No. You can still change your answer before you <strong>select Cast vote</strong>.</>,
    back: () => setPending(null),
  } : {
    index: 3, target: "options", title: "Choose your answer", interactive: true,
    text: <>Your delegate voted Yes. <strong>Choose No</strong> to override that vote on this measure.</>,
  });

  function submit(value: Choice | "abstain" | null) {
    onVote(value);
    setPending(null);
    setCleared(value === null);
  }

  return (
    <form
      className="space-y-5"
      data-training={training && picked ? "cast" : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (draft && changed && (!training || picked)) submit(draft === "abstain" ? draft : [draft]);
      }}
    >
      <fieldset className="min-w-0 border-y border-story-rule py-2">
        <legend className="sr-only">{question.title}</legend>
        <div data-training={training ? "options" : undefined}>
          {question.options.map((option) => (
            <label key={option.id} className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md px-2 py-3 hover:bg-accent/50">
              <input
                type="radio"
                name="vote"
                value={option.id}
                checked={draft === option.id}
                onChange={() => setPending(option.id)}
                className="size-5 shrink-0 cursor-pointer accent-story-ink"
              />
              <span className="font-medium">{option.name}</span>
            </label>
          ))}
        </div>
        {personal && !training && (
          <label className="flex min-h-12 cursor-pointer flex-wrap items-center gap-x-3 rounded-md px-2 py-3 hover:bg-accent/50">
            <input
              type="radio"
              name="vote"
              value="abstain"
              checked={draft === "abstain"}
              onChange={() => setPending("abstain")}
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
        <Button type="submit" className={cn("h-11 min-w-32", training && picked && "ring-2 ring-story-accent ring-offset-2")} disabled={!changed}>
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

/** Include uncast ballots so both results use the same electorate. */
export function TallyBar({
  label,
  tally,
  question,
}: {
  label: string;
  tally: QuestionTally;
  question: DelegationQuestion;
}) {
  const segments = question.options.map((option, index) => ({
    label: option.name,
    count: tally.counts[option.id] ?? 0,
    color: option.id === "yes" ? "#126553" : option.id === "no" ? "#b34047" : seriesColor(index),
  }));
  if (tally.abstentions > 0) {
    segments.push({ label: "Uncast", count: tally.abstentions, color: "var(--story-axis)" });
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
