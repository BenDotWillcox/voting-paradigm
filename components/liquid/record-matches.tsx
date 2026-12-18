"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight } from "lucide-react";
import { recommendDelegatesAction } from "@/actions/delegation-actions";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import type { DelegateRecommendations } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { CategoryHistory } from "./category-history";
import { ComparisonRoster, SilentComparison } from "./comparison-roster";
import { ComparisonTable } from "./comparison-table";
import { categoryKey, personLabel } from "./people";
import { SheetPrompt } from "./training-popup";
import { useTrainingStep } from "./training-bridge";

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

function Loading({ failed, retry, training }: { failed: boolean; retry: () => void; training?: boolean }) {
  return failed ? (
    <p role="alert" className="py-3 text-sm text-liquid-warning">Voting records are unavailable.{" "}
      <button type="button" className="underline" onClick={retry} data-training={training ? "tax-retry" : undefined}>Try again</button>
    </p>
  ) : <p role="status" className="py-3 text-sm text-muted-foreground">Comparing your past votes…</p>;
}

function NoEvidence({ data, newcomer }: { data: DelegateRecommendations; newcomer?: boolean }) {
  const { preset } = useAccount();
  if (newcomer && data.record?.your_votes === 0) {
    return (
      <section className="space-y-1 rounded-lg bg-story-accent/10 px-3 py-2 text-sm">
        <h3 className="font-semibold">You cast no votes before delegation</h3>
        <p>Without shared votes, we can’t estimate agreement. The list is alphabetical.</p>
        <SheetPrompt step="Step 1 of 2" title="Choose someone you trust">
          You can choose a proxy by name even without a match score.<br />
          <strong>Select Review proxy</strong> to see how a skipped vote would travel.
        </SheetPrompt>
      </section>
    );
  }
  return (
    <p className="text-sm text-story-ink-2">
      {preset?.id === "never-voted" || !data.category
        ? "You have no votes from before delegation to compare."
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
      <summary className="cursor-pointer font-medium text-story-accent hover:underline">How the scores work</summary>
      <div className="mt-2 space-y-2">
        <p><strong>Estimated match</strong> estimates how often your vote would match theirs. For each question you voted on, a missing ballot uses your district representative’s vote. If both skipped it, that’s a miss.</p>
        <p>The estimate adjusts the result toward the city average, with larger adjustments for shorter records. Candidates and representatives have separate averages.</p>
        <p><strong>Direct agreement</strong> counts matches on shared votes, the questions you both answered. A dash means you have no shared votes.</p>
        <p><strong>Voting rate</strong> is the share of your past questions this person answered themselves.</p>
        <p>Sorting by estimated match uses the scores before rounding. Ties use the most shared votes first, then a fixed draw.</p>
      </div>
    </details>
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
  const others = roster.matches.filter((m) => m.person !== current)
    .map((m) => ({ id: m.person, name: personLabel(directory, m.person) }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <label className="flex w-full max-w-full flex-wrap items-center gap-2 @min-[32rem]:w-auto text-xs font-medium text-story-ink-2">
          Vote details for
          <select className="w-full max-w-full cursor-pointer rounded-md @min-[32rem]:w-[17rem] border border-story-axis bg-story-surface px-2 py-2 text-sm text-story-ink pointer-coarse:min-h-11"
            value={person} aria-label="Person to compare"
            onChange={(event) => select(event.target.value)}>
            {!others.some((m) => m.id === person) && person !== rep && <option value={person}>{personLabel(directory, person)}</option>}
            {(current || person === rep) && current !== rep && <option value={rep}>{personLabel(directory, rep)} · Representative</option>}
            {others.map(({ id, name }) => <option key={id} value={id}>{name}</option>)}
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
  onBack: () => void;
} & ({
  onReview: (person: string) => void;
  onPreview?: never;
  onRemove?: () => void;
  onTopics?: () => void;
  pending?: boolean;
} | {
  onPreview: (person: string) => void;
  onReview?: never;
  onRemove?: never;
  onTopics?: never;
  pending?: never;
});

export function DelegatePicker({ category, current, initialChoice, onReview, onPreview, onBack, onRemove, onTopics, pending }: PickerProps) {
  const { directory, preset, scenario, practice, experiment } = useAccount();
  const [person, setPerson] = useState<string | undefined>(initialChoice);
  const [useRep, setUseRep] = useState(false);
  const { data, retry } = useMatches(category, current);
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef<{ scroll: number; button: HTMLElement | null } | null>(null);
  const select = (id: string) => {
    const dialog = heading.current?.closest('[role="dialog"]');
    previous.current = {
      scroll: dialog?.scrollTop ?? 0,
      button: document.activeElement instanceof HTMLElement ? document.activeElement : null,
    };
    setUseRep(false);
    setPerson(id);
  };
  const custom = category !== null && !directory.groups.byKey.has(categoryKey(category));
  const proxy = category === null;
  const newcomer = experiment === "newcomer" && proxy && !onPreview && !data?.representative;
  const elected = data?.elected ?? scenario.viewer_representative;
  const isRep = person && person === elected;
  const canSelect = !onPreview || !!elected;
  const baseline = data && ((!isRep && useRep) || !current ? data.elected : current);
  const comparable = data?.representative && baseline && baseline !== person;
  const comparing = !!person;
  const trainingTopic = practice === "delegate" && category === "all things taxes" && !!current && !onPreview;
  const silentTopic = experiment === "silent" && category === "all things taxes" && !!current && current === preset?.silent && !onPreview;
  const repReference = (trainingTopic || silentTopic) && isRep;
  const backToRoster = () => setPerson(undefined);
  const match = trainingTopic && person ? data?.matches.find((m) => m.person === person) : null;
  const gaps = match ? match.votes - match.cast : 0;
  const evidence = match?.cast
    ? `${personLabel(directory, match.person)} agreed with you on ${match.agreed} of ${match.cast} shared votes.`
    : match ? "You have no shared votes." : "This candidate has no comparable record.";
  const fallback = gaps ? ` The estimate uses your rep for ${gaps} skipped ${gaps === 1 ? "vote" : "votes"}.` : "";
  useTrainingStep("delegate", !trainingTopic || pending ? null : data === null && !person ? {
    index: 3, target: "tax-retry", title: "Load voting records", mode: "hint", interactive: true,
    text: <>The candidates didn’t load. <strong>Select Try again</strong> to reload the comparison.</>,
  } : !person || data === undefined ? null : isRep ? {
    index: 3, target: "tax-back", title: "Choose a candidate", mode: "hint", interactive: true,
    text: <>Your district representative is the fallback. <strong>Select Back to comparison</strong> and choose a candidate to handle taxes.</>,
    back: backToRoster,
  } : {
    index: 5, target: "tax-review", title: "Compare past votes", mode: "hint", interactive: true,
    text: <>{evidence + fallback}<br />Check the votes, then <strong>select Review change</strong>.</>,
    back: backToRoster,
  });
  useLayoutEffect(() => {
    const title = heading.current;
    const dialog = title?.closest('[role="dialog"]');
    if (!comparing && previous.current) {
      const { scroll, button } = previous.current;
      dialog?.scrollTo({ top: scroll });
      if (button && dialog?.contains(button)) button.focus({ preventScroll: true });
      else title?.focus({ preventScroll: true });
      previous.current = null;
      return;
    }
    dialog?.scrollTo({ top: 0 });
    // Leave the external opener focused until AppSheet captures it on mount.
    if (document.activeElement === document.body || dialog?.contains(document.activeElement)) {
      title?.focus({ preventScroll: true });
    }
  }, [comparing]);

  return (
    <div data-compare-delegates className="@container/comparison space-y-3 text-sm">
      <header className="space-y-1 pr-7">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <button type="button" className="inline-flex min-h-7 items-center gap-1 text-story-accent hover:underline"
            data-training={trainingTopic && isRep ? "tax-back" : undefined}
            onClick={() => person ? setPerson(undefined) : onBack()}>
            <ArrowLeft className="size-4" aria-hidden />{person ? "Back to comparison" : "Back"}
          </button>
          <span className="liquid-label">{newcomer ? "Training · Choose by name" : silentTopic ? "Training · Compare tax delegates" : proxy ? "Compare personal proxies" : "Compare delegates"}</span>
        </div>
        <SheetTitle ref={heading} tabIndex={-1} className="tracking-tight outline-none">
          <span className="block font-story-serif text-[1.625rem] font-bold leading-tight first-letter:uppercase @min-[32rem]:text-[2rem]">
            {newcomer ? "Choose a personal proxy" : category ?? "All topics"}
          </span>
        </SheetTitle>
        <SheetDescription className="text-[0.8125rem] text-story-ink-2">
          {newcomer ? "Every question you skip goes to this person first." :
            onPreview ? "Preview representation on questions you skipped without changing your saved choices. " : proxy && (current
            ? "Changing your proxy keeps your saved topics paused. "
            : "Choosing one proxy for all topics switches the simulated city to personal proxies and pauses your saved topics. ")}
          {data?.representative && data.record
            ? <>Based on {data.record.your_votes} {data.record.your_votes === 1 ? "question you answered" : "questions you answered"} before delegation.</>
            : !proxy && "Compare voting records or find someone by name."}
        </SheetDescription>
        {!person && data?.representative && <ScoringHelp />}
      </header>

      {custom && preset?.id !== "never-voted" && !person && (
        <CategoryHistory category={category} scope="record" disabled={pending} />
      )}
      {!data && !person && <Loading failed={data === null} retry={retry} training={trainingTopic} />}
      <div hidden={comparing} className="space-y-3">
        {data && !data.representative && <NoEvidence data={data} newcomer={newcomer} />}
        {current && data?.chosen && data.chosen.cast <= 1 && (
          <p className="text-sm text-story-ink-2">
            {data.chosen.cast === 1
              ? <>You and {personLabel(directory, current)} shared just one vote. Direct agreement reflects that single vote.</>
              : <>You and {personLabel(directory, current)} have no shared votes here. The estimate uses your district representative’s record for every question.</>}
          </p>
        )}
        {data !== undefined && canSelect && (
          <ComparisonRoster data={data} current={current} proxy={proxy} select={select} onTopics={onTopics} onPreview={onPreview}
            reviewProxy={newcomer ? onReview : undefined}
            trainingTopic={trainingTopic && !comparing} silentTopic={silentTopic && !comparing}
            initialChoice={trainingTopic || silentTopic ? initialChoice : undefined} />
        )}
      </div>
      {person && (
        <>
          {silentTopic && data && <SilentComparison data={data} person={person} details />}
          {comparable && data && baseline ? (
            <Pair category={category} person={person} current={current} baseline={baseline}
              onBaseline={setUseRep} roster={data} select={setPerson} />
          ) : data === undefined ? <Loading failed={false} retry={retry} /> : (
            <div className="space-y-3">
              <p className="text-base font-semibold">{personLabel(directory, person)}</p>
              {!data ? <Loading failed retry={retry} /> : !data.representative && <NoEvidence data={data} />}
            </div>
          )}
          {isRep && current && onRemove && !repReference && (
            <p className="text-[0.8125rem] text-muted-foreground">
              Removing this delegate lets other matching categories act first. Your representative covers unanswered votes.
            </p>
          )}
          <div className="sticky -bottom-4 z-10 flex flex-wrap items-center justify-between gap-2 border-t border-story-rule bg-story-surface py-3 sm:-bottom-6">
            <Button type="button" variant="ghost" onClick={backToRoster}>
              {repReference || silentTopic ? "Back to candidates" : "Back"}
            </Button>
            {repReference ? null : isRep && (current || onPreview) ? (
              onRemove ? <Button type="button" onClick={onRemove}>Review removal</Button>
                : onTopics && <Button type="button" onClick={onTopics}>Review topic delegates</Button>
            ) : (
              <Button type="button" data-training={trainingTopic ? "tax-review" : undefined}
                disabled={pending || !canSelect || data === undefined || person === current} onClick={() => (onPreview ?? onReview)(person)}>
                {onPreview ? "Preview representation" : proxy ? "Review proxy" : current ? "Review change" : "Review delegation"} <ArrowRight aria-hidden />
              </Button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
