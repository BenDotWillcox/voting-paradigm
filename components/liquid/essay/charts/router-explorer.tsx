"use client";

import * as React from "react";

import { routeQuestion } from "@/lib/liquid/essay/route";
import { INK, seriesColor } from "@/lib/story/palette";
import { cn } from "@/lib/utils";

export interface RouterCategory {
  key: string;
  text: string;
  parent: string | null;
}

export interface RouterQuestion {
  id: string;
  title: string;
  summary: string;
  acceptable: string[];
  scores: number[];
}

const SHOWN = 8;

/**
 * One question, the categories a voter holds, and where the router sends
 * the question: by highest score alone, and with the narrower-category
 * rule. Readers change the question and which categories they hold.
 */
export function RouterExplorer({
  categories,
  questions,
  threshold,
  initialQuestion,
  initialKeys,
}: {
  categories: RouterCategory[];
  questions: RouterQuestion[];
  threshold: number;
  initialQuestion: string;
  initialKeys: string[];
}) {
  const [questionId, setQuestionId] = React.useState(initialQuestion);
  const [held, setHeld] = React.useState<string[]>(initialKeys);
  const [showAll, setShowAll] = React.useState(false);
  const question = questions.find((entry) => entry.id === questionId) ?? questions[0];
  const index = React.useMemo(() => new Map(categories.map((category, position) => [category.key, position])), [categories]);
  const byKey = React.useMemo(() => new Map(categories.map((category) => [category.key, category])), [categories]);
  const scoreOf = (key: string) => question.scores[index.get(key) ?? 0];
  const parentOf = (key: string) => byKey.get(key)?.parent ?? null;
  const textOf = (key: string) => byKey.get(key)?.text ?? key;

  const plain = routeQuestion(held, scoreOf, parentOf, threshold, false);
  const rule = routeQuestion(held, scoreOf, parentOf, threshold, true);

  const ranked = [...categories].sort((a, b) => scoreOf(b.key) - scoreOf(a.key) || a.key.localeCompare(b.key));
  const visible = showAll
    ? ranked
    : ranked.filter((category, rank) => rank < SHOWN || held.includes(category.key));

  const toggle = (key: string) =>
    setHeld((current) => (current.includes(key) ? current.filter((entry) => entry !== key) : [...current, key]));

  const verdict = (chosen: string | null) => {
    if (chosen !== null) return question.acceptable.includes(chosen) ? "the right delegate" : "a wrong delegate";
    return held.some((key) => question.acceptable.includes(key))
      ? "kept, though one of your categories fits"
      : "kept, as none of your categories fits";
  };
  const outcome = (chosen: string | null) =>
    chosen === null
      ? "You keep the decision"
      : `Your delegate for “${textOf(chosen)}” (${scoreOf(chosen).toFixed(2)})`;

  const winner = seriesColor(0);

  return (
    <div>
      <label className="block">
        <span className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase">Question</span>
        <select
          value={question.id}
          onChange={(event) => setQuestionId(event.target.value)}
          className="mt-1.5 block w-full rounded-md bg-story-surface px-3 py-2 text-[0.875rem] text-story-ink ring-1 ring-story-grid"
        >
          {questions.map((entry) => (
            <option key={entry.id} value={entry.id}>
              {entry.title}
            </option>
          ))}
        </select>
      </label>
      <p className="mt-2 text-[0.8125rem] leading-snug text-story-ink-2">{question.summary}</p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        {[
          { name: "Highest score only", result: plain },
          { name: "With the narrower-category rule", result: rule },
        ].map(({ name, result }) => (
          <div key={name} className="rounded-md p-3 ring-1 ring-story-grid">
            <p className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase">{name}</p>
            <p className="mt-1.5 text-[0.875rem] leading-snug font-medium text-story-ink">{outcome(result.chosen)}</p>
            <p className="mt-1 text-[0.75rem] text-story-ink-2">{held.length ? verdict(result.chosen) : "hold a category to route"}</p>
          </div>
        ))}
      </div>

      <div className="mt-5 flex items-baseline justify-between gap-3">
        <p className="text-[0.8125rem] text-story-ink-2">
          Your categories: click to hold or drop one. Scores are the model&apos;s; the line marks the{" "}
          {threshold.toFixed(1)} threshold.
        </p>
      </div>
      <ul className="mt-3 space-y-1.5">
        {visible.map((category) => {
          const score = scoreOf(category.key);
          const isHeld = held.includes(category.key);
          const wins = rule.chosen === category.key;
          const gaveWay = rule.setAside.includes(category.key);
          const fits = question.acceptable.includes(category.key);
          return (
            <li key={category.key}>
              <button
                type="button"
                aria-pressed={isHeld}
                onClick={() => toggle(category.key)}
                className={cn(
                  "grid w-full grid-cols-[minmax(0,1fr)_6rem_2.25rem] items-center gap-2 rounded-md px-2 py-1.5 text-left sm:grid-cols-[minmax(0,1fr)_9rem_2.25rem]",
                  isHeld ? "bg-story-surface ring-1 ring-story-axis" : "hover:bg-story-surface/60"
                )}
              >
                <span className="min-w-0">
                  <span className={cn("block truncate text-[0.8125rem]", isHeld ? "text-story-ink" : "text-story-muted")}>
                    {isHeld ? "● " : "○ "}
                    {category.text}
                  </span>
                  <span className="block text-[0.6875rem] text-story-muted">
                    {[
                      category.parent ? `inside “${textOf(category.parent)}”` : null,
                      fits ? "fits this question" : null,
                      isHeld && wins ? "gets the question" : null,
                      isHeld && gaveWay ? "gives way to a narrower category" : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || " "}
                  </span>
                </span>
                <span className="relative flex h-4 items-center">
                  <span className="absolute inset-y-0 left-0 w-full rounded-[2px] bg-story-grid/50" aria-hidden="true" />
                  <span
                    aria-hidden="true"
                    className="absolute inset-y-0 left-0 rounded-[2px]"
                    style={{
                      width: `${(score * 100).toFixed(1)}%`,
                      background: wins && isHeld ? winner : isHeld ? INK.secondary : INK.axis,
                    }}
                  />
                  <span
                    aria-hidden="true"
                    className="absolute -inset-y-1 w-px"
                    style={{ left: `${threshold * 100}%`, background: INK.primary }}
                  />
                </span>
                <span className="text-right text-[0.6875rem] tabular-nums text-story-ink">{score.toFixed(2)}</span>
              </button>
            </li>
          );
        })}
      </ul>
      <button
        type="button"
        onClick={() => setShowAll(!showAll)}
        className="mt-3 text-[0.8125rem] text-story-ink-2 underline decoration-story-axis underline-offset-4 hover:text-story-ink"
      >
        {showAll ? `Show the top ${SHOWN} and your own` : `Show all ${categories.length} categories`}
      </button>
    </div>
  );
}
