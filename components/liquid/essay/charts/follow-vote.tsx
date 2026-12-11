"use client";

import * as React from "react";

import { useReducedMotion } from "@/components/story/chart";
import { ChoiceRow } from "@/components/liquid/essay/charts/level-toggle";
import type { FollowExample, FollowOutcome } from "@/lib/liquid/essay/follow-vote";
import { cn } from "@/lib/utils";

export interface FollowQuestion {
  question: number;
  topic: string;
  /** Examples by outcome, in the order "another resident" steps through. */
  examples: Partial<Record<FollowOutcome, FollowExample[]>>;
}

const OUTCOMES: Array<{ key: FollowOutcome; label: string }> = [
  { key: "own", label: "Votes themself" },
  { key: "delegate", label: "Their delegate votes" },
  { key: "chain", label: "Passed along a chain" },
  { key: "fallback", label: "No one along the chain votes" },
  { key: "kept", label: "Topic kept with their representative" },
];

const word = (choice: "y" | "n") => (choice === "y" ? "Yes" : "No");

interface Node {
  id: number;
  role: string;
  status: string;
  voted: boolean;
}

interface Step {
  /** Nodes shown once this step is reached. */
  nodes: Node[];
  text: string;
}

/** The steps of one example: who is asked, in order, and what happens. */
function stepsOf(example: FollowExample, topic: string): Step[] {
  const resident = example.resident;
  const steps: Step[] = [];
  if (example.outcome === "own") {
    steps.push({
      nodes: [{ id: resident, role: "the resident", status: `votes ${word(example.wants)}`, voted: true }],
      text: `Resident ${resident} votes on this question themself, so their own ballot counts: ${word(example.wants)}.`,
    });
    return steps;
  }
  steps.push({
    nodes: [{ id: resident, role: "the resident", status: "doesn't vote", voted: false }],
    text: `Resident ${resident} doesn't vote on this ${topic.toLowerCase()} question. They would have chosen ${word(example.wants)}.`,
  });
  const representativeNode = (role: string): Node => ({
    id: example.representative,
    role,
    status: example.representativeVoted && example.ballot ? `votes ${word(example.ballot)}` : "absent",
    voted: example.representativeVoted,
  });
  if (example.chain.length === 1) {
    steps.push({
      nodes: [representativeNode("their representative")],
      text: example.representativeVoted
        ? `They kept ${topic.toLowerCase()} with their representative, resident ${example.representative}, who votes ${word(example.ballot ?? "n")}.`
        : `They kept ${topic.toLowerCase()} with their representative, resident ${example.representative}, who is absent: no ballot is counted for them.`,
    });
  } else {
    example.chain.slice(1).forEach((id, offset) => {
      const index = offset + 1;
      const from = example.chain[index - 1];
      const voted = example.voted[index];
      const last = index === example.chain.length - 1;
      let text = `${index === 1 ? `Resident ${from} chose` : `It passes to the person resident ${from} chose,`} resident ${id}, for ${topic.toLowerCase()}. `;
      if (voted && example.ballot) text += `Resident ${id} votes ${word(example.ballot)}, and that ballot counts for resident ${resident}.`;
      else if (!last) text += `Resident ${id} doesn't vote either.`;
      else if (example.end === "loop") {
        text += `Resident ${id} doesn't vote, and their choice for ${topic.toLowerCase()} is resident ${example.loopsTo}, already in the chain: it loops.`;
      } else text += `Resident ${id} doesn't vote, and kept ${topic.toLowerCase()} with their own representative, so the chain ends.`;
      steps.push({
        nodes: [
          {
            id,
            role: index === 1 ? `chosen for ${topic.toLowerCase()}` : "their choice",
            status: voted && example.ballot ? `votes ${word(example.ballot)}` : "doesn't vote",
            voted,
          },
        ],
        text,
      });
    });
    if (example.end !== "voted") {
      steps.push({
        nodes: [representativeNode("fallback: their representative")],
        text: example.representativeVoted
          ? `No one along the chain voted, so resident ${resident}'s representative, resident ${example.representative}, casts the ballot: ${word(example.ballot ?? "n")}.`
          : `No one along the chain voted, and resident ${resident}'s representative is absent: no ballot is counted for them.`,
      });
    }
  }
  steps.push({
    nodes: [],
    text:
      example.ballot === null
        ? `Resident ${resident} would have chosen ${word(example.wants)}; nothing was counted for them.`
        : example.ballot === example.wants
          ? `Resident ${resident} would have chosen ${word(example.wants)}: the ballot counted for them matches them.`
          : `Resident ${resident} would have chosen ${word(example.wants)}: the ballot counted for them is against them.`,
  });
  return steps;
}

/**
 * Follow one resident's ballot on one question, a step at a time, through
 * the example city's real delegations.
 */
