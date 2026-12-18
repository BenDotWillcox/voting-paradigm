"use client";

import { useRef, useState } from "react";
import { ArrowDown, ArrowRight, ArrowUp, ArrowUpDown, Check, ChevronRight, Plus, Search, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { seriesColor } from "@/lib/story/palette";
import { cn } from "@/lib/utils";
import type { DelegateRecommendations, RecordMatch } from "@/types/delegation";
import { useAccount } from "./account-provider";
import {
  MAX_ADDITIONS, metricValue, sortCandidates, toggleCandidate, trainingComparison,
  type Candidate, type CandidateSort, type Metric, type Selection,
} from "./comparison";
import { percent, personLabel, searchPeople } from "./people";
import { PersonLine } from "./person-bits";
import { SheetPrompt } from "./training-popup";
import { useTrainingStep } from "./training-bridge";

const measures: Metric[] = ["estimate", "direct", "rate"];
const columns = ["name", ...measures, "shared"] as const;
const labels = { name: "Name", estimate: "Estimated match", direct: "Direct agreement", rate: "Voting rate", shared: "Shared votes" };
const shortLabels = { estimate: "Estimate", direct: "Direct", rate: "Voted" };
const pageSize = 8;

function Bar({ match, metric, color, reference }: {
  match: RecordMatch;
  metric: Metric;
  color: string;
  reference?: RecordMatch | null;
}) {
  const value = metricValue(match, metric);
  const tick = metricValue(reference, metric);
  const count = metric === "direct" ? `${match.agreed}/${match.cast}` : metric === "rate" ? `${match.cast}/${match.votes}` : "";
  return (
    <div className="@container/bar min-w-0">
      <span className="block text-xs text-muted-foreground">
        <span className="hidden @min-[5rem]/bar:block @min-[40rem]/comparison:sr-only">{labels[metric]}</span>
        <span className="@min-[5rem]/bar:hidden">{shortLabels[metric]}</span>
      </span>
      <div className={cn("mt-1 flex min-h-9 flex-col items-baseline gap-x-1 whitespace-nowrap text-sm font-semibold tabular-nums @min-[40rem]/comparison:mt-0",
        match.votes >= 100 ? "@min-[6.5rem]/bar:min-h-5 @min-[6.5rem]/bar:flex-row" : "@min-[5.5rem]/bar:min-h-5 @min-[5.5rem]/bar:flex-row")}>
        {value == null ? <span className="text-xs font-normal text-muted-foreground">—<span className="sr-only"> No shared votes</span></span> : <>
          {percent(value, metric === "estimate" ? 1 : 0)}
          {count && <span className="text-xs font-normal text-muted-foreground">({count})</span>}
        </>}
      </div>
      <div className="relative mt-1 h-2 rounded-sm bg-story-ink/10">
        {value !== null && <div className="h-full rounded-sm" style={{ width: percent(value, 3), backgroundColor: color }} />}
        {tick !== null && <span className="absolute -top-1 h-4 w-0.5 -translate-x-1/2 rounded bg-story-ink/70 ring-1 ring-story-surface/80"
          style={{ left: percent(tick, 3) }} title={`District representative · ${labels[metric]} ${percent(tick, 1)}`}>
          <span className="sr-only">District representative {percent(tick, 1)}</span>
        </span>}
      </div>
    </div>
  );
}

function Details({ person, select, training }: { person: Candidate; select: (id: string) => void; training?: boolean }) {
  return (
    <button type="button" onClick={() => select(person.id)} aria-label={`Details for ${person.name}`}
      data-training={training ? "tax-details" : undefined}
      className="inline-flex min-h-8 shrink-0 items-center whitespace-nowrap text-[0.8125rem] font-medium text-story-accent hover:underline pointer-coarse:min-h-11">
      Details <ChevronRight className="size-4" aria-hidden />
    </button>
  );
}

function Preview({ person, onPreview }: { person: Candidate; onPreview: (id: string) => void }) {
  return (
    <button type="button" onClick={() => onPreview(person.id)} aria-label={`Preview representation with ${person.name}`}
      className="inline-flex min-h-8 shrink-0 items-center justify-center rounded-md bg-story-accent/10 px-2 text-[0.8125rem] font-medium text-story-accent hover:bg-story-accent/20 pointer-coarse:min-h-11">
      Preview
    </button>
  );
}

function Compare({ person, slot, full, toggle, training, rep }: {
  person: Candidate;
  slot?: number;
  full: boolean;
  toggle: (id: string) => void;
  training?: boolean;
  rep?: boolean;
}) {
  const Icon = slot ? Check : Plus;
  return (
    <button type="button" aria-label={`Compare ${person.name}`} aria-pressed={!!slot} disabled={!slot && full}
      data-training={training ? "tax-candidate" : undefined}
      onClick={() => toggle(person.id)}
      className="inline-flex min-h-8 min-w-[5.75rem] items-center justify-center gap-1 rounded-md border border-story-rule bg-story-surface px-2 text-[0.8125rem] font-medium text-story-accent hover:bg-accent disabled:cursor-not-allowed disabled:opacity-50 pointer-coarse:min-h-11"
      style={slot ? { borderColor: seriesColor(slot), backgroundColor: `color-mix(in srgb, ${seriesColor(slot)} 10%, transparent)` } : undefined}>
      <Icon aria-hidden className="size-3.5" /> {slot ? "Added" : rep ? "Compare rep" : "Compare"}
    </button>
  );
}

const chartGrid = "grid grid-cols-3 items-end gap-x-3 @min-[40rem]:items-center @min-[40rem]:grid-cols-[1.35fr_repeat(3,minmax(0,1fr))_6rem] @min-[44rem]:gap-x-6";

function Chart({ rows, reference, select, toggle, full, trainingId, trainingTopic, exerciseId }: {
  rows: (Candidate & Selection & { role: string; preview?: (id: string) => void })[];
  reference?: Candidate;
  trainingId?: string;
  trainingTopic?: boolean;
  exerciseId?: string;
  select: (id: string) => void;
  toggle: (id: string) => void;
  full: boolean;
}) {
  return (
    <section aria-label="Compare voting records" className="divide-y divide-story-rule rounded-lg border border-story-rule bg-story-page/60 px-3">
      <div aria-hidden className={cn(chartGrid, "hidden py-2 text-xs font-medium text-story-ink-2 @min-[40rem]:grid")}>
        <span>Voting record</span>
        {measures.map((metric) => <span key={metric}>{labels[metric]}</span>)}
      </div>
      {rows.map((person) => {
        const { id, name, role, slot, match } = person;
        const color = seriesColor(slot);
        return (
          <div key={id} data-training-context={id === trainingId || undefined} data-training-evidence={id === exerciseId || undefined}
            className={cn(chartGrid, "gap-y-2 py-3")}>
            <div className="col-span-3 flex items-center justify-between gap-2 @min-[40rem]:contents">
              <div className="flex items-start gap-2">
                <span aria-hidden className="mt-1.5 size-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} />
                <div><p className="text-sm font-semibold">{name}</p><p className="text-xs text-muted-foreground">{role}</p></div>
              </div>
              {slot > 0 && <div className="flex shrink-0 items-center justify-end gap-1 @min-[40rem]:col-start-5 @min-[40rem]:row-start-1">
                <div className="flex flex-col items-center">
                  <Details person={person} select={select} training={id === trainingId} />
                  {person.preview && <Preview person={person} onPreview={person.preview} />}
                </div>
                <button type="button" className="inline-flex min-h-8 min-w-7 items-center justify-center rounded-md text-story-ink-2 hover:bg-accent pointer-coarse:min-h-11"
                  aria-label={`Remove ${name} from comparison`} onClick={() => toggle(id)}>
                  <X aria-hidden className="size-4" />
                </button>
              </div>}
            </div>
            {match ? measures.map((metric) =>
              <Bar key={metric} match={match} metric={metric} color={color} reference={reference?.match} />
            ) : <p className="col-span-3 text-[0.8125rem] text-muted-foreground">No comparable record</p>}
          </div>
        );
      })}
      {reference && <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2">
        <span className="flex items-center gap-2 text-[0.8125rem] text-story-ink-2">
          <span aria-hidden className="mx-1 h-4 w-0.5 bg-story-ink/70" />
          District representative{trainingTopic && " (fallback)"} · {reference.name}
        </span>
        <div className="ml-auto flex items-center gap-3">
          <Compare person={reference} full={full} toggle={toggle} rep={trainingTopic} />
          <Details person={reference} select={select} />
        </div>
      </div>}
    </section>
  );
}

function CandidateMetrics({ match }: { match?: RecordMatch | null }) {
  if (!match) return <td colSpan={4} className="col-span-4 text-xs text-muted-foreground @min-[44rem]:text-center">No comparable record</td>;
  return (
    <>
      {measures.map((metric) => {
        const value = metricValue(match, metric);
        return <td key={metric} className={cn("tabular-nums @min-[44rem]:text-right", metric === "estimate" && "font-semibold")}>
          <span className="block text-xs font-normal text-muted-foreground @min-[44rem]:hidden">
            {shortLabels[metric]}
          </span>
          {value == null ? <span aria-label="No shared votes">—</span> : percent(value, metric === "estimate" ? 1 : 0)}
        </td>;
      })}
      <td className="tabular-nums @min-[44rem]:text-right">
        <span className="block text-xs text-muted-foreground @min-[44rem]:hidden">Shared</span>{match.cast}
      </td>
    </>
  );
}

/** Keep the exercise's target anchored to the original tax delegate, even
 * when the voter opens several records or changes the table sort. */
export function SilentComparison({ data, person, details, full }: {
  data: DelegateRecommendations;
  person?: string;
  details?: boolean;
  full?: boolean;
}) {
  const { directory } = useAccount();
  const current = data.chosen;
  const another = details ? <><strong>Select Back to candidates</strong> to compare someone else.</>
    : full ? <><strong>Remove a comparison</strong> with × to try someone else.</>
    : <><strong>Select Compare</strong> beside another candidate.</>;
  const prompt = (title: string, text: React.ReactNode) => (
    <SheetPrompt step="Step 2 of 3" title={title}>{text}</SheetPrompt>
  );
  if (!current?.cast) return prompt("Compare tax delegates", <>
    Your current delegate has no shared tax votes to compare.<br />
    {details ? another : <><strong>Open Details</strong> to check a candidate’s own record.</>}
  </>);
  const name = personLabel(directory, current.person);
  const currentRate = current.cast / current.votes;
  const currentAgreement = current.agreed / current.cast;
  if (!person) return prompt("Compare past tax votes", <>
    The profile showed open questions across topics.<br />
    Before delegation, {name} voted on {current.cast} of your {current.votes} tax questions and matched you on {current.agreed} of those {current.cast}.<br />
    <strong>Select Compare</strong> for a higher voting rate and at least {percent(currentAgreement)} agreement.
  </>);
  const rep = person === data.elected;
  const match = rep ? data.representative : data.matches.find((item) => item.person === person);
  const candidate = personLabel(directory, person);
  if (rep) return prompt("Your district fallback", <>
    {candidate} can cover votes the chain leaves unanswered.
    {match?.cast ? <> In office, {candidate} voted on {match.cast} of {match.votes} past tax questions and matched you on {match.agreed} of those {match.cast}.</> : null}
    <br />{another}
  </>);
  if (!match?.cast) return prompt("No shared tax votes", <>
    {match?.votes ? <>{candidate} skipped all {match.votes} tax questions you answered. There’s no direct agreement to compare.</>
      : <>{candidate} has no record here to estimate voting rate or agreement.</>}
    <br />{another}
  </>);
  const rate = match.cast / match.votes;
  const agreement = match.agreed / match.cast;
  const title = (rate > currentRate ? "Higher" : rate < currentRate ? "Lower" : "Same") + " voting rate, " +
    (agreement > currentAgreement ? "higher" : agreement < currentAgreement ? "lower" : "same") + " agreement";
  return prompt(title, <>
    {candidate} voted on {percent(rate)} of tax questions and matched you on {percent(agreement)} of {match.cast} shared votes.<br />
    For {name}, those rates were {percent(currentRate)} and {percent(currentAgreement)}.<br />
    {rate <= currentRate || agreement < currentAgreement ? another
      : details ? <><strong>Select Review change</strong> to preview the tax vote.</>
        : <><strong>Open Details</strong> to check the votes you shared.</>}
  </>);
}

export function ComparisonRoster({ data, current, proxy, select, onTopics, onPreview, reviewProxy, trainingTopic, silentTopic, initialChoice }: {
  data: DelegateRecommendations | null;
  current?: string | null;
  proxy: boolean;
  select: (id: string) => void;
  onTopics?: () => void;
  onPreview?: (id: string) => void;
  reviewProxy?: (id: string) => void;
  trainingTopic?: boolean;
  silentTopic?: boolean;
  initialChoice?: string;
}) {
  const { directory, scenario } = useAccount();
  const [selected, setSelected] = useState<Selection[]>(() =>
    initialChoice && data?.matches.some((m) => m.person === initialChoice) ? [{ id: initialChoice, slot: 1 }] : []);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<CandidateSort>({ by: silentTopic ? "rate" : "estimate", descending: true });
  const [limit, setLimit] = useState(pageSize);
  const chart = useRef<HTMLDivElement>(null);
  const evidence = !!data?.representative;
  const byId = new Map(data?.matches.map((match) => [match.person, match]));
  if (data?.representative) byId.set(data.elected, data.representative);
  if (data?.chosen) byId.set(data.chosen.person, data.chosen);
  const candidate = (id: string): Candidate => ({ id, name: personLabel(directory, id), match: byId.get(id) });
  const elected = data?.elected ?? scenario.viewer_representative;
  const baseline = current ?? elected;
  const full = selected.length >= MAX_ADDITIONS;
  const reference = data && baseline !== data.elected && !selected.some((p) => p.id === data.elected)
    ? candidate(data.elected) : undefined;
  const entries = new Set([...byId.keys(), ...directory.persons.keys()]);
  const found = query.trim() ? new Set(searchPeople(directory, query).map((p) => p.id)) : null;
  const people = sortCandidates([...entries]
    .filter((id) => id !== baseline && id !== directory.viewer && id !== elected && (!found || found.has(id)))
    .map(candidate), evidence ? sort : { by: "name", descending: false });
  // Suggest the first comparable person in the current sort, then follow the user's actual choice.
  const trainingChoice = trainingTopic ? selected.filter((row) => row.id !== elected).at(-1)?.id : undefined;
  const trainingCandidate = trainingTopic && !trainingChoice ? people.slice(0, limit).find((person) => person.match)?.id : undefined;
  useTrainingStep("delegate", !trainingTopic || !data || !baseline ? null : trainingChoice ? {
    index: 4, target: "tax-details", mode: "hint", interactive: true,
    title: "Weigh agreement and voting rate",
    text: <>{trainingComparison(candidate(baseline), candidate(trainingChoice))}<br />Which matters more to you? <strong>Open Details</strong>.</>,
    back: () => setSelected([]),
  } : {
    index: 3, target: trainingCandidate ? "tax-candidate" : "tax-search", mode: "hint", interactive: true,
    title: "Choose a candidate",
    text: !trainingCandidate
      ? <><strong>Clear the search</strong> to see comparable records, or <strong>open Details</strong> for someone without a record.</>
      : selected.length
        ? <>You added the district representative for reference. <strong>Choose Compare</strong> beside a name in Candidates.</>
        : <>Your district representative is the fallback. <strong>Choose Compare</strong> beside a name in Candidates to try a tax delegate.</>,
  });
  const changeSort = (by: CandidateSort["by"]) => {
    setSort({ by, descending: sort.by === by ? !sort.descending : by !== "name" });
    setLimit(pageSize);
  };
  const toggle = (id: string) => {
    const adding = !selected.some((item) => item.id === id);
    setSelected((items) => toggleCandidate(items, id));
    // If the chart has scrolled out of the sheet, bring the new bars into view.
    // The silent exercise positions its prompt beside the selected chart row.
    if (adding && !silentTopic) requestAnimationFrame(() => {
      const dialog = chart.current?.closest('[role="dialog"]');
      if (dialog && chart.current && chart.current.getBoundingClientRect().top < dialog.getBoundingClientRect().top) {
        if (trainingTopic) {
          dialog.scrollTop += chart.current.getBoundingClientRect().top - dialog.getBoundingClientRect().top - 12;
        } else dialog.scrollTo({ top: 0 });
      }
    });
  };
  const Direction = sort.descending ? ArrowDown : ArrowUp;
  return (
    <div className="space-y-3">
      <div ref={chart} className="space-y-3">
        {silentTopic && data && <SilentComparison data={data} person={selected.at(-1)?.id} full={full} />}
        {baseline && evidence && <Chart
          rows={[{ ...candidate(baseline), slot: 0, role: baseline === elected ? "District representative" : proxy ? "Current proxy" : "Current delegate" },
            ...selected.map((row) => ({
              ...candidate(row.id), ...row, role: row.id === elected ? "District representative" : "Candidate",
              preview: row.id === elected ? undefined : onPreview,
            }))]}
          reference={reference} select={select} toggle={toggle} full={full} trainingId={trainingChoice} trainingTopic={trainingTopic || silentTopic}
          exerciseId={silentTopic ? selected.at(-1)?.id : undefined}
        />}
        {current && !evidence && <p className="text-sm">{proxy ? "Current proxy" : "Current delegate"} · <strong>{personLabel(directory, current)}</strong></p>}
        {onTopics && <button type="button" onClick={onTopics} className="mt-2 text-sm font-medium text-story-accent hover:underline">
          Return to topic delegates <ArrowRight className="inline size-3.5" aria-hidden />
        </button>}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="font-story-serif text-xl font-medium tracking-tight">Candidates</h3>
          {evidence && <p role="status" className="text-xs text-muted-foreground">
            {full ? "Remove someone to compare another candidate." : `Compare up to ${MAX_ADDITIONS} people · ${selected.length} added`}
          </p>}
        </div>
        <div className="relative w-full @min-[32rem]:w-56">
          <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input type="search" placeholder="Search by name" aria-label="Search candidates by name" data-training={trainingTopic ? "tax-search" : undefined}
            autoComplete="off" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(pageSize); }} className="h-9 pl-9" />
        </div>
      </div>
      {evidence && <div className="flex items-center gap-2 text-[0.8125rem] @min-[44rem]:hidden">
        <label className="flex min-w-0 flex-1 items-center gap-2">Sort by
          <select className="h-9 min-w-0 flex-1 rounded-md border border-story-rule bg-story-surface px-2 text-story-ink"
            value={sort.by} onChange={(event) => changeSort(event.target.value as CandidateSort["by"])}>
            {columns.map((key) => <option value={key} key={key}>{labels[key]}</option>)}
          </select>
        </label>
        <button type="button" className="rounded-md border border-story-rule p-2" onClick={() => changeSort(sort.by)}
          aria-label={sort.descending ? "Sort ascending" : "Sort descending"}>
          <Direction aria-hidden className="size-4" />
        </button>
      </div>}
      <table aria-label="Candidates" className="block w-full table-fixed text-sm @min-[44rem]:table">
        {/* Leave the remaining width to the name, even when a search finds no rows. */}
        <colgroup className="hidden @min-[44rem]:table-column-group">
          <col />
          {evidence && <>
            <col className={onPreview ? "w-[14.5%]" : "w-[15.5%]"} />
            <col className={onPreview ? "w-[14.5%]" : "w-[16%]"} />
            <col className={onPreview ? "w-[10.5%]" : "w-[11.5%]"} />
            <col className={onPreview ? "w-[11%]" : "w-[12.5%]"} />
          </>}
          <col className={onPreview ? (evidence ? "w-[15.5rem]" : "w-40") : evidence ? "w-[11.5rem]" : reviewProxy ? "w-36" : "w-20"} />
        </colgroup>
        <thead className="hidden @min-[44rem]:table-header-group">
          <tr className="text-xs text-story-ink-2">
            {evidence ? columns.map((key) => (
              <th key={key} scope="col" aria-sort={sort.by === key ? sort.descending ? "descending" : "ascending" : "none"}
                className={cn("pb-1 text-right font-medium", key === "name" ? "text-left" : "pl-2")}>
                <button type="button" onClick={() => changeSort(key)}
                  className={cn("inline-flex min-h-8 w-full items-center gap-1 text-right hover:text-story-accent hover:underline", key !== "name" && "justify-end", sort.by === key && "text-story-accent")}>
                  {labels[key]}{sort.by === key ? <Direction aria-hidden className="size-3.5 shrink-0" /> :
                    <ArrowUpDown aria-hidden className="size-3.5 shrink-0 opacity-50" />}
                </button>
              </th>
            )) : <th className="py-1 text-left font-medium">Name</th>}
            <th scope="col"><span className="sr-only">Actions</span></th>
          </tr>
        </thead>
        <tbody className="block @min-[44rem]:table-row-group">
          {people.slice(0, limit).map((person) => {
            if (reviewProxy) return (
              <tr key={person.id} className="flex flex-wrap items-center justify-between gap-2 border-t border-story-rule py-2 @min-[44rem]:table-row">
                <th scope="row" className="min-w-0 text-left font-normal">
                  <PersonLine directory={directory} id={person.id} />
                </th>
                <td className="@min-[44rem]:py-2 @min-[44rem]:text-right">
                  <Button type="button" size="sm" variant="outline" aria-label={`Review proxy ${person.name}`} onClick={() => reviewProxy(person.id)}>
                    Review proxy <ArrowRight aria-hidden />
                  </Button>
                </td>
              </tr>
            );
            const slot = selected.find((item) => item.id === person.id)?.slot;
            return (
              <tr key={person.id} className="grid grid-cols-4 items-center gap-y-2 border-t border-story-rule py-3 hover:bg-story-page/70 @min-[44rem]:table-row"
                style={slot ? { backgroundColor: `color-mix(in srgb, ${seriesColor(slot)} 7%, transparent)` } : undefined}>
                <th scope="row" className="col-span-4 text-left font-medium @min-[44rem]:pr-2">
                  {slot && <span aria-hidden className="mr-1.5 inline-block size-2 rounded-full" style={{ backgroundColor: seriesColor(slot) }} />}
                  {person.name}
                  {!directory.persons.get(person.id)?.home && <span className="block text-xs font-normal text-muted-foreground">Outside the city</span>}
                </th>
                {evidence && <CandidateMetrics match={person.match} />}
                <td className="col-span-4 @min-[44rem]:py-1.5">
                  <div className={cn("flex flex-wrap items-center justify-between @min-[44rem]:justify-end", onPreview ? "gap-2" : "gap-3")}>
                    {evidence && person.match && <Compare person={person} slot={slot} full={full} toggle={toggle}
                      training={person.id === trainingCandidate} />}
                    <Details person={person} select={select} />
                    {onPreview && <Preview person={person} onPreview={onPreview} />}
                  </div>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!people.length && <p role="status" className="text-sm text-muted-foreground">No other candidates match that name.</p>}
      {people.length > limit && <Button type="button" variant="outline" size="sm" onClick={() => setLimit(limit + pageSize)}>
        Show more people ({limit} of {people.length})
      </Button>}
    </div>
  );
}
