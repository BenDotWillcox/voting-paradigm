"use client";

import { useState } from "react";
import { useAccount } from "./account-provider";
import type { ChartSetup } from "./replay-metrics";
import type { Outcome, ReplayFilter, ReplayRow, SetupKey } from "./representation";
import { useTrainingStep, type TrainingStep } from "./training-bridge";

type Props = {
  quiz: AgreementQuiz;
  rows: ReplayRow[];
  setups: ChartSetup[];
  filter: ReplayFilter;
  example?: ReplayRow;
  opened?: ReplayRow;
  truncated: boolean;
  reset: () => void;
  closeDetail: () => void;
};

/** A disagreement in the topic column can also come from district fallback. */
export function delegateDisagreed(outcome?: Outcome) {
  return !!outcome?.choice?.length && outcome.agrees === false && !outcome.via_representative;
}

/** Use the scorecard's own cohort and counts. Any setup tied for the
 * most matches is a correct answer, regardless of coverage or row order. */
export function useAgreementQuiz(setups: ChartSetup[]) {
  const { practice } = useAccount();
  const [answer, setAnswer] = useState<SetupKey>();
  const choices = setups.filter((setup) => setup.key !== "preview" ||
    (setup.kind === "proxy" && !setups.some(({ key }) => key === "proxy")));
  const selected = choices.find(({ key }) => key === answer);
  const correct = !!selected && choices.every(({ matched }) => matched <= selected.matched);
  return { choices, selected, setAnswer, choosing: practice === "record" && !correct };
}

export type AgreementQuiz = ReturnType<typeof useAgreementQuiz>;

export function RecordTraining({ quiz, rows, setups, filter, example, opened, truncated, reset, closeDetail }: Props) {
  const { setPractice } = useAccount();
  const { choices, selected, setAnswer } = quiz;
  const topics = setups.findIndex(({ key }) => key === "own");
  const topic = opened?.outcomes[topics];

  let step: TrainingStep;
  if (choices.length < 3 || !rows.some(({ outcomes }) => delegateDisagreed(outcomes[topics]))) {
    step = {
      index: 2, target: "", title: "Restore the sample ballot",
      text: "For this exercise you need three setups and a disagreement with a topic delegate.",
      action: { label: "Restart exercise", onClick: () => setPractice("record") },
    };
  } else if (quiz.choosing || !selected) {
    step = {
      index: 2, target: "agreement-chart", mode: "question", interactive: true,
      title: "Who represented you best?",
      text: selected
        ? <>That’s {selected.matched} of {rows.length}. <strong>Try a row with higher Agreement</strong>.</>
        : <><strong>Select the row with the highest Agreement</strong> on the {rows.length} questions you skipped.</>,
    };
  } else if (opened && delegateDisagreed(topic)) {
    const matched = choices.filter((setup) => opened.outcomes[setups.indexOf(setup)].agrees);
    const takeaway = !matched.length ? "None of the three setups matched you."
      : matched.length === 1 ? "Only the " + matched[0].label.toLowerCase() + " matched you."
      : "Both the proxy and the representative matched you.";
    step = {
      index: 4, mode: "complete", target: "replay-detail-" + opened.id,
      title: opened.question.title,
      text: <>Your topic delegate disagreed with your simulated choice.<br />{takeaway}</>,
      back: closeDetail,
    };
  } else {
    const feedback = !opened ? ""
      : !topic?.choice?.length ? "Nobody cast that vote for you."
      : topic.via_representative ? "Your district representative covered that vote because no delegate in the chain voted."
      : "That delegate matched your simulated choice.";
    let target = "differed";
    const description = selected.kind === "proxy" ? "The suggested proxy covers every topic and" : selected.label;
    let context = feedback || description + " matched you on " + selected.matched + " of " + rows.length + " votes.";
    let prompt = <><strong>Select Differed</strong> in the topic delegates’ Agreement bar to see where votes differ.</>;
    if (example && (filter === "own:differed" || opened)) {
      target = truncated ? "replay-more" : "replay-" + example.id;
      context = feedback || "The building icon marks district fallback.";
      prompt = truncated ? <><strong>Show all questions</strong> to find a delegate’s vote.</>
        : <><strong>Open “{example.question.title}”</strong> to read the ballot question.</>;
    }
    step = {
      index: 3, mode: "hint", target, interactive: true,
      title: "Find a disagreement",
      text: <>{context}<br />{prompt}</>,
      back: () => { reset(); setAnswer(undefined); },
    };
  }

  useTrainingStep("record", step);
  return null;
}
