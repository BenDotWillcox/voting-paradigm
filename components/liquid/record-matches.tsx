"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, ChevronRight, Search } from "lucide-react";
import { recommendDelegatesAction } from "@/actions/delegation-actions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { cn } from "@/lib/utils";
import type { DelegateRecommendations, RecordMatch } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { CategoryHistory } from "./category-history";
import { ComparisonTable, DirectAgreement } from "./comparison-table";
import { categoryKey, percent, personHandle, personLabel, personName, searchPeople } from "./people";
import { PersonAvatar } from "./person-bits";

// The roster is small and stable. Fetch ballot details only for the selected pair.
function useMatches(category: string | null, person?: string | null, baseline?: string) {
  const { preset, historyRevision } = useAccount();
  const [answer, setAnswer] = useState<{ key: string; data: DelegateRecommendations | null }>();
  const [attempt, setAttempt] = useState(0);
  const request = JSON.stringify({
    category, person: person ?? null, compare_with: baseline ?? null,
    include_ballots: !!baseline, limit: baseline ? 1 : 500, preset: preset?.id ?? null,
  });
  const key = JSON.stringify([request, historyRevision.record, attempt]);
  useEffect(() => {
    let stale = false;
    void recommendDelegatesAction(JSON.parse(request)).then((response) => {
      if (!stale) setAnswer({ key, data: response.isSuccess ? response.data ?? null : null });
    }).catch(() => {
      if (!stale) setAnswer({ key, data: null });
    });
    return () => { stale = true; };
  }, [key, request]);
  return { data: answer?.key === key ? answer.data : undefined, retry: () => setAttempt((n) => n + 1) };
}

function Loading({ failed, retry }: { failed: boolean; retry: () => void }) {
  return failed ? (
    <p role="alert" className="py-3 text-sm text-liquid-warning">Voting records are unavailable.{" "}
      <button type="button" className="underline" onClick={retry}>Try again</button>
    </p>
  ) : <p role="status" className="py-3 text-sm text-muted-foreground">Comparing your past votes…</p>;
}

function NoEvidence({ data }: { data: DelegateRecommendations }) {
  const { preset } = useAccount();
  return (
    <p className="text-sm text-story-ink-2">
      {preset?.id === "never-voted" || !data.category
        ? "You have no earlier votes to compare."
        : !data.record
          ? "Recommendations need a complete record for this category."
          : data.record.questions === 0
            ? "No earlier questions matched this category."
            : "You didn’t vote on this topic before delegation."}
      {" "}You can still choose someone by name.
    </p>
  );
}

function ScoringHelp() {
  return (
    <details className="text-[0.8125rem] leading-relaxed text-story-ink-2">
      <summary className="cursor-pointer font-medium text-story-accent hover:underline">How agreement and ties work</summary>
      <div className="mt-2 space-y-2">
        <p><strong>Direct agreement</strong> counts matches only when you both cast a ballot. The numbers in parentheses show matches and shared ballots.</p>
        <p><strong>Matches with fallback</strong> counts every question you voted on before delegation. When the candidate had no ballot, your district representative fills in. If both had no ballot, that’s a miss.</p>
        <p><strong>Estimated agreement</strong> adjusts those results toward typical city records to account for luck. Short records get a larger adjustment. Candidates and representatives each have their own average.</p>
        <p>The best estimate must beat your representative’s to earn a suggestion. We compare before rounding. Equal estimates share a rank, with more shared ballots listed first. A fixed draw orders any remaining ties.</p>
      </div>
    </details>
  );
}

