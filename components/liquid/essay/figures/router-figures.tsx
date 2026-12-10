import * as React from "react";

import { RouterExplorer } from "@/components/liquid/essay/charts/router-explorer";
import { ThresholdChart, type ThresholdRow } from "@/components/liquid/essay/charts/threshold-chart";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import type { RouterData } from "@/lib/liquid/essay/router-data";

/** Figure 10: one question routed for a voter's own categories. */
export function RoutingFigure({ router, number }: { router: RouterData; number: number }) {
  // The first voter case the narrower-category rule sends somewhere else.
  const example = router.cases.find((voter) => voter.plain !== voter.rule);
  if (!example) throw new Error("router.json: no case where the narrower-category rule changes the route");
  const textOf = new Map(router.categories.map((category) => [category.key, category.text]));
  const nested = router.categories.filter((category) => category.parent !== null).length;
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["routing-one"].caption} Scores are the recorded judgments of {router.model} in the router
          test: {router.questions.length} ballot questions against a pool of {router.categories.length} voter-style
          categories, {nested} of them inside a broader one. It opens on the first of the test&apos;s voter cases that
          the narrower-category rule routes differently.
        </>
      }
      table={{
        caption: "The test's voter cases where the narrower-category rule changes the route",
        columns: [
          { key: "question", label: "Question" },
          { key: "keys", label: "Voter's categories, in order" },
          { key: "plain", label: "Highest score only" },
          { key: "rule", label: "With the rule" },
        ],
        rows: router.cases
          .filter((voter) => voter.plain !== voter.rule)
          .map((voter) => ({
            question: router.questions.find((question) => question.id === voter.question)?.title ?? voter.question,
            keys: voter.keys.map((key) => textOf.get(key) ?? key).join("; "),
            plain: voter.plain === null ? "kept" : (textOf.get(voter.plain) ?? voter.plain),
            rule: voter.rule === null ? "kept" : (textOf.get(voter.rule) ?? voter.rule),
          })),
      }}
    >
      <RouterExplorer
        categories={router.categories}
        questions={router.questions.map(({ id, title, summary, acceptable, scores }) => ({
          id,
          title,
          summary,
          acceptable,
          scores,
        }))}
        threshold={router.threshold}
        initialQuestion={example.question}
        initialKeys={example.keys}
      />
    </EssayFigure>
  );
}

/** Figure 11: false delegations against false keeps as the threshold moves. */
export function ThresholdFigure({ router, number }: { router: RouterData; number: number }) {
  const rows: ThresholdRow[] = router.grid.map((row) => ({
    threshold: row.threshold,
    sent: row.correct_delegations + row.false_delegations,
    delegable: row.delegable,
    falseDelegations: row.false_delegations,
    falseKeeps: row.false_keeps,
    coverage: row.coverage,
  }));
  const cases = router.grid[0]?.cases ?? 0;
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES.threshold.caption} Counted over the router test&apos;s {cases} voter cases with plain
          highest-score routing, recomputed from the recorded scores by the evaluation&apos;s own code. A false
          delegation sends a question to a category it is not about; a false keep holds it back although one of the
          voter&apos;s categories fits.
        </>
      }
      table={{
        caption: "Routing errors at each threshold",
        columns: [
          { key: "threshold", label: "Threshold", numeric: true },
          { key: "sent", label: "Sent to a delegate", numeric: true },
          { key: "falseDelegations", label: "False delegations", numeric: true },
          { key: "falseKeeps", label: "False keeps", numeric: true },
        ],
        rows: rows.map((row) => ({
          threshold: row.threshold.toFixed(2),
          sent: row.sent,
          falseDelegations: row.falseDelegations,
          falseKeeps: row.falseKeeps,
        })),
      }}
    >
      <ThresholdChart rows={rows} operating={router.threshold} />
    </EssayFigure>
  );
}
