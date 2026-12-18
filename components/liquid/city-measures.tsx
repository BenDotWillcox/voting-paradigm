"use client";

import { Fragment, useLayoutEffect, useRef } from "react";
import { useSearchParams } from "next/navigation";
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronDown, Map as MapIcon, Search } from "lucide-react";
import { cn } from "@/lib/utils";
import type { CityResults } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { CityMeasureDetail } from "./city-measure-detail";
import { Outcome } from "./city-overview";
import { changedResult, cityMeasures, impactLabels, isSource, margin, measurePage, votesFor, type CitySort, type Impact } from "./city-results";
import { updateView } from "./list-view";
import { ago } from "./people";

const BATCH = 6;
const select = "h-9 min-w-0 max-w-full rounded-md border border-input bg-background px-2 text-xs font-medium hover:border-story-axis";
const action = "inline-flex min-h-8 items-center justify-center gap-1 rounded-md text-xs font-medium text-liquid-outgoing hover:underline";
const clearSelection = { measure: null, map: null, person: null, mode: null, lines: null };
const reset = { ...clearSelection, place: null, filter: null, find: null, sort: null, dir: null, page: null };

export type Navigate = (changes: Record<string, string | null>, target: string) => void;

// Wait for Next to render the requested row before measuring it. Map content
// arrives later, so the scroll target is its persistent measure selector.
export function useCityNavigation() {
  const params = useSearchParams();
  const pending = useRef<string | null>(null);
  function reveal(id: string) {
    const node = document.getElementById(id);
    const panel = node?.closest('[aria-label="Account content"]');
    if (panel && node) {
      node.focus({ preventScroll: true });
      panel.scrollTop += node.getBoundingClientRect().top - panel.getBoundingClientRect().top - 14;
    }
  }
  useLayoutEffect(() => {
    if (pending.current) {
      reveal(pending.current);
      pending.current = null;
    }
  }, [params]);
  const navigate: Navigate = (changes, target) => {
    const before = window.location.search;
    updateView(changes);
    if (window.location.search === before) reveal(target);
    else pending.current = target;
  };
  const showMeasure = (id: string) => navigate({ ...reset, measure: id }, "result-" + id);
  const showImpact = (filter: Impact) => {
    const byCount = isSource(filter) || ["affected", "switched", "covered"].includes(filter);
    navigate({ ...reset, filter, sort: byCount ? "impact" : null, dir: byCount ? "desc" : null }, "city-measures");
  };
  return { showMeasure, showImpact, navigate };
}

function impactTitle(filter: Impact | null) {
  if (isSource(filter)) return { direct: "Direct votes", delegate: "Delegate votes", representative: "Rep votes", uncast: "Uncast" }[filter];
  if (filter === "covered") return "Newly cast";
  if (filter === "switched") return "Switched";
  return "Votes changed";
}

