"use client";

import { ChevronDown } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { CityResults } from "@/types/delegation";
import { CityMeasures, useCityNavigation } from "./city-measures";
import { CityOverview } from "./city-overview";
import { CityPower } from "./city-power";
import { citySummary } from "./city-results";
import { updateView } from "./list-view";
import { percent } from "./people";
import { TrendChart } from "./trend-chart";

function CityTrends({ city }: { city: CityResults }) {
  const params = useSearchParams();
  const open = params.get("trends") === "1";
  const series = [
    ["coverage", "Voting coverage"],
    ["direct", "Direct turnout"],
    ["delegate", "Votes via delegates"],
    ["representative", "Votes via representatives"],
    ["largest", "Largest individual share"],
    ["affected", "Individual votes changed"],
    ["outcomes", "Outcomes changed vs. direct + rep"],
    ["directOnly", "Outcomes changed vs. direct only"],
  ] as const;
  const [key, title] = series.find(([id]) => id === params.get("trend")) ?? series[0];
  const percentage = !["affected", "outcomes", "directOnly"].includes(key);
  const points = !open ? [] : city.papers.map((paper) => {
    const tally = citySummary(city.questions.filter((q) => q.ballot_paper === paper.id));
    const value = {
      coverage: paper.turnout_delegated, direct: paper.turnout_direct,
      delegate: paper.delegated_share, representative: paper.representative_share,
      largest: paper.largest_share, affected: tally.affected, outcomes: tally.changed.length, directOnly: paper.changed,
    }[key];
    return { daysAgo: paper.closed_days_ago, value, label: paper.title };
  });
  return (
    <section className="liquid-panel space-y-3 px-4 py-3">
      <h3>
        <button type="button" aria-expanded={open} className="flex w-full items-center justify-between gap-2 text-left"
          onClick={() => updateView({ trends: open ? null : "1" })}>
          <span className="font-story-serif text-2xl font-medium tracking-tight">Explore trends</span>
          <span className="inline-flex items-center gap-2 text-xs text-muted-foreground">
            {city.papers.length} ballots <ChevronDown aria-hidden className={cn("size-4", open && "rotate-180")} />
          </span>
        </button>
      </h3>
      {open && (
        <>
          <label className="flex flex-wrap items-center justify-between gap-2 text-story-ink-2">
            Each point is a different citywide or district ballot.
            <select aria-label="Trend metric" value={key}
              className="h-9 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-xs font-medium"
              onChange={(e) => updateView({ trend: e.target.value })}>
              {series.map(([id, label]) => <option key={id} value={id}>{label}</option>)}
            </select>
          </label>
          <TrendChart title={title} points={points} wholeNumbers={!percentage} format={percentage ? (v) => percent(v, 1) : String}
            tableOpen={params.get("trendTable") === "1"}
            onTableChange={(show) => updateView({ trendTable: show ? "1" : null })} />
        </>
      )}
    </section>
  );
}

export function CityView({ city }: { city: CityResults }) {
  const { navigate, showMeasure, showImpact } = useCityNavigation();
  return (
    <div data-city-results className="@container min-w-0 space-y-5 text-sm [overflow-anchor:none]">
      <CityOverview city={city} onFilter={showImpact} onMeasure={showMeasure} />
      <CityMeasures city={city} navigate={navigate} />
      <CityPower city={city} onMeasure={showMeasure} />
      <CityTrends city={city} />
    </div>
  );
}
