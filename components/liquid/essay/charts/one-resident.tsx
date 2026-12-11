"use client";

import * as React from "react";

import { ARRANGEMENTS } from "@/lib/liquid/essay/arrangements";

export interface ResidentProfile {
  id: number;
  district: string;
  representative: number;
  /** Per topic: the share of new questions on which the representative would vote as the resident would (0 to 1). */
  representativeAgree: number[];
  /** Their personal proxy (one person for every topic), or null where they keep everything with their representative. */
  proxy: number | null;
  /** Per topic: the same share for the proxy, or null with no proxy. */
  proxyAgree: number[] | null;
  /** Per topic: the delegate, or null where the resident keeps the topic with their representative. */
  delegate: Array<number | null>;
  /** Per topic: the same share for the delegate, or null where kept. */
  delegateAgree: Array<number | null>;
}

type Stand = "representative" | "proxy" | "delegate";

const STAND_NAMES: Record<Stand, string> = {
  representative: "Representative",
  proxy: "Personal proxy",
  delegate: "Per topic",
};

interface Dot {
  stand: Stand;
  /** Agreement, 0 to 1 */
  value: number;
  title: string;
}

// The label column's width: none on a narrow screen, where each label sits
// above its row, and 11rem from the small breakpoint (the --label variable,
// set on the plot's container)
const LABEL_COLUMN = "var(--label)";
const NUDGE = 4;
// Dots closer than this on the axis (0 to 1) would cover one another
const CLOSE = 0.025;

/**
 * Vertical offsets that keep dots with equal or nearly equal values from
 * hiding one another: dots within `CLOSE` of their neighbour form a group,
 * spread around the row's middle in the order given.
 */
function offsets(dots: Dot[]): number[] {
  const order = dots.map((_, index) => index).sort((a, b) => dots[a].value - dots[b].value || a - b);
  const groups: number[][] = [];
  for (const index of order) {
    const group = groups[groups.length - 1];
    if (group && dots[index].value - dots[group[group.length - 1]].value < CLOSE) group.push(index);
    else groups.push([index]);
  }
  const out = dots.map(() => 0);
  for (const group of groups) {
    const members = [...group].sort((a, b) => a - b);
    members.forEach((index, rank) => {
      out[index] = (rank - (members.length - 1) / 2) * NUDGE * 2;
    });
  }
  return out;
}

/**
 * One resident and their stand-ins: how often their representative, their
 * personal proxy and the person they hand each topic to would vote as they
 * would, over all the scored questions and topic by topic. The first
 * resident is picked by the rule in the caption; the button steps through
 * the rest.
 */
