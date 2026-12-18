"use client";

import { useState } from "react";
import type { MeasureTrace } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { choiceLabel } from "./ballots";
import { percent, personLabel } from "./people";
import { personTones } from "./person-roles";
import { traceLesson } from "./trace-data";
import { useTrainingStep, type TrainingStep } from "./training-bridge";
import { VoteDecision } from "./vote-route-badge";

/** The cutoff and both ballots come from the live tracer. Only the reading
 * steps and the answer belong to the lesson. */
export function useTraceTraining({ original, threshold, reset }: {
  original: MeasureTrace;
  threshold: number;
  reset: () => void;
}) {
  const { directory, practice } = useAccount();
  const [page, setPage] = useState<"measure" | "chain" | "topics" | "try" | "quiz">("measure");
  const [answer, setAnswer] = useState<string>();

  function step(): TrainingStep {
    const example = traceLesson(original);
    if (!example) return {
      index: 2, target: "trace-measure", title: "This example has changed",
      text: <>The recorded vote no longer shows both routes. <strong>Return to All exercises</strong> to try another lesson.</>,
    };
    const { first, second, representative, firstVote, finalVote } = example;
    const normal = percent(original.routing.threshold);
    const trial = percent(example.threshold);
    const name = (id: string) => personLabel(directory, id);

    if (page === "measure") return {
      index: 2, target: "trace-measure", title: "Who votes if you skip?",
      text: "Replay this closed zoo funding measure as if you’d skipped it. We’ll follow your vote using your practice delegates.",
      action: { label: "Follow my vote", onClick: () => setPage("chain") },
    };
    if (page === "chain") return {
      index: 3, target: "trace-chain", title: "The first voter decides",
      text: <>Your tree frog delegate, {name(first)}, voted <strong>{choiceLabel(undefined, firstVote)}</strong>. That ballot counts for you. Why did this topic win?</>,
      action: { label: "See matching topics", onClick: () => setPage("topics") },
      back: () => setPage("measure"),
    };
    if (page === "topics") return {
      index: 4, target: "trace-topics", title: "The narrower topic wins",
      text: <>Both Jev scores clear the {normal} threshold. The tree frog topic ({percent(example.narrow)}) falls inside the broader environment topic ({percent(example.broad)}), so it takes priority.</>,
      action: { label: "Test a higher threshold", onClick: () => setPage("try") },
      back: () => setPage("chain"),
    };
    if (threshold === original.routing.threshold) return {
      index: 5, target: "threshold", title: "Raise the threshold", interactive: true,
      text: <><strong>Select Try {trial}</strong>. The tree frog score will fall below the cutoff. See where your vote goes instead.</>,
      back: () => setPage("topics"),
    };
    if (page !== "quiz") return {
      index: 6, target: "trace-chain", title: "Follow the new chain",
      text: <>At {trial}, only the environment topic qualifies. Follow the arrows from you to {name(second)} and look for a vote.</>,
      action: { label: "Find whose ballot counts", onClick: () => setPage("quiz") },
      back: reset,
    };
    if (answer !== representative) return {
      index: 7, target: "trace-chain", mode: "question", interactive: true, title: "Whose ballot counts?",
      text: !answer ? <><strong>Select the person</strong> in the chain whose ballot counts for you at {trial}.</>
        : answer === directory.viewer
          ? <>You skipped this vote. Follow the arrows and <strong>select the person who voted</strong>.</>
          : <>{name(second)} skipped this vote. <strong>Select the person marked “Voted”</strong>.</>,
      back: () => { setAnswer(undefined); setPage("try"); },
    };
    return {
      index: 7, target: "", mode: "complete", title: "Your representative voted",
      text: <>{name(second)} skipped the vote and had no topic that reached {trial}. With no way to pass your vote on, the chain ended. Your district representative {name(representative)}’s ballot counts.</>,
      extra: (
        <div className="my-3 divide-y rounded-md border text-[0.8125rem]">
          {[
            { cutoff: normal, delegate: first, vote: firstVote },
            { cutoff: trial, delegate: second, vote: finalVote, rep: representative },
          ].map(({ cutoff, delegate, vote, rep }) => (
            <div key={cutoff} className="flex items-center gap-2 p-2">
              <strong className="tabular-nums">{cutoff}</strong>
              <div className="flex flex-1 flex-wrap items-center gap-1">
                <span className={"rounded px-1.5 py-0.5 " + personTones.delegate}>{name(delegate)}</span>
                {rep && <>→ <span className={"rounded px-1.5 py-0.5 " + personTones.representative}>{name(rep)}</span></>}
              </div>
              <VoteDecision choice={vote} />
            </div>
          ))}
        </div>
      ),
      back: () => setAnswer(undefined),
    };
  }

  const current = practice === "trace" && original.question.id === "q11" ? step() : null;
  useTrainingStep("trace", current);
  return current?.mode === "question" ? { answer, choose: setAnswer } : undefined;
}
