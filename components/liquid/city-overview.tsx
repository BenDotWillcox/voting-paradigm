"use client";

import { ArrowRight, ChevronDown } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { CityResults } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { citySummary, SOURCES, type Impact } from "./city-results";
import { updateView } from "./list-view";
import { percent } from "./people";

const sourceStyles = {
  direct: { name: "Voted directly", color: "bg-liquid-incoming" },
  delegate: { name: "Via delegate", color: "bg-[#24599b]" },
  representative: { name: "District representative", color: "bg-[#80502c]" },
  uncast: { name: "Uncast", color: "bg-story-axis" },
};
const action = "inline-flex items-center gap-1 font-medium text-liquid-outgoing hover:underline underline-offset-2";
const number = new Intl.NumberFormat("en-US").format;

export function Outcome({ winners }: { winners: string[] }) {
  const passed = winners.includes("yes");
  return (
    <span className={cn("inline-block rounded-md px-2 py-1 text-xs font-semibold leading-4",
      passed ? "bg-[#d8f2e6] text-[#0b6144]" : "bg-[#fbe0df] text-[#972f38]")}>
      {passed ? "Passed" : "Failed"}
    </span>
  );
}

export function CityOverview({ city, onFilter, onMeasure }: {
  city: CityResults;
  onFilter: (filter: Impact) => void;
  onMeasure: (id: string) => void;
}) {
  const { scenario } = useAccount();
  const params = useSearchParams();
  const explain = params.get("explain") === "1";
  const { counts, issued, newlyCast, affected, switched, changed } = citySummary(city.questions);
  const counted = issued - counts.uncast;
  const example = changed[0];
  const questions = city.questions.length;
  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-x-2 gap-y-1">
        <div className="space-y-1">
          <p className="liquid-label liquid-label-rule">{scenario.city}<span className="hidden @min-[32rem]:inline">· {questions} closed measures</span></p>
          <h2>City Results</h2>
        </div>
        <button type="button" aria-expanded={explain} className={cn(action, "min-h-8 text-xs")}
          onClick={() => updateView({ explain: explain ? null : "1" })}>
          How results work <ChevronDown aria-hidden className={cn("size-4", explain && "rotate-180")} />
        </button>
      </header>
      {explain && (
        <div className="liquid-panel space-y-2 p-4 leading-relaxed text-story-ink-2">
          <p>We count the same {city.papers.length} closed ballots three ways. Residents’ own votes stay fixed.
            Changing your account today leaves these historical results intact.</p>
          <p><strong>Direct only</strong> counts just the votes residents cast for themselves.</p>
          <p><strong>Direct + rep</strong> adds each district representative’s vote in office for residents
            who skipped the question. If the representative also skipped it, those votes stay uncast.</p>
          <p><strong>Liquid</strong> gives the first voter in each resident’s delegation chain priority
            over their district representative. This is the recorded result.</p>
          <button type="button" className={action} onClick={() => onFilter("directOnly")}>
            {city.totals.changed} results differ from direct votes alone <ArrowRight aria-hidden className="size-4" />
          </button>
        </div>
      )}

      <section className="liquid-panel">
        <div className="space-y-1 border-b border-story-rule bg-[var(--ice)]/20 px-4 py-3">
          <h3 className="font-story-serif text-2xl font-medium tracking-tight">What changed with delegation?</h3>
          <p className="text-story-ink-2">We kept direct votes fixed. For skipped votes, we compared delegation with relying on district representatives alone.</p>
        </div>
        <div className="grid divide-y divide-story-rule @min-[39rem]:grid-cols-[0.95fr_1.05fr] @min-[39rem]:divide-x @min-[39rem]:divide-y-0">
          <div className="space-y-2 px-4 py-3">
            <button type="button" className="group flex items-baseline gap-x-2 text-left" onClick={() => onFilter("affected")}>
              <strong className="text-3xl font-semibold tracking-tight tabular-nums">{number(affected)}</strong>
              <span className="font-medium group-hover:underline">individual {affected === 1 ? "vote" : "votes"} changed</span>
              <ArrowRight className="size-4 self-center text-liquid-outgoing" aria-hidden />
            </button>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-[0.8125rem]">
              <button type="button" className={action} onClick={() => onFilter("switched")}>{number(switched)} switched sides</button>
              <button type="button" className={action} onClick={() => onFilter("covered")}>{number(newlyCast)} newly counted</button>
            </div>
          </div>
          <div className="space-y-2 px-4 py-3">
            <button type="button" className="group flex items-baseline gap-x-2 text-left" onClick={() => onFilter("changed")}>
              <strong className="text-3xl font-semibold tracking-tight tabular-nums">{changed.length}</strong>
              <span className="font-medium group-hover:underline">of {questions} outcomes changed</span>
              <ArrowRight className="size-4 self-center text-liquid-outgoing" aria-hidden />
            </button>
            {example && (
              <button type="button" className="group flex flex-wrap items-center gap-x-2 gap-y-1 text-left text-[0.8125rem]"
                onClick={() => onMeasure(example.question_id)}>
                <span className="font-medium text-liquid-outgoing group-hover:underline">{example.title}</span>
                <span className="inline-flex items-center gap-1">
                  <span className="sr-only">Direct plus representative</span>
                  <Outcome winners={example.representative_winners} /><ArrowRight className="size-3.5" aria-hidden />
                  <span className="sr-only">Liquid democracy</span>
                  <Outcome winners={example.winners} />
                </span>
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="space-y-2.5" aria-label="How the city voted">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h3 className="font-story-serif text-2xl font-medium tracking-tight">How {scenario.city} voted</h3>
          <p className="text-xs text-story-ink-2">
            <strong className="text-sm font-semibold text-foreground">{issued ? percent(counted / issued, 1) : "—"} voting coverage</strong>
            {" · "}{number(counted)} of {number(issued)} votes<span className="hidden @min-[24rem]:inline"> counted</span>
          </p>
        </div>
        <div className="flex h-7 gap-px overflow-hidden rounded-md">
          {SOURCES.map((source) => {
            const { name, color } = sourceStyles[source];
            const total = counts[source];
            return total > 0 && (
              <button type="button" key={source} className={cn(color, "cursor-pointer hover:brightness-110 focus-visible:-outline-offset-4")}
                style={{ flex: total }} aria-label={`Show measures · ${name} · ${number(total)} of ${number(issued)}`}
                title={`${name} · ${number(total)} · ${percent(total / issued, 1)}`} onClick={() => onFilter(source)} />
            );
          })}
        </div>
        <div className="grid grid-cols-2 gap-1 @min-[39rem]:grid-cols-[1fr_1fr_1.25fr_0.9fr]">
          {SOURCES.map((source) => (
            <button type="button" key={source} disabled={!counts[source]} onClick={() => onFilter(source)}
              className="group flex min-w-0 items-start gap-1.5 rounded text-left text-xs leading-5 hover:bg-accent/60">
              <span aria-hidden className={cn("mt-1 size-2.5 shrink-0 rounded-xs", sourceStyles[source].color)} />
              <span>
                <span className="block break-words text-story-ink-2 group-hover:underline">{sourceStyles[source].name}</span>
                <span className="font-semibold tabular-nums">{issued ? percent(counts[source] / issued, 1) : "—"}</span>
                <span className="tabular-nums text-muted-foreground"> · {number(counts[source])}</span>
              </span>
            </button>
          ))}
        </div>
      </section>
    </>
  );
}
