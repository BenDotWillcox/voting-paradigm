"use client";

import { useEffect, useState } from "react";
import { Loader2 } from "lucide-react";
import { getScorecardAction } from "@/actions/delegation-actions";
import { cn } from "@/lib/utils";
import type { Scorecard as ScorecardData, ScorecardRow } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { percent, personName, profileHref } from "./people";

const PARTS = [
  { key: "matched", label: "Chose what you would", swatch: "bg-primary" },
  { key: "contrary", label: "Chose something else", swatch: "bg-amber-400" },
  { key: "not_cast", label: "Nothing cast", swatch: "bg-muted-foreground/40" },
] as const;

/**
 * The viewer's fidelity and overhead on the closed questions issued to
 * them, under their delegations as they are now, their district's
 * representative, and one personal proxy. Only who decides the viewer's own
 * vote changes; the rest of the city is as it was.
 */
export function Scorecard() {
  const { scenario, directory, delegations, preset } = useAccount();
  const [result, setResult] = useState<ScorecardData | null>(null);
  const [failed, setFailed] = useState(false);
  const request = JSON.stringify({
    delegations: delegations.map(({ category, delegate }) => ({ category, delegate })),
    threshold: scenario.threshold,
    preset: preset?.id ?? null,
  });

  useEffect(() => {
    let current = true;
    setResult(null);
    setFailed(false);
    void getScorecardAction(JSON.parse(request)).then((answer) => {
      if (!current) return;
      if (answer.isSuccess && answer.data) setResult(answer.data);
      else setFailed(true);
    });
    return () => {
      current = false;
    };
  }, [request]);

  if (failed) {
    return <p className="text-sm text-muted-foreground">The closed votes could not be replayed just now.</p>;
  }
  if (!result) {
    return (
      <p className="flex items-center gap-2 text-sm text-muted-foreground">
        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
        Replaying the votes that have closed…
      </p>
    );
  }

  const { election, proxy } = result;
  const who = (id: string) => (
    <Link href={profileHref(directory, id)} className="underline underline-offset-4">
      {personName(directory, id)}
    </Link>
  );
  const winner = election.candidates.find((entry) => entry.person === election.elected);
  const rows: { row: ScorecardRow; title: string; detail: React.ReactNode }[] = result.rows.map(
    (row) => {
      if (row.arrangement === "own") {
        return {
          row,
          title: "Your delegations",
          detail:
            delegations.length === 0
              ? "You keep every category, so you decide every question."
              : `Your ${delegations.length} ${delegations.length === 1 ? "delegation" : "delegations"} as they are now. Where you keep a question, your own vote counts.`,
        };
      }
      if (row.arrangement === "representative") {
        return {
          row,
          title: "Your district's representative",
          detail: (
            <>
              {who(election.elected)}, elected from {election.candidates.length} residents drawn at
              random, with {winner?.votes ?? 0} of {election.turnout} votes (you voted for{" "}
              {election.viewer_voted_for === election.elected
                ? "them"
                : personName(directory, election.viewer_voted_for)}
              ). Decides every question and votes on {percent(election.office_rate)} of them.
            </>
          ),
        };
      }
      return {
        row,
        title: "One personal proxy",
        detail: proxy ? (
          <>
            {who(proxy.person)}, who voted as you did on {proxy.agreed} of your {proxy.votes}{" "}
            votes before the switch, more than anyone. Your vote goes where theirs went.
          </>
        ) : (
          "You have no votes from before the switch, so nobody can be chosen and you keep everything."
        ),
      };
    },
  );

  return (
    <div className="space-y-5">
      <p className="max-w-prose text-sm text-muted-foreground">
        The {result.questions} closed questions issued to you, replayed three ways. Everyone else
        stays as they were when each paper closed; only who decides your vote changes.{" "}
        <strong className="font-medium text-foreground">Fidelity</strong> is the share where the
        ballot counted for you chose what you would.{" "}
        <strong className="font-medium text-foreground">Overhead</strong> is the share you decide
        yourself. Votes other people hand you are the same in every row, so they are left out.
      </p>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground" aria-label="Key">
        {PARTS.map((part) => (
          <li key={part.key} className="flex items-center gap-1.5">
            <span className={cn("h-2.5 w-2.5 rounded-sm", part.swatch)} aria-hidden="true" />
            {part.label}
          </li>
        ))}
      </ul>

      <ol className="space-y-4">
        {rows.map(({ row, title, detail }) => (
          <li key={row.arrangement} className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
              <p className="font-medium">{title}</p>
              <p className="text-sm tabular-nums">
                <span className="text-muted-foreground">Fidelity</span> {percent(row.fidelity)}
                <span className="mx-2 text-muted-foreground">·</span>
                <span className="text-muted-foreground">Overhead</span> {percent(row.overhead)}
              </p>
            </div>
            <Bar row={row} total={result.questions} />
            <p className="text-sm text-muted-foreground">{detail}</p>
          </li>
        ))}
      </ol>

      <table className="w-full text-left text-sm tabular-nums">
        <caption className="sr-only">The scorecard as numbers</caption>
        <thead className="text-xs text-muted-foreground">
          <tr className="border-b">
            <th className="py-1.5 font-normal">Who decides your vote</th>
            <th className="py-1.5 text-right font-normal">Chose what you would</th>
            <th className="py-1.5 text-right font-normal">Something else</th>
            <th className="py-1.5 text-right font-normal">Nothing cast</th>
            <th className="py-1.5 text-right font-normal">You decided</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(({ row, title }) => (
            <tr key={row.arrangement} className="border-b last:border-0">
              <td className="py-1.5">{title}</td>
              <td className="py-1.5 text-right">{row.matched}</td>
              <td className="py-1.5 text-right">{row.contrary}</td>
              <td className="py-1.5 text-right">{row.not_cast}</td>
              <td className="py-1.5 text-right">{row.decided}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {result.unjudged_categories.length > 0 && (
        <p className="text-xs text-muted-foreground">
          No closed question was checked against{" "}
          {result.unjudged_categories.map((text) => `“${text}”`).join(", ")}, so those stay with you
          here.
        </p>
      )}
      <p className="text-xs text-muted-foreground">
        An illustration: the study&apos;s measures applied to this made-up city, not evidence about
        real voters.
      </p>
    </div>
  );
}

/** One row's questions as matched, contrary and nothing cast, in that order. */
function Bar({ row, total }: { row: ScorecardRow; total: number }) {
  return (
    <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-sm" aria-hidden="true">
      {PARTS.map((part) =>
        row[part.key] > 0 ? (
          <span
            key={part.key}
            className={cn("h-full first:rounded-l-sm last:rounded-r-sm", part.swatch)}
            style={{ width: `${(row[part.key] / total) * 100}%` }}
          />
        ) : null,
      )}
    </div>
  );
}
