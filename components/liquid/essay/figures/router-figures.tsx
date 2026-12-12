import * as React from "react";

import { RouterExplorer } from "@/components/liquid/essay/charts/router-explorer";
import { ThresholdChart, type ThresholdRow } from "@/components/liquid/essay/charts/threshold-chart";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import { routeQuestion } from "@/lib/liquid/essay/route";
import type { RouterData } from "@/lib/liquid/essay/router-data";

/** Figure 11: the zoo example is one of the targeted pairs, separate from the sampled voters. */
export function RoutingFigure({ router, number }: { router: RouterData; number: number }) {
  const category = new Map(router.categories.map((entry, i) => [entry.key, { ...entry, i }]));
  const parentOf = (key: string) => category.get(key)!.parent;
  const label = (key: string | null) => key === null ? "Representative" : category.get(key)!.text;
  const pair = (key: string) => [parentOf(key)!, key];
  const questions = router.questions.map(({ id, title, summary, acceptable, scores, squarely_inside }) => {
    const example = squarely_inside.length
      ? pair(squarely_inside[0])
      : router.cases.find((voter) => voter.question === id)?.keys;
    if (!example) throw new Error(`router.json: no example categories for ${id}`);
    return { id, title, summary, acceptable, scores, example };
  });

  // The nested test places the broad category first, so it also wins exact ties without the rule.
  const nested = router.questions.flatMap((question) => question.squarely_inside.map((key) => {
    const keys = pair(key);
    const score = (name: string) => question.scores[category.get(name)!.i];
    return {
      question: question.id,
      keys,
      plain: routeQuestion(keys, score, parentOf, router.threshold, false).chosen,
      rule: routeQuestion(keys, score, parentOf, router.threshold, true).chosen,
      sample: "Nested pair",
    };
  }));
  const zoo = nested.find((entry) => entry.question === "q11" && entry.rule === "tree_frogs");
  if (!zoo) throw new Error("router.json: missing the zoo example used in the essay");
  const changed = router.cases
    .filter((voter) => voter.plain !== voter.rule)
    .map((voter) => ({ ...voter, sample: "Sampled voter" }));

  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["routing-one"].caption} With the test’s category relationships supplied, the narrower
          delegate received {nested.filter((entry) => entry.rule === entry.keys[1]).length} of {nested.length} votes
          in the nested pairs.
        </>
      }
      method={
        <>
          <p>
            The scores come from {router.model} on {questions.length} ballot questions and {router.categories.length} categories.
            The test author labeled which categories fit and which sit inside others. Scores run from 0 to 1.
            Only selected categories scoring at least {router.threshold.toFixed(2)} qualify.
          </p>
          <p>
            The router sets aside a broad category if a narrower one inside it qualifies. The highest remaining
            score wins. Ties go to the first category listed. If none qualifies, the representative covers the
            vote unless the resident votes directly.
          </p>
          <p>
            The {nested.length} nested examples start with the broad category followed by the narrow one.
            Other questions start with the first sampled voter’s categories. In the separate sample of{" "}
            {router.cases.length} voter cases, the rule changed {changed.length} routes. The table lists the
            nested pairs first, then those changed routes.
          </p>
        </>
      }
      table={{
        caption: "Nested pairs and the sampled voters whose route changed",
        columns: [
          { key: "sample", label: "Test" },
          { key: "question", label: "Question" },
          { key: "keys", label: "Categories and scores in voter order" },
          { key: "plain", label: "Highest score only" },
          { key: "rule", label: "With the rule" },
        ],
        rows: [...nested, ...changed].map((voter) => {
          const question = questions.find((entry) => entry.id === voter.question)!;
          return {
            sample: voter.sample,
            question: question.title,
            keys: voter.keys.map((key) => `${label(key)} (${question.scores[category.get(key)!.i].toFixed(2)})`).join(" · "),
            plain: label(voter.plain),
            rule: label(voter.rule),
          };
        }),
      }}
    >
      <RouterExplorer
        categories={router.categories}
        questions={questions}
        threshold={router.threshold}
        initialQuestion={zoo.question}
      />
    </EssayFigure>
  );
}

/** Figure 12: compare the threshold from the essay against the rest of the recorded sweep. */
export function ThresholdFigure({ router, number }: { router: RouterData; number: number }) {
  const rows: ThresholdRow[] = router.grid.map((row) => ({
    threshold: row.threshold,
    sent: row.correct_delegations + row.false_delegations,
    delegable: row.delegable,
    falseDelegations: row.false_delegations,
    falseKeeps: row.false_keeps,
    cases: row.cases,
  }));
  if (!rows.some((row) => row.threshold === router.threshold)) throw new Error("router.json: missing operating threshold");
  return (
    <EssayFigure
      number={number}
      caption={ESSAY_FIGURES.threshold.caption}
      method={
        <>
          <p>
            Each case pairs a question with a voter’s categories. The test author labeled which categories fit each
            question. A wrong send routes a vote to a category that doesn’t fit. A missed match leaves the vote
            with the representative even though at least one category fits.
          </p>
          <p>
            The lines count cases. In the table, the wrong-send rate uses all votes sent at that threshold.
            The missed-match rate uses the {rows[0].delegable} cases with a fitting category, regardless of
            threshold. The last row measures how often a delegate received the vote.
          </p>
          <p>
            The sweep uses the same recorded scores at all {rows.length} thresholds, with the highest qualifying
            score winning. It isolates the effect of the threshold by leaving out the narrower-category rule.
            Move the slider or select a point on the plot to compare it with the app’s threshold.
          </p>
        </>
      }
      table={{
        caption: "Routing errors at each threshold",
        columns: [
          { key: "threshold", label: "Threshold", numeric: true },
          { key: "cases", label: "Cases", numeric: true },
          { key: "sent", label: "Sent to a delegate", numeric: true },
          { key: "falseDelegations", label: "Wrong sends", numeric: true },
          { key: "delegable", label: "Cases with a fitting category", numeric: true },
          { key: "falseKeeps", label: "Missed matches", numeric: true },
        ],
        rows: rows.map((row) => ({ ...row, threshold: row.threshold.toFixed(2) })),
      }}
    >
      <ThresholdChart rows={rows} operating={router.threshold} />
    </EssayFigure>
  );
}
