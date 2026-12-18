"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { cn } from "@/lib/utils";
import { useAppWindow } from "./app-window";
import { percent } from "./people";
import {
  segmentCounts,
  type ReplayFilter, type ReplayRow, type SegmentFilter, type Setup, type VoteGroup,
} from "./representation";

const tones = {
  matched: "bg-liquid-success",
  differed: "bg-[#c17770]",
  own: "bg-[#24599b]",
  proxy: "bg-[#de802f]",
  representative: "bg-[#80502c]",
  uncast: "bg-story-axis",
};
const stripes = "bg-[repeating-linear-gradient(120deg,transparent_0_3px,#ffffff80_3px_5px)]";
const labels = {
  matched: "Matched",
  differed: "Differed",
  own: "Topic delegate",
  proxy: "Personal proxy",
  representative: "District representative",
  chain: "Further down the chain",
  uncast: "Uncast",
};

type Segment = {
  filter: SegmentFilter;
  group: VoteGroup;
  count: number;
  source: keyof typeof labels;
  color: string;
};
export type ChartSetup = Setup & { segments: Segment[]; matched: number; covered: number };

export function chartSetups(rows: ReplayRow[], setups: Setup[]): ChartSetup[] {
  return setups.map((setup) => {
    const counts = segmentCounts(rows, setups, setup.key);
    const segments: Segment[] = [];
    const add = (group: VoteGroup, source: keyof typeof labels) => {
      if (!counts[group]) return;
      segments.push({
        group, filter: `${setup.key}:${group}`, source, count: counts[group],
        color: source === "chain" ? cn(tones[setup.kind], stripes) : tones[source],
      });
    };
    add("matched", "matched");
    add("differed", "differed");
    add("direct", setup.kind);
    add("chain", "chain");
    add("representative", "representative");
    add("uncast", "uncast");
    return { ...setup, segments, matched: counts.matched, covered: rows.length - counts.uncast };
  });
}

export function MetricKey({ setups }: { setups: ChartSetup[] }) {
  const visible = new Set(setups.flatMap(({ segments }) => segments.map(({ source }) => source)));
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
      {(["matched", "differed", "own", "proxy", "chain", "representative", "uncast"] as const).map((key) =>
        visible.has(key) && (
          <span key={key} className="inline-flex items-center gap-1">
            <i aria-hidden className={cn("size-2.5 rounded-xs", key === "chain" ? ["bg-story-muted", stripes] : tones[key])} />
            {labels[key]}
          </span>
        )
      )}
    </div>
  );
}

export function Metric({ label, setup, total, selected, onSelect }: {
  label: "Agreement" | "Voting Coverage";
  setup: ChartSetup;
  total: number;
  selected?: ReplayFilter;
  onSelect: (filter: SegmentFilter) => void;
}) {
  const { host } = useAppWindow();
  const agreement = label === "Agreement";
  const segments = setup.segments.filter(({ group }) =>
    group === "uncast" || agreement === (group === "matched" || group === "differed"));
  const count = agreement ? setup.matched : setup.covered;
  return (
    <div className="min-w-0 tabular-nums" role="group" aria-label={setup.label + " " + label}>
      <div className="text-xs font-semibold @min-[41rem]:sr-only">{label}</div>
      <div className="flex flex-wrap items-baseline justify-between gap-x-1">
        <strong className="text-lg font-semibold tracking-tight">{total ? percent(count / total, 1) : "—"}</strong>
        <span className="text-xs text-story-ink-2 @max-[23rem]:[[data-training=agreement-chart]_&]:sr-only">{count} of {total}</span>
      </div>
      <div className="-my-1 flex h-7 items-center gap-px">
        {!total && <span className="h-3 w-full rounded-sm bg-story-grid" />}
        {segments.map(({ filter, color, count, source }) => {
          const description = `${labels[source]} · ${count} of ${total} (${percent(count / total, 1)})`;
          return (
            <Tooltip.Root key={filter}>
              <Tooltip.Trigger type="button" aria-pressed={selected === filter}
                data-training={filter === "own:differed" ? "differed" : undefined}
                aria-label={`Show votes for ${setup.label} · ${description}`}
                className="group flex h-full min-w-0 cursor-pointer items-center rounded-sm [&:first-child>span]:rounded-l-sm [&:last-child>span]:rounded-r-sm"
                style={{ flex: count }} onClick={() => onSelect(filter)}>
                <span className={cn("h-3 w-full group-hover:brightness-110 group-hover:h-4 group-aria-pressed:ring-2 group-aria-pressed:ring-story-ink group-aria-pressed:ring-offset-1", color)} />
              </Tooltip.Trigger>
              <Tooltip.Portal container={host}>
                <Tooltip.Content sideOffset={2} collisionBoundary={host} collisionPadding={6} hideWhenDetached
                  className="z-50 max-w-[var(--radix-tooltip-content-available-width)] rounded-md bg-story-ink px-2.5 py-1.5 text-xs text-white shadow-sm">
                  {description}
                  <Tooltip.Arrow className="fill-story-ink" />
                </Tooltip.Content>
              </Tooltip.Portal>
            </Tooltip.Root>
          );
        })}
      </div>
    </div>
  );
}
