"use client";

import { useEffect, useState } from "react";
import { AppLink as Link } from "./app-link";
import { BallotDeadline } from "./ballot-deadline";
import { BallotReceipt } from "./ballot-receipt";
import { ballotFilter, ballotHref, hubReturnHref } from "./votes";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { QuestionResult } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { outcomeLabel } from "./ballots";
import { closing, personName, profileHref } from "./people";
import { Concentration, TallyBar, VoteInput } from "./vote-parts";

/** Keep an open ballot neutral. Receipts, context and tallies are only
 * displayed together here once the measure has closed. */
export function VoteDetail({ questionId, show }: { questionId: string; show?: string }) {
  const router = useRouter();
  const params = useSearchParams();
  const hub = hubReturnHref(params.get("from"), params.get("open"), questionId);
  const { scenario, directory, openVotes, votes, abstentions, vote, closedPaper, practice, error } = useAccount();

  const paper = scenario.ballot_papers.find((entry) =>
    entry.questions.some((question) => question.id === questionId)
  );
  const question = paper?.questions.find((entry) => entry.id === questionId);
  const closed = paper?.status === "closed";

  const [past, setPast] = useState<QuestionResult | null | undefined>(undefined);
  useEffect(() => {
    if (!paper || !closed) return;
    let stale = false;
    void closedPaper(paper.id).then((response) => {
      if (stale) return;
      setPast(response?.questions.find((entry) => entry.question_id === questionId) ?? null);
    });
    return () => {
      stale = true;
    };
  }, [paper, closed, closedPaper, questionId]);

  if (!paper || !question) {
    return (
      <div className="space-y-3 text-sm">
        <p>There is no vote with that id.</p>
        <Link href="/liquid/votes" className="text-primary underline-offset-4 hover:underline">
          Back to My Ballot
        </Link>
      </div>
    );
  }

  const open = openVotes?.find((entry) => entry.question.id === questionId);
  const result = closed ? past : open?.result;
  const district = (directory.jurisdictions.get(paper.jurisdiction) ?? paper.jurisdiction).replace(
    /^The /,
    "the "
  );
  const back = ballotHref(ballotFilter(show ?? null), questionId);

  if (!closed) {
    return (
      <article className="max-w-2xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href={hub ?? back} replace>
              <ArrowLeft aria-hidden /> Back to {hub ? "Delegation Hub" : "My Ballot"}
            </Link>
          </Button>
          <BallotDeadline days={paper.closes_in_days} />
        </div>
        <header className="space-y-3">
          <p className="liquid-label">{question.label} · {district}</p>
          <h2>{question.title}</h2>
          <p data-training-wording className="font-story-serif text-xl leading-relaxed text-story-ink-2 sm:text-[1.375rem]">
            {question.wording}
          </p>
        </header>
        {error && <p role="alert" className="text-sm text-liquid-warning">{error}</p>}
        {!result ? (
          !error && <p role="status" className="text-sm text-muted-foreground">Loading your ballot…</p>
        ) : !result.receipt && !result.inbox.votes_for_others ? (
          <p className="text-sm text-muted-foreground">This measure is outside your district. You have no vote on it.</p>
        ) : (
          <>
            {!result.receipt && (
              <p className="text-sm text-muted-foreground">
                This measure is outside your district. Your ballot can count for others only.
              </p>
            )}
            <VoteInput
              key={question.id}
              question={question}
              vote={votes[questionId]}
              abstained={abstentions.includes(questionId)}
              personal={!!result.receipt}
              training={practice === "vote" && question.id === "q01"}
              onVote={(choice) => {
                vote(question.id, choice);
                if (practice === "vote" && question.id === "q01" && Array.isArray(choice)) {
                  router.replace("/liquid/votes", { scroll: false });
                }
              }}
            />
          </>
        )}
      </article>
    );
  }

  return (
    <article className="max-w-3xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        {show ? (
          <Button asChild variant="ghost" size="sm" className="-ml-2">
            <Link href={back} replace>
              <ArrowLeft aria-hidden="true" /> Back to My Ballot
            </Link>
          </Button>
        ) : (
          <Button variant="ghost" size="sm" className="-ml-2" onClick={() => router.back()}>
            <ArrowLeft aria-hidden="true" /> {params.get("from") === "city" ? "Back to City Results" : "Back"}
          </Button>
        )}
        <p className="text-sm text-muted-foreground">{closing(paper.closes_in_days)}</p>
      </div>
      <header className="space-y-2.5">
        <p className="liquid-label">{question.label} · {paper.title}</p>
        <h2>{question.title}</h2>
        <blockquote className="border-l-2 border-story-axis pl-4 font-story-serif text-lg leading-relaxed text-story-ink-2 sm:text-xl">
          {question.wording}
        </blockquote>
        <p className="text-xs text-muted-foreground">
          {question.kind} · {paper.eligible_voters} residents of {district}
        </p>
      </header>

      <details className="border-y border-story-rule py-3">
        <summary className="cursor-pointer text-sm font-medium text-story-accent underline-offset-4 hover:underline">
          Arguments for and against, fiscal impact and voting rules
        </summary>
        <p className="mt-3 text-sm leading-relaxed text-muted-foreground">{question.summary}</p>
        <dl className="grid gap-x-8 gap-y-3 pt-2 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted-foreground">Fiscal impact</dt>
            <dd>{question.fiscal}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Placed on the ballot by</dt>
            <dd>{question.placed_by}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Issued to</dt>
            <dd>
              {paper.eligible_voters} residents of {district}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted-foreground">Decided</dt>
            <dd>By a simple majority of the ballots cast</dd>
          </div>
        </dl>
        <div className="grid gap-3 pt-2 text-sm sm:grid-cols-2">
          <div className="liquid-panel p-3">
            <p className="liquid-label">Argument for</p>
            <p className="mt-1 leading-relaxed">{question.argument_for}</p>
          </div>
          <div className="liquid-panel p-3">
            <p className="liquid-label">Argument against</p>
            <p className="mt-1 leading-relaxed">{question.argument_against}</p>
          </div>
        </div>
      </details>

      {result === undefined && (
        <p role="status" className="text-sm text-muted-foreground">Loading this vote…</p>
      )}
      {result === null && (
        <p role="alert" className="text-sm text-muted-foreground">This vote could not be loaded.</p>
      )}

      {result && (
        <>
          <section className="liquid-panel space-y-4 border-story-axis p-4 sm:p-5">
            <div className="space-y-2.5" aria-live="polite">
              <h3 className="liquid-label">Your receipt</h3>
              {result.receipt ? (
                <BallotReceipt
                  directory={directory}
                  receipt={result.receipt}
                  question={question}
                  closed
                />
              ) : (
                <div className="space-y-2 text-sm">
                  <p>
                    This question was outside your district.{" "}
                    {result.inbox.votes_for_others > 0
                      ? "You have no personal vote here, but other people’s votes reached you."
                      : "You have no vote of your own on it."}
                  </p>
                </div>
              )}
            </div>
          </section>

          {result.inbox.votes_for_others > 0 && (
            <section className="space-y-2 rounded-lg bg-accent p-4 text-sm">
              <h3 className="font-semibold">
                {result.inbox.votes_for_others === 1
                  ? "One other person’s vote reached you"
                  : `Votes from ${result.inbox.votes_for_others} other people reached you`}
              </h3>
              <p>
                {result.inbox.answered
                  ? "Your ballot counted for each of them."
                  : "If you skip this question, each voter’s own district representative can vote for them."}
              </p>
              <p className="flex flex-wrap gap-x-3 gap-y-1">
                {result.inbox.held.map((held) => (
                  <Link
                    key={held.voter}
                    href={profileHref(directory, held.voter)}
                    className="underline underline-offset-4"
                  >
                    {personName(directory, held.voter)}
                  </Link>
                ))}
              </p>
            </section>
          )}

          <section className="space-y-3">
            <h3 className="liquid-label">Result</h3>
            <div className="space-y-3">
              <TallyBar label="Direct votes only" tally={result.direct} question={question} />
              {result.representative_tally && (
                <TallyBar label="Direct votes + district representatives" tally={result.representative_tally} question={question} />
              )}
              <TallyBar label="Liquid democracy" tally={result.delegated} question={question} />
            </div>
            <p className="text-sm text-story-ink-2">
              The measure {outcomeLabel(question, result.delegated.winners)}.{" "}
              {result.representative_tally && (
                result.representative_tally.winners.includes("yes") !== result.delegated.winners.includes("yes")
                  ? <strong className="font-semibold">Without delegation, it would have {result.representative_tally.winners.includes("yes") ? "passed" : "failed"} with district representatives covering skipped votes. </strong>
                  : <>Sending all skipped votes to district representatives would have given the same outcome. </>)}
              {result.winner_changed && <>With direct votes alone, it would have {result.direct.winners.includes("yes") ? "passed" : "failed"}.</>}
              {(result.delegated.tiebreak_applied || result.representative_tally?.tiebreak_applied || result.direct.tiebreak_applied) && (
                <span className="text-muted-foreground">
                  {" "}
                  A tie was settled by the seeded tiebreak.
                </span>
              )}
            </p>
            <Concentration directory={directory} result={result} />
          </section>
        </>
      )}
    </article>
  );
}
