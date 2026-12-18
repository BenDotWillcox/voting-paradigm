"use client";

import { useEffect, useState } from "react";
import { getCategoryJudgmentsAction } from "@/actions/delegation-actions";
import { Button } from "@/components/ui/button";
import type { CategoryJudgmentsResponse } from "@/types/delegation";
import { scoringError, useAccount } from "./account-provider";
import { categoryKey, percent } from "./people";

export function ScoringNotice() {
  return (
    <p className="text-xs leading-relaxed text-muted-foreground">
      Jev checks new wording against open questions and your other categories.
      The server saves the wording and scores even if you cancel. Leave out personal details.
    </p>
  );
}

/** Fresh drafts stay in the editor. Only exact catalog entries get automatic,
 * read-only lookups. Changing the draft remounts this control, so late
 * results can never authorize a different category. */
export function CategoryCheck({
  category, held, disabled, backLabel, nextLabel, onBack, onContinue,
}: {
  category: string;
  held: string[];
  disabled: boolean;
  backLabel: string;
  nextLabel: string;
  onBack: () => void;
  onContinue: () => void;
}) {
  const { scenario } = useAccount();
  const recorded = !disabled && scenario.categories.find(
    (item) => categoryKey(item.text) === categoryKey(category)
  )?.text;
  const [review, setReview] = useState<CategoryJudgmentsResponse | null>(null);
  const [busy, setBusy] = useState(!!recorded);
  const [error, setError] = useState("");
  const request = recorded ? JSON.stringify({ category: recorded, held, allow_live: false }) : null;
  useEffect(() => {
    if (!request) return;
    let active = true;
    setBusy(true);
    void getCategoryJudgmentsAction(JSON.parse(request)).then((answer) => {
      if (!active) return;
      if (answer.isSuccess && answer.data) setReview(answer.data);
      else setError("Couldn’t retrieve saved matches. Check again.");
    }).catch(() => {
      if (active) setError("Couldn’t retrieve saved matches. Check again.");
    }).finally(() => {
      if (active) setBusy(false);
    });
    return () => { active = false; };
  }, [request]);

  async function check() {
    setBusy(true);
    setError("");
    try {
      const result = await getCategoryJudgmentsAction({
        category: category.trim(), held, allow_live: scenario.live_judgments,
      });
      if (result.isSuccess && result.data) {
        setReview(result.data);
        if (result.data.judgments.missing || result.data.nesting.missing) {
          setError(scoringError(result.data));
        }
      } else setError(result.message);
    } catch {
      setError("Couldn’t reach the scoring service. Your wording is still here. Try again.");
    } finally {
      setBusy(false);
    }
  }

  const ready = review && !review.judgments.missing && !review.nesting.missing;
  return (
    <div className="space-y-3">
      {review && <MatchingQuestions review={review} />}
      {error && <p role="alert" className="text-sm text-liquid-warning">{error}</p>}
      {!ready && !disabled && scenario.live_judgments && !busy && (
        <>
          {review && !review.judgments.missing && !!review.nesting.missing && (
            <p className="text-sm">Check how this overlaps with your other topics to continue.</p>
          )}
          <ScoringNotice />
        </>
      )}
      <div className="flex flex-wrap justify-end gap-2">
        <Button type="button" variant="ghost" onClick={onBack}>{backLabel}</Button>
        {ready ? (
          <Button type="button" disabled={disabled || busy} onClick={onContinue}>{nextLabel}</Button>
        ) : (
          <Button type="button" disabled={disabled || busy} onClick={() => void check()}>
            {busy ? "Checking matches…" : "Check matches"}
          </Button>
        )}
      </div>
    </div>
  );
}