function PersonRecord({ id, match, label, onSelect }: {
  id: string;
  match?: RecordMatch | null;
  label?: string;
  onSelect?: () => void;
}) {
  const { directory } = useAccount();
  const body = (
    <>
      <span className="flex min-w-0 items-center gap-2.5">
        <PersonAvatar directory={directory} id={id} size="sm" />
        <span className="min-w-0">
          {label && <span className="block text-xs font-medium text-story-accent">{label}</span>}
          <span className="block font-medium">{personName(directory, id)}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {personHandle(directory, id)}{!directory.persons.get(id)?.home && " · Outside the city"}
          </span>
        </span>
      </span>
      {match ? (
        <span className="flex flex-wrap items-baseline gap-x-5 gap-y-1 text-[0.8125rem] tabular-nums @min-[32rem]:grid @min-[32rem]:grid-cols-[7.5rem_7.5rem] @min-[32rem]:justify-items-end">
          <span><span className="text-xs text-muted-foreground @min-[32rem]:sr-only">Direct </span><DirectAgreement match={match} /></span>
          <span className="font-semibold text-story-ink"><span className="text-xs font-normal text-muted-foreground @min-[32rem]:sr-only">Estimated </span>{percent(match.estimate, 1)}</span>
        </span>
      ) : <span className="text-xs text-muted-foreground">{match === null ? "No comparable record" : ""}</span>}
      <span className="col-start-2 row-span-2 row-start-1 flex w-4 items-center @min-[32rem]:col-start-auto @min-[32rem]:row-span-1 @min-[32rem]:row-start-auto">
        {onSelect && <ChevronRight aria-hidden className="size-4 text-story-accent" />}
      </span>
    </>
  );
  const style = "grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 rounded-md px-2 py-2.5 text-left text-sm @min-[32rem]:grid-cols-[minmax(0,1fr)_auto_auto]";
  return onSelect ? (
    <button type="button" className={cn(style, "hover:bg-accent focus-visible:bg-accent")} onClick={onSelect}>
      {body}
    </button>
  ) : <div className={style}>{body}</div>;
}

