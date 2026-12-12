"use client";

import * as React from "react";

import { FigureSelect } from "@/components/liquid/essay/charts/level-toggle";
import { routeQuestion } from "@/lib/liquid/essay/route";
import { INK, seriesColor } from "@/lib/story/palette";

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
  example: string[];
}

/** Show the categories from the example first. Custom selections carry over between questions. */
export function RouterExplorer({
  categories,
  questions,
  threshold,
  initialQuestion,
}: {
  categories: RouterCategory[];
  questions: RouterQuestion[];
  threshold: number;
  initialQuestion: string;
}) {
  const [questionId, setQuestionId] = React.useState(initialQuestion);
  const [custom, setCustom] = React.useState<string[] | null>(null);
  const question = questions.find((entry) => entry.id === questionId) ?? questions[0];
  const held = custom ?? question.example;
  const byKey = new Map(categories.map((category, i) => [category.key, { ...category, score: question.scores[i] }]));
  const scoreOf = (key: string) => byKey.get(key)!.score;
  const parentOf = (key: string) => byKey.get(key)!.parent;
  const textOf = (key: string) => byKey.get(key)!.text;

  const plain = routeQuestion(held, scoreOf, parentOf, threshold, false);
  const rule = routeQuestion(held, scoreOf, parentOf, threshold, true);
  const changed = plain.chosen !== rule.chosen;
  const fits = (key: string) => question.acceptable.includes(key);
  const verdict = rule.chosen === null
    ? held.some(fits)
      ? "The representative keeps the vote, even though a selected category fits."
      : "The representative keeps the vote. None of the selected categories fit."
    : !fits(rule.chosen)
      ? "The chosen category doesn’t fit this question according to the test labels."
      : changed && plain.chosen !== null && plain.chosen === parentOf(rule.chosen) && fits(plain.chosen)
        ? "Both categories fit. The rule gives the vote to the more specific delegate."
        : "The chosen category fits this question according to the test labels.";

  return (
    <div className="@container">
      <h3 className="text-base font-semibold text-story-ink">Which delegate gets this question?</h3>
      <div className="mt-3">
        <FigureSelect
          label="Ballot question" hideLabel
          value={question.id} onChange={setQuestionId}
          options={questions.map((entry) => entry.id)}
          format={(id) => questions.find((entry) => entry.id === id)!.title}
        />
      </div>
      <p className="mt-2 text-sm leading-snug text-story-ink-2">{question.summary}</p>
      <div className="mt-5 flex flex-wrap justify-between gap-1 border-b border-story-grid pb-2 text-xs text-story-muted">
        <span>Category scores</span>
        <span className="flex items-center gap-2 tabular-nums">
          <span aria-hidden="true" className="h-3.5 w-px bg-story-ink" />
          Threshold {threshold.toFixed(2)}
        </span>
      </div>
      <ul>
        {held.map((key) => {
          const score = scoreOf(key);
          const chosen = key === rule.chosen;
          const gaveWay = rule.setAside.includes(key);
          const parent = parentOf(key);
          const status = chosen
            ? changed ? "Gets the vote with the rule" : "Gets the vote either way"
            : gaveWay
              ? plain.chosen === key ? "Wins on score alone" : "Gives way to a narrower category"
              : score < threshold ? "Below threshold" : "Clears the threshold";
          return (
            <li key={key} className="border-b border-story-grid/70 py-3">
              <div className="flex items-start justify-between gap-3 text-sm font-medium text-story-ink">
                <span>{textOf(key)}</span>
                <span className="tabular-nums">{score.toFixed(2)}</span>
              </div>
              <div aria-hidden="true" className="relative my-2 h-2.5 rounded-xs bg-story-grid/50">
                <div
                  className="h-full rounded-xs"
                  style={{ width: `${100 * score}%`, background: chosen ? seriesColor(0) : gaveWay ? INK.secondary : INK.axis }}
                />
                <span className="absolute -inset-y-1 w-px bg-story-ink ring-1 ring-story-surface/60" style={{ left: `${100 * threshold}%` }} />
              </div>
              <p className="text-xs text-story-muted">
                <span className={chosen ? "font-semibold text-story-ink" : undefined}>{status}</span>
                {parent && held.includes(parent) ? ` · Inside “${textOf(parent)}”` : null}
              </p>
            </li>
          );
        })}
      </ul>
      <p className="mt-3 text-sm leading-snug text-story-ink-2" aria-live="polite" aria-atomic="true">
        {held.length ? verdict : "No categories selected. The representative keeps the vote."}
        <span className="sr-only">
          {plain.chosen && ` By score alone, ${textOf(plain.chosen)}.`}
          {rule.chosen && ` With the rule, ${textOf(rule.chosen)}.`}
        </span>
      </p>
      <details className="mt-4 text-[0.8125rem] text-story-ink-2">
        <summary className="cursor-pointer font-medium hover:text-story-ink">Change categories ({held.length} selected)</summary>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-story-muted">Your selection carries over to other questions.</p>
          {custom !== null && (
            <button type="button" onClick={() => setCustom(null)} className="underline underline-offset-4">
              Restore example categories
            </button>
          )}
        </div>
        <div className="mt-2 grid gap-x-6 @min-[36rem]:grid-cols-2">
          {categories.map(({ key, text }) => (
            <label key={key} className="flex cursor-pointer items-start gap-2 border-b border-story-grid/60 py-2 pointer-coarse:min-h-11">
              <input
                type="checkbox"
                className="mt-0.5 size-4 shrink-0 accent-[var(--story-ink)]"
                checked={held.includes(key)}
                onChange={(event) => setCustom(event.target.checked ? [...held, key] : held.filter((item) => item !== key))}
              />
              <span className="grow">{text}{fits(key) && <span className="block text-xs text-story-muted">Fits in the test</span>}</span>
              <span className="text-xs tabular-nums">{scoreOf(key).toFixed(2)}</span>
            </label>
          ))}
        </div>
      </details>
    </div>
  );
}