function MatchingQuestions({ review }: { review: CategoryJudgmentsResponse }) {
  const { scenario } = useAccount();
  const matches = review.scores
    .filter((item) => item.probability !== null && item.probability >= scenario.threshold)
    .sort((a, b) => (b.probability ?? 0) - (a.probability ?? 0));
  return (
    <section className="space-y-2 text-sm" aria-live="polite">
      <h3 className="font-medium">
        {matches.length} {matches.length === 1 ? "match" : "matches"} across the city
      </h3>
      {matches.length ? (
        <ul className="max-h-48 divide-y overflow-auto rounded-md border bg-accent/45 px-3">
          {matches.map(({ question_id, title }) => (
            <li key={question_id} className="py-2">{title}</li>
          ))}
        </ul>
      ) : !review.judgments.missing && (
        <p className="text-muted-foreground">No open questions match yet. Try broader wording or keep this for later.</p>
      )}
      {(review.inside.length > 0 || review.contains.length > 0) && (
        <p className="text-xs leading-relaxed text-story-ink-2">
          When two topics match, the more specific one takes priority.
          {review.inside.length > 0 && ` This one takes priority over “${review.inside.join("”, “")}”.`}
          {review.contains.length > 0 && ` “${review.contains.join("”, “")}” would come first.`}
        </p>
      )}
      <CategoryScores review={review} />
      <p className="text-xs leading-relaxed text-muted-foreground">
        Review the delegation to see which of your own votes would move.
      </p>
    </section>
  );
}

/** Inspect a saved category without authorizing any new Jev calls. */
export function SavedCategoryScores({ category, held }: { category: string; held: string[] }) {
  const [review, setReview] = useState<CategoryJudgmentsResponse | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function load() {
    setPending(true);
    setError(false);
    try {
      const result = await getCategoryJudgmentsAction({ category, held, allow_live: false });
      if (result.isSuccess && result.data) setReview(result.data);
      else setError(true);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  if (review) return <CategoryScores review={review} expanded />;
  return (
    <>
      <Button variant="outline" size="sm" disabled={pending} onClick={() => void load()}>
        {pending ? "Loading scores…" : "View category scores"}
      </Button>
      {error && <p role="alert" className="text-sm">Couldn’t load the saved scores. Try again.</p>}
    </>
  );
}

export function CategoryScores({ review, expanded }: {
  review: CategoryJudgmentsResponse;
  expanded?: boolean;
}) {
  const { scenario } = useAccount();
  const [showAll, setShowAll] = useState(false);
  const scores = [...review.scores].sort(
    (a, b) => (b.probability ?? -1) - (a.probability ?? -1)
  );
  const scored = scores.filter(({ probability }) => probability !== null).length;
  const count = scores.filter(({ probability }) => probability !== null && probability >= scenario.threshold).length;
  // This band controls visibility only. The routing threshold stays unchanged.
  const near = scenario.threshold - 0.1;
  const limit = scores.filter(({ probability }) => probability !== null && probability >= near).length;

  return (
    <details open={expanded} className="liquid-panel space-y-2 p-3 text-sm">
      <summary className="cursor-pointer font-medium">
        Category scores · {scored ? `${count} of ${scored} matched` : "No scores available"}
        {scored > 0 && scored < scores.length && ` · ${scores.length - scored} unscored`}
      </summary>
      <p className="text-xs leading-relaxed text-muted-foreground">
        Jev checks open questions across the city. Scores of {percent(scenario.threshold)} or higher match.
        {limit > count && " Near misses fall within 10 percentage points below that threshold."}{" "}
        Your own votes and other categories can change who decides.
      </p>
      {scored > 0 && scored === scores.length && count === 0 && (
        <p>No open questions match this category. Try broader wording.</p>
      )}
      {review.inside.length > 0 && (
        <p className="[overflow-wrap:anywhere]">Narrower than “{review.inside.join("”, “")}”.</p>
      )}
      {review.contains.length > 0 && (
        <p className="[overflow-wrap:anywhere]">Broader than “{review.contains.join("”, “")}”.</p>
      )}
      <ul className="divide-y divide-story-rule text-sm">
        {(showAll ? scores : scores.slice(0, limit)).map(({ ballot_paper, question_id, title, probability }, index) => (
          <li
            key={`${ballot_paper}:${question_id}`}
            className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3 py-2"
          >
            <span className="[overflow-wrap:anywhere]">{title}</span>
            <span className="text-xs tabular-nums">
              {index < count ? <span className="mr-2 font-medium text-liquid-success">Match</span>
                : index < limit && <span className="mr-2 text-muted-foreground">Near miss</span>}
              {probability === null ? "Unscored" : percent(probability)}
            </span>
          </li>
        ))}
      </ul>
      {scores.length > limit && (
        <button type="button" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}
          className="font-medium text-story-accent hover:underline pointer-coarse:min-h-11">
          {showAll ? "Show fewer questions" : `Show all ${scores.length} questions`}
        </button>
      )}
    </details>
  );
}
