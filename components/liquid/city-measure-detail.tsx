"use client";

import { ArrowUpRight, ChevronDown, Map as MapIcon } from "lucide-react";
import type { CityQuestion } from "@/types/delegation";
import { AppLink } from "./app-link";
import { CityMap } from "./city-map";
import { Outcome } from "./city-overview";
import { changedResult } from "./city-results";
import { useAccount } from "./account-provider";
import { findQuestion } from "./ballots";

const control = "inline-flex min-h-8 items-center gap-1.5 text-[0.8125rem] font-medium text-liquid-outgoing hover:underline";

function CountLine({ name, cast, yes, voters, winners }: {
  name: string;
  cast: number;
  yes: number;
  voters: number;
  winners: string[];
}) {
  const no = cast - yes;
  return (
    <div className="grid items-center gap-x-3 gap-y-1.5 text-[0.8125rem] tabular-nums @min-[37rem]:grid-cols-[10rem_1fr_4rem]">
      <span className="font-medium">{name}</span>
      <span className="col-start-2 row-start-1 justify-self-end @min-[37rem]:col-start-3"><Outcome winners={winners} /></span>
      <div className="col-span-2 space-y-1 @min-[37rem]:col-span-1 @min-[37rem]:col-start-2 @min-[37rem]:row-start-1">
        <div className="flex flex-wrap justify-between gap-x-2 text-xs">
          <span className="font-medium text-liquid-success">{yes} Yes</span>
          <span className="font-medium text-[#972f38]">{no} No</span>
          {cast < voters && <span className="text-muted-foreground">{voters - cast} uncast</span>}
        </div>
        <div aria-hidden className="flex h-2 gap-px overflow-hidden rounded-xs">
          {yes > 0 && <span style={{ flex: yes }} className="bg-liquid-success" />}
          {no > 0 && <span style={{ flex: no }} className="bg-[#c17770]" />}
          {cast < voters && <span style={{ flex: voters - cast }} className="bg-story-axis" />}
        </div>
      </div>
    </div>
  );
}

export function CityMeasureDetail({ q, rows, map, onMap }: {
  q: CityQuestion;
  rows: CityQuestion[];
  map: boolean;
  onMap: (id: string | null) => void;
}) {
  const { scenario } = useAccount();
  const question = findQuestion(scenario, q.question_id);
  const sources = [
    ["Direct votes", q.direct_yes, q.cast_direct],
    ["Delegates", q.delegated_yes, q.delegated_count],
    ["District reps", q.liquid_yes - q.direct_yes - q.delegated_yes, q.representative_count],
  ] as const;
  return (
    <div className="space-y-3 border-t border-story-rule bg-story-page/70 p-3 text-left @min-[37rem]:px-5 @min-[37rem]:py-4">
      <p className="max-w-prose text-story-ink-2">{question?.wording}</p>
      <div className="grid gap-4 @min-[52rem]:grid-cols-[minmax(0,1fr)_14rem] @min-[52rem]:gap-7">
        <div className="space-y-3">
          <CountLine name="Direct only" cast={q.cast_direct} yes={q.direct_yes} voters={q.voters} winners={q.direct_winners} />
          <CountLine name="Direct + rep" cast={q.cast_representative} yes={q.representative_yes} voters={q.voters} winners={q.representative_winners} />
          <CountLine name="Liquid democracy" cast={q.cast_delegated} yes={q.liquid_yes} voters={q.voters} winners={q.winners} />
        </div>
        <table className="w-full text-right text-xs tabular-nums">
          <thead className="text-story-ink-2">
            <tr><th scope="col" className="pb-1 text-left font-medium">Liquid votes</th><th scope="col">Yes</th><th scope="col">No</th></tr>
          </thead>
          <tbody>
            {sources.map(([label, yes, total]) => (
              <tr key={label} className="border-t border-story-rule">
                <th scope="row" className="py-1 text-left font-normal">{label}</th><td>{yes}</td><td>{total - yes}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[0.8125rem] leading-relaxed text-story-ink-2">
        {q.flipped_votes || q.newly_cast ? (
          <>
            Compared with direct + rep,{" "}
            {q.flipped_votes > 0 && <strong>{q.flipped_votes} {q.flipped_votes === 1 ? "vote" : "votes"} switched sides</strong>}
            {q.flipped_votes > 0 && q.newly_cast > 0 && " and "}
            {q.newly_cast > 0 && <strong>{q.newly_cast} previously uncast {q.newly_cast === 1 ? "vote counted" : "votes counted"}</strong>}.{" "}
            {changedResult(q) ? "That changed the outcome." : "The outcome stayed the same."}
          </>
        ) : "Every vote matched the direct + rep count."}
        {[q.cast_direct - 2 * q.direct_yes, q.cast_representative - 2 * q.representative_yes, q.cast_delegated - 2 * q.liquid_yes].includes(0)
          && " A tied count uses the simulation’s tiebreak."}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-4">
        <button type="button" className={control} aria-expanded={map} onClick={() => onMap(map ? null : q.question_id)}>
          <MapIcon className="size-4" aria-hidden />{map ? "Hide map" : "Explore on map"}
        </button>
        <AppLink className={control} href={`/liquid/votes/${q.question_id}?from=city`}>
          Full measure and result <ArrowUpRight className="size-4" aria-hidden />
        </AppLink>
      </div>
      {map && (
        <div id="city-measure-map" tabIndex={-1} className="min-w-0 space-y-3 border-t border-story-rule pt-3">
          <div className="grid grid-cols-[1fr_auto] items-center gap-x-2 gap-y-1 @min-[37rem]:grid-cols-[auto_minmax(0,1fr)_auto]">
            <label htmlFor="city-map-question" className="text-xs font-semibold">Measure</label>
            <div className="relative col-span-2 row-start-2 min-w-0 rounded-md border border-input bg-background hover:border-story-axis focus-within:ring-2 focus-within:ring-ring @min-[37rem]:col-span-1 @min-[37rem]:col-start-2 @min-[37rem]:row-start-1 @min-[37rem]:max-w-md">
              {/* Let long titles wrap while keeping the native picker and keyboard controls. */}
              <div aria-hidden className="flex min-h-9 items-center justify-between gap-2 px-2 py-1.5">
                {q.title}<ChevronDown className="size-4 shrink-0" />
              </div>
              <select id="city-map-question" className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                value={q.question_id} onChange={(event) => onMap(event.target.value)}>
                {rows.map((row) => <option key={row.question_id} value={row.question_id}>{row.title}</option>)}
              </select>
            </div>
            <button type="button" onClick={() => onMap(null)} className={control}>Close map</button>
          </div>
          <CityMap questionId={q.question_id} />
        </div>
      )}
    </div>
  );
}