export function OneResidentChart({
  topics,
  questions,
  residents,
}: {
  topics: string[];
  /** New questions per topic behind the agreement. */
  questions: number;
  residents: ResidentProfile[];
}) {
  const [index, setIndex] = React.useState(0);
  const resident = residents[index];
  const delegates = new Set(resident.delegate.filter((value): value is number => value !== null));
  const color: Record<Stand, string> = {
    representative: ARRANGEMENTS.representative_with_direct.color,
    proxy: ARRANGEMENTS.proxy_representative_fallback.color,
    delegate: ARRANGEMENTS.liquid_representative_fallback.color,
  };
  const share = (value: number) => `${Math.round(value * 100)}%`;
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

  // Averaged over the topics, which weigh equally: a topic the resident keeps counts the representative.
  const overall: Dot[] = [
    {
      stand: "representative",
      value: mean(resident.representativeAgree),
      title: `Representative ${resident.representative}`,
    },
    ...(resident.proxy !== null && resident.proxyAgree
      ? [{ stand: "proxy" as const, value: mean(resident.proxyAgree), title: `Personal proxy, resident ${resident.proxy}` }]
      : []),
    ...(delegates.size > 0
      ? [
          {
            stand: "delegate" as const,
            value: mean(resident.delegateAgree.map((value, topic) => value ?? resident.representativeAgree[topic])),
            title: "The people they hand each topic to",
          },
        ]
      : []),
  ];

  const row = (label: React.ReactNode, dots: Dot[], note?: string, strong = false) => {
    const position = (value: number) => `${(value * 100).toFixed(2)}%`;
    const values = dots.map((dot) => dot.value);
    const low = Math.min(...values);
    const high = Math.max(...values);
    const nudge = offsets(dots);
    return (
      <li
        className={`grid grid-cols-1 items-center pt-1 sm:grid-cols-[11rem_1fr] sm:pt-0 ${strong ? "sm:h-10" : "sm:h-8"}`}
      >
        <span className="min-w-0 pr-3 leading-tight">
          {/* A surface halo where a label crosses the grid lines on a narrow screen */}
          <span className={`block truncate text-[0.8125rem] text-story-ink ${strong ? "font-semibold" : ""}`}>
            <span className="bg-story-surface pr-1">{label}</span>
          </span>
          {note ? (
            <span className="block truncate text-[0.6875rem] text-story-muted">
              <span className="bg-story-surface pr-1">{note}</span>
            </span>
          ) : null}
        </span>
        <span className="relative h-6 sm:h-full">
          {dots.length > 1 ? (
            <span
              aria-hidden="true"
              className="absolute top-1/2 h-0.5 -translate-y-1/2 bg-story-axis"
              style={{ left: position(low), width: `calc(${position(high)} - ${position(low)})` }}
            />
          ) : null}
          {dots.map((dot, dotIndex) => (
            <span
              key={dot.stand}
              title={`${dot.title}: ${share(dot.value)}`}
              className="absolute size-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-story-surface"
              style={{
                left: position(dot.value),
                top: `calc(50% + ${nudge[dotIndex]}px)`,
                background: color[dot.stand],
              }}
            />
          ))}
        </span>
      </li>
    );
  };

  const summary = [
    resident.proxy === null ? "would keep their representative over any one proxy" : `personal proxy: resident ${resident.proxy}`,
    delegates.size === 0
      ? "would keep their representative on every topic"
      : `per topic: hands ${resident.delegate.filter((value) => value !== null).length} of ${topics.length} to ${delegates.size} ${delegates.size === 1 ? "person" : "different people"}`,
  ];

  return (
    <div>
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <p className="text-[0.9375rem] text-story-ink">
          <span className="font-semibold">Resident {resident.id}</span>
          <span className="text-story-ink-2">
            {" "}
            · {resident.district} · representative: resident {resident.representative}
          </span>
          <span className="block text-[0.8125rem] text-story-ink-2">{summary.join(" · ")}</span>
        </p>
        <button
          type="button"
          onClick={() => setIndex((index + 1) % residents.length)}
          className="rounded-full px-3 py-1 text-[0.8125rem] text-story-ink-2 ring-1 ring-story-grid hover:text-story-ink hover:ring-story-axis"
        >
          Another resident
        </button>
      </div>
      <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2" aria-label="Legend">
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ background: color.representative }} />
          Their representative
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ background: color.proxy }} />
          Their personal proxy, one person for every topic
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true" className="inline-block size-2.5 rounded-full" style={{ background: color.delegate }} />
          The person they hand that topic to
        </li>
      </ul>
      <div className="relative mt-4 [--label:0rem] sm:[--label:11rem]">
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <div
            key={tick}
            aria-hidden="true"
            className="absolute top-0 bottom-6 w-px bg-story-grid"
            style={{ left: `calc(${LABEL_COLUMN} + (100% - ${LABEL_COLUMN}) * ${tick})` }}
          />
        ))}
        <ul className="relative">
          {row("All eight topics", overall, undefined, true)}
        </ul>
        <ul
          className="relative flex flex-wrap gap-x-3 gap-y-1 pb-1 text-[0.8125rem] text-story-ink-2 tabular-nums"
          // Each item's halo starts a quarter rem early, so its text lines up with the plot
          style={{ marginLeft: `calc(${LABEL_COLUMN} - 0.25rem)` }}
          aria-label="Averaged over the eight topics"
        >
          {overall.map((dot) => (
            <li key={dot.stand} className="flex items-center gap-1.5 bg-story-surface px-1">
              <span aria-hidden="true" className="inline-block size-2 rounded-full" style={{ background: color[dot.stand] }} />
              {STAND_NAMES[dot.stand]}
              <span className="font-semibold text-story-ink">{share(dot.value)}</span>
            </li>
          ))}
        </ul>
        <div className="relative my-1.5 border-t border-story-grid" style={{ marginLeft: 0 }} aria-hidden="true" />
        <ul className="relative space-y-1">
          {topics.map((topic, topicIndex) => {
            const delegate = resident.delegateAgree[topicIndex];
            const dots: Dot[] = [
              {
                stand: "representative",
                value: resident.representativeAgree[topicIndex],
                title: `Representative ${resident.representative}`,
              },
            ];
            if (resident.proxy !== null && resident.proxyAgree) {
              dots.push({
                stand: "proxy",
                value: resident.proxyAgree[topicIndex],
                title: `Personal proxy, resident ${resident.proxy}`,
              });
            }
            if (delegate !== null) {
              dots.push({ stand: "delegate", value: delegate, title: `Resident ${resident.delegate[topicIndex]}` });
            }
            return (
              <React.Fragment key={topic}>
                {row(topic, dots, delegate === null ? "kept with representative" : undefined)}
              </React.Fragment>
            );
          })}
        </ul>
        <div
          className="relative mt-2 h-4 text-[0.6875rem] text-story-muted tabular-nums"
          style={{ marginLeft: LABEL_COLUMN }}
          aria-hidden="true"
        >
          {[0, 25, 50, 75, 100].map((tick) => (
            <span
              key={tick}
              className="absolute top-0"
              style={{
                left: `${tick}%`,
                transform: tick === 0 ? "none" : tick === 100 ? "translateX(-100%)" : "translateX(-50%)",
              }}
            >
              {tick}%
            </span>
          ))}
        </div>
        <p className="mt-1 text-right text-xs text-story-muted">
          How often each would vote as the resident would on a new question ({questions.toLocaleString("en-US")} per
          topic)
        </p>
      </div>
    </div>
  );
}
