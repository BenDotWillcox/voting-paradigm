"use client";

import { ArrowUpRight, ChevronDown, Landmark, Map as MapIcon, UsersRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { cn } from "@/lib/utils";
import type { CityQuestion, CityResults } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink } from "./app-link";
import { CityHomes } from "./city-map";
import { concentration, rankDecisions, type DecisionMaker, type PowerRole } from "./city-power-data";
import { updateView } from "./list-view";
import { percent, personHome, personLabel, personName, profileHref } from "./people";
import { PersonAvatar } from "./person-bits";

type MeasureLink = { onMeasure: (id: string) => void };
const LINK = "font-medium text-liquid-outgoing underline-offset-2 hover:underline";
const NUMBER = new Intl.NumberFormat("en-US");
const LIMIT = 3;

const setups = [
  { key: "direct_largest_share", name: "Direct only", color: "bg-slate-500" },
  { key: "representative_largest_share", name: "Direct + rep", color: "bg-[#80502c]" },
  { key: "largest_share", name: "Liquid", color: "bg-[#24599b]" },
] as const;

function Share({ value, color }: { value: number; color: string }) {
  return (
    <td className="px-2 py-2 text-right font-medium tabular-nums @min-[30rem]:px-4">
      <div className="flex items-center justify-end gap-2">
        <div aria-hidden className="hidden h-2 flex-1 rounded-sm bg-story-grid/60 @min-[30rem]:block">
          <div className={cn("h-full rounded-sm", color)} style={{ width: percent(value, 3) }} />
        </div>
        <span className="w-14">{percent(value, 1)}</span>
      </div>
    </td>
  );
}

function Peak({ question, onMeasure, children }: MeasureLink & { question: CityQuestion; children: React.ReactNode }) {
  const { directory } = useAccount();
  const person = question.largest_resolver;
  if (!person) return null;
  const held = Math.round(question.largest_share * question.voters);
  const decision = question.decisions.find((entry) => entry.person === person);
  const office = decision?.representative ?? 0;
  const delegated = decision?.delegated ?? 0;
  const place = directory.jurisdictions.get(question.jurisdiction);
  return (
    <div className="rounded-b-lg border-t bg-story-page/60 px-3 pt-2 pb-1 @min-[30rem]:px-4">
      <p className="leading-relaxed">
        <span className="font-medium">Liquid peak</span> ·{" "}
        <AppLink className={LINK} href={profileHref(directory, person)}>{personLabel(directory, person)}</AppLink>{" "}
        decided <strong className="font-semibold">{held} of {question.voters}</strong> votes on{" "}
        <button type="button" className={cn(LINK, "text-left underline decoration-story-axis")} onClick={() => onMeasure(question.question_id)}>
          {question.title}
        </button>{" "}in {place}.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-3 text-xs">
        <span className="py-1 text-muted-foreground">
          {[office && `${office} as representative`, delegated && `${delegated} as delegate`,
            held > office + delegated && "1 for themselves"].filter(Boolean).join(" · ")}
        </span>
        {children}
      </div>
    </div>
  );
}