export function CityMeasures({ city, navigate }: { city: CityResults; navigate: Navigate }) {
  const { directory } = useAccount();
  const params = useSearchParams();
  const places = [...new Set(city.questions.map((q) => q.jurisdiction))];
  const place = places.find((id) => id === params.get("place")) ?? "";
  const impact = (Object.keys(impactLabels) as Impact[]).find((key) => params.get("filter") === key) ?? null;
  const search = params.get("find") ?? "";
  const columns: [CitySort, string][] = [
    ["title", "Measure"], ["direct", "Direct only"], ["baseline", "Direct + rep"],
    ["liquid", "Liquid"], ["margin", "Margin"], ["impact", impactTitle(impact)],
  ];
  const sort = columns.find(([key]) => key === params.get("sort"))?.[0] ?? "newest";
  const descending = params.get("dir") === "desc";
  const rows = cityMeasures(city.questions, { place, impact, search, sort, descending });
  const selected = rows.findIndex((q) => q.question_id === params.get("measure"));
  const { start, end, page } = measurePage(rows.length, selected, Number(params.get("page")), BATCH);
  const filtered = !!(impact || place || search || sort !== "newest" || descending);
  const map = params.get("map") === "1";
  function change(changes: Record<string, string | null>) {
    updateView({ ...clearSelection, page: null, ...changes });
  }
  function order(key: CitySort) {
    change({ sort: key === "newest" ? null : key, dir: (key === sort ? !descending : key === "impact") ? "desc" : null });
  }
  function openRow(index: number, openMap = false) {
    const id = rows[index].question_id;
    const closing = selected === index && (!openMap || map);
    if (closing) {
      change({ page: String(page) });
      return;
    }
    navigate({
      measure: id, page: null, map: openMap ? "1" : null, person: null,
      ...(!openMap && { mode: null, lines: null }),
    }, openMap ? "city-measure-map" : "result-" + id);
  }
  function goTo(next: number) {
    navigate({ ...clearSelection, page: String(next) }, "city-measures");
  }
  return (
    <section id="city-measures" tabIndex={-1} className="min-w-0 space-y-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0">
        <h3 className="font-story-serif text-2xl font-medium tracking-tight">Closed measures</h3>
        <div className="flex min-h-8 items-center gap-3">
          <span className="text-xs tabular-nums text-muted-foreground" role="status">{rows.length} of {city.questions.length} measures</span>
          {filtered && <button type="button" className={action} onClick={() => change(reset)}>Reset filters</button>}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <label className="relative min-w-0 flex-1 basis-44">
          <Search aria-hidden className="absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <input type="search" aria-label="Search measures" placeholder="Find a measure" value={search}
            onChange={(e) => change({ find: e.target.value || null })} className="h-9 w-full rounded-md border border-input bg-background pl-8 pr-2 text-sm" />
        </label>
        <select aria-label="Jurisdiction" className={cn(select, "grow @min-[40rem]:grow-0")}
          value={place} onChange={(e) => change({ place: e.target.value || null })}>
          <option value="">All jurisdictions</option>
          {places.map((id) => <option key={id} value={id}>{id === "city" ? "Citywide" : directory.jurisdictions.get(id) ?? id}</option>)}
        </select>
        <select aria-label="Filter measures" value={impact ?? ""} className={cn(select, "grow @min-[40rem]:grow-0", impact && "border-primary bg-accent")}
          onChange={(e) => change({ filter: e.target.value || null, sort: null, dir: null })}>
          <option value="">All results</option>
          {(Object.keys(impactLabels) as Impact[]).map((key) => <option key={key} value={key}>{impactLabels[key]}</option>)}
        </select>
        <div className="flex grow basis-40 gap-1 @min-[43rem]:hidden">
          <select aria-label="Sort measures by" className={cn(select, "w-0 flex-1")} value={sort} onChange={(e) => order(e.target.value as CitySort)}>
            <option value="newest">Closed date</option>
            {columns.map(([id, name]) => <option key={id} value={id}>{name}</option>)}
          </select>
          <button type="button" aria-label="Reverse sort order" className={select} onClick={() => order(sort)}>
            {descending ? <ArrowDown aria-hidden className="size-4" /> : <ArrowUp aria-hidden className="size-4" />}
          </button>
        </div>
      </div>
      {rows.length ? (
        <div className="liquid-panel [overflow-wrap:anywhere]">
          <table className="block w-full table-fixed text-center @min-[43rem]:table" aria-label="Three ways to count each closed measure">
            <thead className="hidden @min-[43rem]:table-header-group">
              <tr className="text-xs text-story-ink-2">
                {columns.map(([key, name]) => {
                  const Icon = key === sort ? descending ? ArrowDown : ArrowUp : ArrowUpDown;
                  return (
                    <th key={key} scope="col" aria-sort={sort === key ? descending ? "descending" : "ascending" : undefined}
                      className={cn("font-medium", key === "title" && "w-[30%] pl-3 text-left", key === "margin" && "w-[10%]")}>
                      <button type="button" onClick={() => order(key)} className="inline-flex min-h-11 items-center gap-1 hover:underline">
                        {name} <Icon aria-hidden className={cn("size-3 shrink-0", key !== sort && "opacity-60")} />
                      </button>
                    </th>
                  );
                })}
                <th scope="col" className="w-14 font-medium">Map</th>
              </tr>
            </thead>
            <tbody className="block @min-[43rem]:table-row-group">
              {rows.slice(start, end).map((q, offset) => {
                const index = start + offset;
                const id = q.question_id;
                const open = selected === index;
                const votes = margin(q);
                const amt = votesFor(q, impact);
                return (
                  <Fragment key={id}>
                    <tr id={"result-" + id} tabIndex={-1} className={cn("grid grid-cols-3 items-center gap-y-2 border-t border-story-rule px-3 py-3 @min-[43rem]:table-row",
                      open ? "bg-accent" : changedResult(q) && "bg-[var(--ice)]/20")}>
                      <th scope="row" className="col-span-3 text-left font-medium @min-[43rem]:py-2.5 @min-[43rem]:pl-3">
                        <button type="button" aria-expanded={open} className="flex min-h-9 w-full items-center gap-1.5 text-left hover:underline"
                          onClick={() => openRow(index)}>
                          <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-story-accent", open && "rotate-180")} />
                          <span>
                            {q.title}
                            <span className="block text-xs font-normal text-muted-foreground">
                              {q.jurisdiction === "city" ? "Citywide" : directory.jurisdictions.get(q.jurisdiction)} · {ago(q.closed_days_ago)}
                            </span>
                          </span>
                        </button>
                      </th>
                      {[q.direct_winners, q.representative_winners, q.winners].map((winners, i) => (
                        <td key={i}>
                          <span className="mb-1 block text-xs text-story-ink-2 @min-[43rem]:sr-only">{columns[i + 1][1]}</span>
                          <Outcome winners={winners} />
                        </td>
                      ))}
                      <td className="text-xs tabular-nums @min-[43rem]:text-sm">
                        <span className="block text-muted-foreground @min-[43rem]:sr-only">Margin</span>
                        {votes === 0 ? "Tie" : <>{votes}<span className="@min-[43rem]:sr-only"> {votes === 1 ? "vote" : "votes"}</span></>}
                      </td>
                      <td className="text-xs tabular-nums @min-[43rem]:text-sm">
                        <span className="block text-muted-foreground @min-[43rem]:sr-only">{impactTitle(impact)}</span>{amt}
                      </td>
                      <td>
                        <button type="button" aria-label={`${open && map ? "Hide" : "Show"} map for ${q.title}`} aria-expanded={open && map}
                          className={cn(action, "min-h-9 min-w-9 hover:bg-accent")} onClick={() => openRow(index, true)}>
                          <MapIcon aria-hidden className="size-4" /><span className="@min-[43rem]:hidden">Map</span>
                        </button>
                      </td>
                    </tr>
                    {open && (
                      <tr className="block @min-[43rem]:table-row">
                        <td colSpan={7} className="block @min-[43rem]:table-cell">
                          <CityMeasureDetail q={q} rows={rows} map={map} onMap={(target) => {
                            if (target) openRow(rows.findIndex((item) => item.question_id === target), true);
                            else {
                              navigate({ map: null, person: null, lines: null, mode: null }, "result-" + id);
                            }
                          }} />
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : <p className="text-sm text-muted-foreground">No measures match. Try a different search or reset the filters.</p>}
      {rows.length > BATCH && (
        <nav aria-label="Measure pages" className="flex items-center justify-between gap-1 text-xs">
          <button type="button" className={cn(action, "disabled:text-muted-foreground disabled:no-underline")} disabled={!start} onClick={() => goTo(page - 1)}>← Previous</button>
          <span className="tabular-nums text-muted-foreground">{start + 1}–{end} of {rows.length}</span>
          <button type="button" className={cn(action, "disabled:text-muted-foreground disabled:no-underline")} disabled={end >= rows.length} onClick={() => goTo(page + 1)}>Next →</button>
        </nav>
      )}
    </section>
  );
}
