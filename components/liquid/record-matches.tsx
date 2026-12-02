"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { recommendDelegatesAction } from "@/actions/delegation-actions";
import { cn } from "@/lib/utils";
import type { DelegateRecommendations, RecordMatch } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { percent, personName } from "./people";
import { PersonLine } from "./person-bits";

const SHOWN = 5;

/**
 * The residents whose votes before the switch agree most with the viewer's
 * on a category, ranked as the city's residents ranked their own delegates.
 * `chosen` is someone the viewer is already considering; they are marked,
 * and reported wherever they rank.
 */
export function RecordMatches({
  category,
  chosen,
  onPick,
  disabled,
}: {
  category: string;
  chosen?: string | null;
  onPick: (person: string) => void;
  disabled?: boolean;
}) {
  const { directory, preset } = useAccount();
  const [result, setResult] = useState<DelegateRecommendations | null>(null);
  const [failed, setFailed] = useState(false);
  const request = JSON.stringify({
    category,
    person: chosen ?? null,
    preset: preset?.id ?? null,
    limit: SHOWN,
  });

  useEffect(() => {
    let current = true;
    setResult(null);
    setFailed(false);
    void recommendDelegatesAction(JSON.parse(request)).then((answer) => {
      if (!current) return;
      if (answer.isSuccess && answer.data) setResult(answer.data);
      else setFailed(true);
    });
    return () => {
      current = false;
    };
  }, [request]);

  let body: React.ReactNode;
  if (failed) {
    body = <p className="text-muted-foreground">The past votes could not be read just now.</p>;
  } else if (!result) {
    body = (
      <p className="flex items-center gap-2 text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Comparing past votes…
      </p>
    );
  } else if (!result.record) {
    body = (
      <p className="text-muted-foreground">
        No past question was checked against this wording, so there is no record to rank anyone
        by.
      </p>
    );
  } else if (result.matches.length === 0) {
    body = (
      <p className="text-muted-foreground">
        You did not vote on any of the {result.record.questions} past questions in this record, so
        nothing tells anyone apart. There is nobody to recommend.
      </p>
    );
  } else {
    const { record } = result;
    const shown = result.matches.some((match) => match.person === chosen);
    body = (
      <>
        <p className="text-muted-foreground">
          {record.source === record.topic ? (
            <>
              {record.questions} past questions were about “{record.topic}”.
            </>
          ) : (
            <>
              “{record.topic}” had {record.own_questions === 0 ? "no" : `only ${record.own_questions}`}{" "}
              past {record.own_questions === 1 ? "question" : "questions"} of its own, so this uses
              the {record.questions} about “{record.source}”.
            </>
          )}{" "}
          You voted on {record.your_votes}. Someone who did not vote counts as disagreeing.
        </p>
        <ul className="space-y-1">
          {result.matches.map((match) => (
            <MatchRow
              key={match.person}
              match={match}
              chosen={match.person === chosen}
              disabled={disabled}
              onPick={onPick}
            />
          ))}
        </ul>
        {chosen && !shown && (
          <p className="text-muted-foreground">
            {result.chosen && result.chosen_rank
              ? `${personName(directory, chosen)} ranks ${ordinal(result.chosen_rank)}: the same vote as you on ${result.chosen.agreed} of ${result.chosen.votes}, lower bound ${percent(result.chosen.lower)}.`
              : `${personName(directory, chosen)} has no votes in the city's record, so they are not ranked.`}
          </p>
        )}
      </>
    );
  }

  return (
    <section className="liquid-panel space-y-2 p-3 text-sm" aria-live="polite">
      <p className="liquid-label">Agree with you most, before the switch</p>
      {body}
      <p className="text-xs text-muted-foreground">
        An illustration: the study&apos;s ranking applied to this made-up city&apos;s past votes,
        not evidence about real voters.
      </p>
    </section>
  );
}

function MatchRow({
  match,
  chosen,
  disabled,
  onPick,
}: {
  match: RecordMatch;
  chosen: boolean;
  disabled?: boolean;
  onPick: (person: string) => void;
}) {
  const { directory } = useAccount();
  return (
    <li>
      <button
        type="button"
        disabled={disabled || chosen}
        onClick={() => onPick(match.person)}
        className={cn(
          "flex w-full items-center justify-between gap-3 rounded-md border border-transparent p-2 text-left hover:border-border hover:bg-accent disabled:cursor-default disabled:hover:border-transparent disabled:hover:bg-transparent",
          chosen && "border-border",
        )}
        title={`Lower end of the 80% credible interval for how often ${personName(directory, match.person)} votes as you do`}
      >
        <PersonLine directory={directory} id={match.person} />
        <span className="shrink-0 text-right text-xs text-muted-foreground">
          <span className="block">
            {match.agreed} of {match.votes} alike
          </span>
          <span className="block">
            {chosen ? "your choice · " : ""}lower bound {percent(match.lower)}
          </span>
        </span>
      </button>
    </li>
  );
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${{ 1: "st", 2: "nd", 3: "rd" }[n % 10] ?? "th"}`;
}
