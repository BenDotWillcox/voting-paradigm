"use client";

import { useEffect, useState } from "react";
import { AppLink as Link } from "./app-link";
import { BallotDeadline } from "./ballot-deadline";
import { BallotReceipt } from "./ballot-receipt";
import { ballotFilter, ballotHref } from "./votes";
import { useRouter } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { QuestionResult } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { BALLOT_TEXT, METHOD_TEXT, optionName as nameOf } from "./ballots";
import { closing, personName, profileHref } from "./people";
import { Concentration, TallyBar, VoteInput } from "./vote-parts";

/** Keep an open ballot neutral. Receipts, context and tallies are only
 * displayed together here once the measure has closed. */
export function VoteDetail({ questionId, show }: { questionId: string; show?: string }) {
  const router = useRouter();
  const { scenario, directory, openVotes, votes, abstentions, vote, closedPaper, error } = useAccount();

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
  const optionName = (id: string) => nameOf(question, id);
  const yesNo = question.ballot_type === "single_choice";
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
            <Link href={back} replace>
              <ArrowLeft aria-hidden /> Back to My Ballot
            </Link>
          </Button>
          <BallotDeadline days={paper.closes_in_days} />
        </div>
        <header className="space-y-3">
          <p className="liquid-label">{question.label} · {district}</p>
          <h2>{question.title}</h2>
          <p className="font-story-serif text-xl leading-relaxed text-story-ink-2 sm:text-[1.375rem]">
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
              onVote={(choice) => vote(question.id, choice)}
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
            <ArrowLeft aria-hidden="true" /> Back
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
          {question.kind} · {BALLOT_TEXT[question.ballot_type]} · {paper.eligible_voters} residents of {district}
        </p>
      </header>

      <details className="border-y border-story-rule py-3">
        <summary className="cursor-pointer text-sm font-medium text-story-accent underline-offset-4 hover:underline">
          {yesNo ? "Arguments for and against, fiscal impact and voting rules" : "About this question and how votes are counted"}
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
            <dd>
              {yesNo ? "Yes or no, " : ""}
              {METHOD_TEXT[question.method]}
            </dd>
          </div>
        </dl>
        {yesNo ? (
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
        ) : (
          <ul className="grid gap-3 pt-2 text-sm sm:grid-cols-2">
            {question.options.map((option) => (
              <li key={option.id} className="liquid-panel p-3">
                <p className="font-medium">{option.name}</p>
                {option.note && <p className="mt-1 text-muted-foreground">{option.note}</p>}
              </li>
            ))}
          </ul>
        )}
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
                  <Link href={`/liquid/trace?question=${encodeURIComponent(question.id)}`} className="text-story-accent underline underline-offset-4">
                    Replay this vote
                  </Link>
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
              <TallyBar label="With delegates and district representatives" tally={result.delegated} question={question} />
              <TallyBar
                label="Direct votes alone"
                tally={result.direct}
                question={question}
              />
            </div>
            <p className="text-sm">
              {result.winner_changed ? (
                <span className="font-medium text-liquid-warning">
                  {result.delegated.winners.map(optionName).join(" / ")} won with delegation and
                  district representation. With direct votes alone,{" "}
                  {result.direct.winners.map(optionName).join(" / ")} would have won.
                </span>
              ) : (
                <span className="text-muted-foreground">
                  {result.delegated.winners.map(optionName).join(" / ")} won, as it would have
                  with direct votes alone.
                </span>
              )}
              {(result.delegated.tiebreak_applied || result.direct.tiebreak_applied) && (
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