export function FollowVote({ questions }: { questions: FollowQuestion[] }) {
  const reduced = useReducedMotion();
  const [questionIndex, setQuestionIndex] = React.useState(0);
  const question = questions[questionIndex];
  const available = OUTCOMES.filter((outcome) => (question.examples[outcome.key]?.length ?? 0) > 0);
  const [outcome, setOutcome] = React.useState<FollowOutcome>("chain");
  const active = available.some((entry) => entry.key === outcome) ? outcome : available[0].key;
  const [pick, setPick] = React.useState(0);
  const pool = question.examples[active] ?? [];
  const example = pool[pick % pool.length];
  const steps = React.useMemo(() => stepsOf(example, question.topic), [example, question.topic]);
  const [rawStep, setStep] = React.useState(0);
  const [playing, setPlaying] = React.useState(false);
  const step = Math.min(rawStep, steps.length - 1);

  const reset = () => {
    setStep(0);
    setPlaying(false);
  };

  React.useEffect(() => {
    if (!playing) return;
    if (reduced) {
      setStep(steps.length - 1);
      setPlaying(false);
      return;
    }
    if (step >= steps.length - 1) {
      setPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStep((current) => current + 1), 1400);
    return () => window.clearTimeout(timer);
  }, [playing, reduced, step, steps.length]);

  const shown = steps.slice(0, step + 1).flatMap((entry) => entry.nodes);
  const finished = step === steps.length - 1;

  return (
    <div>
      <div className="space-y-3">
        <ChoiceRow
          label="Question"
          options={questions.map((_, index) => index)}
          value={questionIndex}
          onChange={(next) => {
            setQuestionIndex(next);
            setPick(0);
            reset();
          }}
          format={(index) => questions[index].topic}
        />
        <ChoiceRow
          label="A resident who"
          options={available.map((entry) => entry.key)}
          value={active}
          onChange={(next) => {
            setOutcome(next);
            setPick(0);
            reset();
          }}
          format={(key) => OUTCOMES.find((entry) => entry.key === key)?.label ?? key}
        />
      </div>

      <div className="mt-5 rounded-md p-4 ring-1 ring-story-grid">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[0.8125rem] text-story-ink-2">
            Scored question {question.question + 1}, on {question.topic.toLowerCase()} · resident {example.resident}
          </p>
          {pool.length > 1 ? (
            <button
              type="button"
              onClick={() => {
                setPick(pick + 1);
                reset();
              }}
              className="rounded-full px-3 py-1 text-[0.8125rem] text-story-ink-2 ring-1 ring-story-grid hover:text-story-ink hover:ring-story-axis"
            >
              Another resident
            </button>
          ) : null}
        </div>
        <ol className="mt-4 flex flex-wrap items-center gap-y-3" aria-label="Where the ballot goes">
          {shown.map((node, index) => (
            <li key={`${node.id}-${index}`} className="flex items-center">
              {index > 0 ? (
                <span aria-hidden="true" className="px-2 text-story-muted">
                  →
                </span>
              ) : null}
              <span
                className={cn(
                  "rounded-md px-3 py-2 text-[0.8125rem] leading-tight",
                  node.voted ? "bg-story-ink text-story-surface" : "ring-1 ring-story-axis text-story-ink"
                )}
              >
                <span className="block font-semibold">Resident {node.id}</span>
                <span className={cn("block text-[0.6875rem]", node.voted ? "opacity-80" : "text-story-muted")}>
                  {node.role}
                </span>
                <span className="block">{node.status}</span>
              </span>
            </li>
          ))}
        </ol>
        <p className="mt-4 min-h-[3rem] text-[0.9375rem] leading-snug text-story-ink" aria-live="polite">
          {steps[step].text}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setStep(Math.max(0, step - 1))}
            disabled={step === 0}
            className="rounded-full px-3 py-1 text-[0.8125rem] text-story-ink-2 ring-1 ring-story-grid enabled:hover:text-story-ink disabled:opacity-40"
          >
            Back
          </button>
          <button
            type="button"
            onClick={() => setStep(Math.min(steps.length - 1, step + 1))}
            disabled={finished}
            className="rounded-full bg-story-ink px-3 py-1 text-[0.8125rem] text-story-surface disabled:opacity-40"
          >
            Next step
          </button>
          <button
            type="button"
            onClick={() => {
              if (finished) setStep(0);
              setPlaying(true);
            }}
            disabled={playing}
            className="rounded-full px-3 py-1 text-[0.8125rem] text-story-ink-2 ring-1 ring-story-grid enabled:hover:text-story-ink disabled:opacity-40"
          >
            {finished ? "Replay" : "Play"}
          </button>
          <span className="self-center text-[0.75rem] text-story-muted tabular-nums">
            Step {step + 1} of {steps.length}
          </span>
        </div>
      </div>
    </div>
  );
}