function Roster({ data, current, select, onTopics }: {
  data?: DelegateRecommendations | null;
  current?: string | null;
  select: (person: string) => void;
  onTopics?: () => void;
}) {
  const { directory } = useAccount();
  const [query, setQuery] = useState("");
  const [limit, setLimit] = useState(6);
  const searching = !!query.trim();
  const ranked = data?.matches ?? [];
  const byId = new Map(ranked.map((entry) => [entry.person, entry]));
  if (data?.representative) byId.set(data.elected, data.representative);
  const people = searching ? searchPeople(directory, query).map((p) => p.id)
    : ranked.length ? ranked.map((m) => m.person)
    : [...directory.persons.keys()].filter((id) => id !== directory.viewer)
      .sort((a, b) => personName(directory, a).localeCompare(personName(directory, b)));
  const evidence = !!data?.representative;
  // Make a truncated tie easy to inspect without pulling in the next rank.
  const last = !searching ? ranked[limit - 1] : undefined;
  const tieEnd = last?.rank ? last.rank - 1 + last.tied : 0;
  return (
    <div className="space-y-3">
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input type="search" placeholder="Search by name or @username" aria-label="Search people by name or username"
          autoComplete="off" value={query} onChange={(event) => { setQuery(event.target.value); setLimit(6); }} className="h-10 pl-9" />
      </div>
      {evidence && <div className="hidden grid-cols-[1fr_7.5rem_7.5rem] gap-x-5 pl-2 pr-8 text-right text-xs text-muted-foreground @min-[32rem]:grid">
        <span className="text-left">Voting record</span><span>Direct agreement</span><span>Estimated match</span>
      </div>}
      {(current || data) && <div className="divide-y divide-story-rule rounded-lg border border-story-rule bg-[var(--ice)]/25">
        {current && <PersonRecord id={current} label={onTopics ? "Current proxy" : "Current delegate"}
          match={evidence ? data?.chosen : undefined} />}
        {data && current !== data.elected && (
          <PersonRecord id={data.elected} label="District representative" match={data.representative ?? undefined}
            onSelect={current && evidence ? () => select(data.elected) : undefined} />
        )}
        {onTopics && <button type="button" onClick={onTopics} className="w-full px-3 py-2 text-left text-sm font-medium text-story-accent hover:underline">
          Return to topic delegates <ArrowRight className="inline size-3.5" aria-hidden />
        </button>}
      </div>}
      {data && !evidence && <NoEvidence data={data} />}
      {current && data?.chosen && data.chosen.cast <= 1 && (
        <p className="text-sm text-story-ink-2">
          {data.chosen.cast === 1
            ? <>You and {personName(directory, current)} both voted on just one question. Direct agreement reflects that single vote.</>
            : <>You and {personName(directory, current)} have no shared votes here. The estimate uses your district representative’s record for every question.</>}
        </p>
      )}
      {evidence && !searching && (
        <div className="space-y-1">
          <p className="text-sm text-story-ink-2">
            Ranked by estimated agreement with representative fallback, based on {data?.record?.your_votes} past{" "}
            {data?.record?.your_votes === 1 ? "vote" : "votes"}.
            {!data?.recommended && " Nobody beat your representative’s estimate."}
          </p>
          <ScoringHelp />
        </div>
      )}
      {(data !== undefined || searching) && (
        <div>
          {searching || !ranked.length ? <p className="liquid-label py-1" role="status">
            {searching ? people.length ? `Search results · ${people.length}` : "Nobody by that name or username" : "People by name"}
          </p> : null}
          <ul className="divide-y divide-story-rule">
            {people.slice(0, limit).map((id, index) => {
              const match = byId.get(id);
              const group = !searching && match && ranked[index - 1]?.rank !== match.rank;
              const first = match?.rank === 1;
              return (
                <li key={id}>
                  {group && (
                    <h3 className="flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 pb-1 text-xs font-medium text-story-ink-2">
                      {first && data?.recommended && <span className="rounded bg-[var(--ice)] px-2 py-1 text-story-accent">
                        {match.tied > 1 ? "Top matches" : "Top match"}
                      </span>}
                      <span>{match.tied > 1 ? `${match.tied} tied for ${first ? "first" : "rank " + match.rank}` : `Rank ${match.rank}`}</span>
                      {match.tied > 1 && <span className="text-muted-foreground">· Most shared ballots first</span>}
                    </h3>
                  )}
                  <PersonRecord id={id} label={id === current ? "Current choice" : undefined}
                    match={evidence ? match ?? null : undefined}
                    onSelect={id === current ? undefined : () => select(id)} />
                </li>
              );
            })}
          </ul>
          {people.length > limit && (
            <Button type="button" variant="outline" size="sm" className="mt-2" onClick={() => setLimit(tieEnd > limit ? tieEnd : limit + 12)}>
              {last && tieEnd > limit ? "Show all " + last.tied + " tied candidates" : "Show more people (" + limit + " of " + people.length + ")"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function Pair({ category, person, baseline, onBaseline, current, roster, select }: {
  category: string | null;
  person: string;
  baseline: string;
  onBaseline: (rep: boolean) => void;
  current?: string | null;
  roster: DelegateRecommendations;
  select: (id: string) => void;
}) {
  const { directory } = useAccount();
  const { data, retry } = useMatches(category, person, baseline);
  const rep = roster.elected;
  const chosen = roster.matches.find((m) => m.person === person);
  const others = roster.matches.filter((m) => m.person !== current);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label className="flex w-full max-w-full flex-wrap items-center gap-2 @min-[32rem]:w-auto text-xs font-medium text-story-ink-2">
          {chosen && chosen.tied > 1 ? `${chosen.tied} tied for ${chosen.rank === 1 ? "first" : "rank " + chosen.rank}` : "Compare with"}
          <select className="w-full max-w-full cursor-pointer rounded-md @min-[32rem]:w-[17rem] border border-story-axis bg-story-surface px-2 py-2 text-sm text-story-ink pointer-coarse:min-h-11"
            value={person} aria-label="Person to compare"
            onChange={(event) => select(event.target.value)}>
            {!chosen && person !== rep && <option value={person}>{personLabel(directory, person)}</option>}
            {(current || person === rep) && current !== rep && <option value={rep}>{personLabel(directory, rep)} · Representative</option>}
            {others.map((m) => <option key={m.person} value={m.person}>
              {personLabel(directory, m.person)} · #{m.rank} · {percent(m.estimate, 1)}
            </option>)}
          </select>
        </label>
        {current && current !== rep && person !== rep && (
          <button type="button" className="text-[0.8125rem] font-medium text-story-accent hover:underline" onClick={() => onBaseline(baseline !== rep)}>
            {baseline === rep ? "Compare with current choice" : "Compare with district representative"}
          </button>
        )}
      </div>
      {!data ? <Loading failed={data === null} retry={retry} /> : (
        <>
          <ComparisonTable key={baseline + ":" + person} data={data} baseline={baseline} candidate={person} proxy={category === null} />
          <ScoringHelp />
        </>
      )}
    </div>
  );
}

type PickerProps = {
  category: string | null;
  current?: string | null;
  initialChoice?: string;
  onReview: (person: string) => void;
  onBack: () => void;
  onRemove?: () => void;
  onTopics?: () => void;
  pending?: boolean;
};

export function DelegatePicker({ category, current, initialChoice, onReview, onBack, onRemove, onTopics, pending }: PickerProps) {
  const { directory, preset } = useAccount();
  const [person, setPerson] = useState<string | undefined>(initialChoice);
  const [useRep, setUseRep] = useState(false);
  const { data, retry } = useMatches(category, current);
  const heading = useRef<HTMLHeadingElement>(null);
  const custom = category !== null && !directory.groups.byKey.has(categoryKey(category));
  const proxy = category === null;
  const isRep = person && person === data?.elected;
  const baseline = data && ((!isRep && useRep) || !current ? data.elected : current);
  const comparable = data?.representative && baseline && baseline !== person;
  const comparing = !!person;
  useLayoutEffect(() => {
    const title = heading.current;
    const dialog = title?.closest('[role="dialog"]');
    dialog?.scrollTo({ top: 0 });
    // Leave the external opener focused until AppSheet captures it on mount.
    if (document.activeElement === document.body || dialog?.contains(document.activeElement)) {
      title?.focus({ preventScroll: true });
    }
  }, [comparing]);

  return (
    <div className="@container space-y-4 text-sm">
      <header className="space-y-1.5 pr-7">
        <button type="button" className="inline-flex min-h-7 items-center gap-1 text-story-accent hover:underline"
          onClick={() => person ? setPerson(undefined) : onBack()}>
          <ArrowLeft className="size-4" aria-hidden />{person ? "All candidates" : "Back"}
        </button>
        <SheetTitle ref={heading} tabIndex={-1} className="font-story-serif text-2xl font-medium leading-tight tracking-tight outline-none">
          {proxy ? "Compare personal proxies" : "Compare delegates"}
        </SheetTitle>
        <SheetDescription className="font-medium text-story-ink-2">{proxy ? "All topics" : category}</SheetDescription>
      </header>

      {custom && preset?.id !== "never-voted" && !person && (
        <CategoryHistory category={category} scope="record" disabled={pending} />
      )}
      {!data && !person && <Loading failed={data === null} retry={retry} />}
      <div hidden={comparing}>
        <Roster data={data} current={current} select={(id) => { setUseRep(false); setPerson(id); }} onTopics={onTopics} />
      </div>
      {person && (
        <>
          {comparable && data && baseline ? (
            <Pair category={category} person={person} current={current} baseline={baseline}
              onBaseline={setUseRep} roster={data} select={setPerson} />
          ) : data === undefined ? <Loading failed={false} retry={retry} /> : (
            <div className="space-y-3">
              <PersonRecord id={person} label={proxy ? "Potential proxy" : "Potential delegate"} />
              {!data ? <Loading failed retry={retry} /> : !data.representative && <NoEvidence data={data} />}
            </div>
          )}
          {isRep && current && onRemove && (
            <p className="text-[0.8125rem] text-muted-foreground">
              Removing this delegate lets other matching categories act first. Your representative covers unanswered votes.
            </p>
          )}
          <div className="sticky -bottom-4 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-story-rule bg-story-surface py-3 sm:-bottom-6">
            <Button type="button" variant="ghost" onClick={() => setPerson(undefined)}>Back</Button>
            {isRep && current ? (
              onRemove ? <Button type="button" onClick={onRemove}>Review removal</Button>
                : onTopics && <Button type="button" onClick={onTopics}>Review topic delegates</Button>
            ) : (
              <Button type="button" disabled={pending || data === undefined || person === current} onClick={() => onReview(person)}>
                {proxy ? "Review proxy" : current ? "Review change" : "Review delegation"} <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