function Decisions({ entry, role, onMeasure }: MeasureLink & { entry: DecisionMaker; role: PowerRole }) {
  const { directory } = useAccount();
  const all = useSearchParams().get("powerMeasures") === "all";
  const rows = [...entry.measures].sort((a, b) => b[role] - a[role]);
  return (
    <div className="border-t bg-story-page/60 px-3 pb-2">
      <table className="w-full table-fixed text-xs tabular-nums">
        <thead>
          <tr className="text-right text-muted-foreground">
            <th scope="col" className="py-2 text-left font-medium">Measure</th>
            <th scope="col" className="w-[3.7rem] font-medium">In office</th>
            <th scope="col" className="w-16 font-medium">Delegate</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, all ? undefined : LIMIT).map(({ question, representative, delegated }) => (
            <tr key={question.question_id} className="border-t text-right">
              <th scope="row" className="text-left">
                <button type="button" onClick={() => onMeasure(question.question_id)}
                  className={cn(LINK, "min-h-9 w-full py-1.5 text-left [overflow-wrap:anywhere]")}>
                  {question.title}
                </button>
              </th>
              <td>{representative || "—"}</td>
              <td>{delegated || "—"}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className="border-t text-right font-semibold">
            <th scope="row" className="py-2 text-left font-semibold">All measures</th>
            <td>{NUMBER.format(entry.representative)}</td>
            <td>{NUMBER.format(entry.delegated)}</td>
          </tr>
        </tfoot>
      </table>
      <div className="flex flex-wrap items-center justify-between gap-x-4 text-xs">
        {rows.length > LIMIT && (
          <button type="button" aria-expanded={all} className={cn(LINK, "min-h-8")}
            onClick={() => updateView({ powerMeasures: all ? null : "all" })}>
            {all ? "Show fewer measures" : `Show all ${rows.length} measures`}
          </button>
        )}
        <AppLink className={cn(LINK, "inline-flex min-h-8 items-center gap-1")}
          aria-label={`View profile for ${personLabel(directory, entry.person)}`} href={profileHref(directory, entry.person)}>
          View profile <ArrowUpRight aria-hidden className="size-3.5" />
        </AppLink>
      </div>
    </div>
  );
}

function Ranking({ people, role, onMeasure }: MeasureLink & { people: DecisionMaker[]; role: PowerRole }) {
  const { directory } = useAccount();
  const params = useSearchParams();
  const office = role === "representative";
  const Icon = office ? Landmark : UsersRound;
  const countKey = office ? "powerReps" : "powerDelegates";
  const requested = Number(params.get(countKey));
  const limit = Number.isSafeInteger(requested) ? Math.max(LIMIT, requested) : LIMIT;
  const title = office ? "District representatives" : "Voluntary delegates";
  return (
    <section className="liquid-panel min-w-0 self-start">
      <h4 className="flex items-center gap-2 border-b px-3 py-2.5 font-semibold">
        <Icon aria-hidden className={cn("size-4 shrink-0", office ? "text-[#80502c]" : "text-[#24599b]")} /> {title}
      </h4>
      {!people.length && <p className="p-3 text-sm text-muted-foreground">No votes for others in this role.</p>}
      <ol className="divide-y">
        {people.slice(0, limit).map((entry) => {
          const token = role + ":" + entry.person;
          const open = params.get("powerOpen") === token;
          const measures = entry.measures.filter((item) => item[role]).length;
          return (
            <li key={entry.person}>
              <button type="button" aria-expanded={open}
                onClick={() => updateView({ powerOpen: open ? null : token, powerMeasures: null })}
                className="flex w-full items-center gap-2 px-3 py-2 text-left hover:bg-accent aria-expanded:bg-accent">
                <PersonAvatar id={entry.person} directory={directory} size="sm" />
                <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
                  <span className="block font-medium">{personName(directory, entry.person)}</span>
                  <span className="block text-xs text-muted-foreground">
                    {personHome(directory, entry.person)} · {measures} {measures === 1 ? "measure" : "measures"}
                  </span>
                </span>
                <span className="shrink-0 font-semibold tabular-nums">
                  {NUMBER.format(entry[role])} <span className="text-xs font-normal text-muted-foreground">{entry[role] === 1 ? "vote" : "votes"}</span>
                </span>
                <ChevronDown aria-hidden className={cn("size-4 shrink-0 text-story-accent", open && "rotate-180")} />
              </button>
              {open && <Decisions entry={entry} role={role} onMeasure={onMeasure} />}
            </li>
          );
        })}
      </ol>
      {people.length > LIMIT && (
        <div className="flex flex-wrap justify-between gap-x-3 border-t px-3 text-xs">
          {limit < people.length && (
            <button type="button" className={cn(LINK, "min-h-10")} onClick={() => updateView({ [countKey]: String(limit + 8) })}>
              Show more {office ? "representatives" : "delegates"} ({limit} of {people.length})
            </button>
          )}
          {limit > LIMIT && (
            <button type="button" className={cn(LINK, "min-h-10")} onClick={() => updateView({ [countKey]: null })}>Show fewer</button>
          )}
        </div>
      )}
    </section>
  );
}

export function CityPower({ city, onMeasure }: MeasureLink & { city: CityResults }) {
  const { directory } = useAccount();
  const params = useSearchParams();
  const citywide = city.questions.filter((row) => row.jurisdiction === "city");
  const local = city.questions.filter((row) => row.jurisdiction !== "city");
  const scopes = [
    { id: "city", label: "Citywide measures", rows: citywide },
    { id: "districts", label: "District measures", rows: local },
    { id: "all", label: "All measures", rows: city.questions },
    ...[...new Set(local.map((row) => row.jurisdiction))].map((id) => ({
      id, label: directory.jurisdictions.get(id) ?? id, rows: local.filter((row) => row.jurisdiction === id),
    })),
  ].filter(({ rows }) => rows.length);
  const scope = scopes.find(({ id }) => id === params.get("powerScope")) ?? scopes[0];
  if (!scope) return null;
  const peak = concentration(scope.rows, "largest_share");
  const showDistrict = scope.id === "city";
  const other = concentration(showDistrict ? local : citywide, "largest_share");
  const ranks = rankDecisions(scope.rows);
  const map = params.get("powerMap") === "open";
  const select = (id: string) => updateView({
    powerScope: id === "city" ? null : id, powerOpen: null, powerMeasures: null, powerReps: null, powerDelegates: null,
  });

  return (
    <section aria-labelledby="city-power-title" className="@container space-y-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="city-power-title" className="font-story-serif text-2xl font-medium tracking-tight">Who held the most voting power?</h3>
        <select aria-label="Measures for voting power" className="h-9 max-w-full rounded-md border bg-background px-2 text-xs font-medium"
          value={scope.id} onChange={(event) => select(event.target.value)}>
          {scopes.map(({ id, label, rows }) => <option key={id} value={id}>{label} · {rows.length}</option>)}
        </select>
      </div>
      <p className="text-story-ink-2">
        On each measure, we find the largest share of eligible votes one person decided, including their own. Each measure counts equally in the average.
      </p>
      <div className="liquid-panel">
        <table className="w-full table-fixed" aria-label="Largest share decided by one person">
          <thead>
            <tr className="text-right text-xs text-story-ink-2">
              <th scope="col" className="w-[42%] px-2 py-2 text-left font-medium @min-[30rem]:w-[30%] @min-[30rem]:px-4">Setup</th>
              <th scope="col" className="px-2 font-medium @min-[30rem]:px-4">Average</th>
              <th scope="col" className="px-2 font-medium @min-[30rem]:px-4">Peak</th>
            </tr>
          </thead>
          <tbody>
            {setups.map(({ name, color, key }) => {
              const stats = concentration(scope.rows, key);
              return stats && (
                <tr key={key} className={cn("border-t", key === "largest_share" && "bg-[var(--ice)]/15")}>
                  <th scope="row" className="px-2 text-left font-medium @min-[30rem]:px-4">{name}</th>
                  <Share value={stats.average} color={color} />
                  <Share value={stats.peak} color={color} />
                </tr>
              );
            })}
          </tbody>
        </table>
        {peak && (
          <Peak question={peak.highest} onMeasure={onMeasure}>
            {other && (
              <button type="button" className={cn(LINK, "min-h-8 text-left")}
                onClick={() => select(showDistrict ? "districts" : "city")}>
                See {showDistrict ? "district" : "citywide"} measures · {percent(other.peak, 1)} peak
              </button>
            )}
          </Peak>
        )}
      </div>
      <p className="text-story-ink-2">These rankings count votes decided for others under liquid democracy. A representative can also serve as a delegate.</p>
      <div className="grid gap-3 @min-[43rem]:grid-cols-2">
        <Ranking role="representative" people={ranks.representative} onMeasure={onMeasure} />
        <Ranking role="delegated" people={ranks.delegated} onMeasure={onMeasure} />
      </div>
      <button type="button" aria-expanded={map} className={cn(LINK, "inline-flex min-h-9 items-center gap-2")}
        onClick={() => updateView({ powerMap: map ? null : "open" })}>
        <MapIcon aria-hidden className="size-4" /> Map of residents · All measures
        <ChevronDown aria-hidden className={cn("size-4", map && "rotate-180")} />
      </button>
      {map && <CityHomes city={city} />}
    </section>
  );
}
