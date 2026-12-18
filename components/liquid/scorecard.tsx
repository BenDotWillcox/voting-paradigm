"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowRight, Loader2, UserRoundSearch, UsersRound, X } from "lucide-react";
import { getScorecardAction } from "@/actions/delegation-actions";
import { Button } from "@/components/ui/button";
import type { Scorecard as ScorecardData } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { CategoryHistory } from "./category-history";
import { personLabel, profileHref } from "./people";
import { PersonalProxySheet } from "./personal-proxy-sheet";
import { chartSetups, type ChartSetup } from "./replay-metrics";
import { ReplayTable } from "./replay-table";
import { delegateDisagreed, RecordTraining, useAgreementQuiz, type AgreementQuiz } from "./training-record";
import {
  canScore, compareReplay, comparisonSetups, filterForSetup, filterReplay, LABELS, replayInputs,
  type Arrangement, type PreviewChoice, type ReplayFilter, type ReplayRow,
} from "./representation";
import { RepresentationCharts, type Section } from "./representation-charts";
import { RepresentationPicker, type PickerView } from "./representation-picker";

const UNDERLINE = "font-medium underline decoration-story-axis underline-offset-4 hover:decoration-current";

/** Keep the preview and the detailed replay on the very same cohort of skips. */
function useScorecard(preview?: PreviewChoice | null) {
  const { ready, scenario, delegations, preset, proxy, historyRevision } = useAccount();
  // Undefined loads the account, null keeps the optional second replay idle.
  const enabled = ready && preview !== null;
  const request = JSON.stringify({
    ...replayInputs(delegations, proxy, preview),
    threshold: scenario.threshold,
    preset: preset?.id ?? null,
  });
  const [loaded, setLoaded] = useState<{ request: string; data: ScorecardData | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  // A completed history check must not unmount any check still running.
  useEffect(() => {
    if (!enabled) return;
    let current = true;
    async function load() {
      try {
        const result = await getScorecardAction(JSON.parse(request));
        if (current) setLoaded({ request, data: result.isSuccess && result.data ? result.data : null });
      } catch {
        if (current) setLoaded({ request, data: null });
      }
    }
    void load();
    return () => { current = false; };
  }, [enabled, request, historyRevision.replay, attempt]);

  const data = enabled && loaded?.request === request ? loaded.data : undefined;
  const status = data === null ? (
    <p role="alert" className="text-sm text-muted-foreground">
      Couldn’t replay the closed votes.{" "}
      <button type="button" className={UNDERLINE} onClick={() => {
        setLoaded(null);
        setAttempt((value) => value + 1);
      }}>Try again</button>
    </p>
  ) : (
    <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground">
      <Loader2 className="size-3.5 animate-spin" aria-hidden />
      Replaying the closed votes…
    </p>
  );

  // The Hub stays in topic mode even with no saved delegates. Votes still
  // reach you and the representative covers every question you skip.
  const active: Arrangement = proxy ? "proxy" : "own";
  return { data, status, active, request };
}

export function RepresentationSummary() {
  const { data, status, active } = useScorecard();
  const { proxy } = useAccount();
  const person = proxy ?? data?.proxy?.person;
  const order: Arrangement[] = ["representative", "proxy", "own"];
  const rows = order.flatMap((key) => data?.rows.filter((row) => row.arrangement === key) ?? []);
  return (
    <section className="liquid-panel @container space-y-3 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-medium">How well am I represented?</h3>
        <Link href="/liquid/representation" className="inline-flex items-center gap-1 text-liquid-outgoing hover:underline">
          Compare past votes <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {!!data?.skipped && (
        <p className="text-story-ink-2">
          We replayed {data.skipped} past {data.skipped === 1 ? "question" : "questions"} you skipped
          to see how often each setup would have matched your simulated preferences.
        </p>
      )}
      {!data ? status : !data.skipped ? (
        <p className="text-muted-foreground">No skipped questions to replay yet.</p>
      ) : (
        <dl className="grid gap-2 @min-[34rem]:grid-cols-3">
          {rows.map((row) => (
            <div key={row.arrangement} className="flex flex-wrap items-center justify-between gap-1.5 @min-[34rem]:flex-col @min-[34rem]:items-start">
              <dt className="text-xs text-muted-foreground">
                {LABELS[row.arrangement]}
              </dt>
              <dd className="flex flex-wrap items-center gap-2 font-medium tabular-nums">
                {canScore(row.arrangement, data, proxy)
                  ? <>{row.matched} of {data.skipped}</>
                  : row.arrangement === "own" ? "Check history" : "No suggestion"}
                {active === row.arrangement && <Active />}
              </dd>
              {row.arrangement === "proxy" && person && (
                <dd className="basis-full text-xs text-story-ink-2 @min-[34rem]:basis-auto">
                  {proxy ? "Chosen" : "Suggested"} · <Person id={person} />
                </dd>
              )}
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

function Active() {
  return <span className="rounded-full bg-[var(--ice)]/60 px-2 py-0.5 text-xs font-medium">Active</span>;
}

function Person({ id }: { id: string }) {
  const { directory } = useAccount();
  return (
    <Link href={profileHref(directory, id)} className={UNDERLINE}>
      {personLabel(directory, id)}
    </Link>
  );
}

type ReplayView = {
  preview: PreviewChoice | null;
  section: Section | null;
  filter?: ReplayFilter;
  expanded: string[];
  all: boolean;
};

const INITIAL: ReplayView = { preview: null, section: null, expanded: [], all: false };
const LIMIT = 5;

// Keep transient comparisons with their own browser entry. Opening the page
// from the menu always starts fresh, while Back resumes the expanded vote.
type ReplayReturn = { account: string; view: ReplayView; top: number };

function restoreReplay(account: string): ReplayReturn | null {
  if (typeof window === "undefined") return null;
  const saved = window.history.state?.liquidReplay as ReplayReturn | undefined;
  return saved?.account === account ? saved : null;
}

function scrollWithinApp(node: HTMLElement | null) {
  const panel = node?.closest('[aria-label="Account content"]');
  if (node && panel) panel.scrollTop += node.getBoundingClientRect().top - panel.getBoundingClientRect().top - 16;
}

// Reveal a couple of results without scrolling the chart away on larger screens.
function revealResults(node: HTMLElement | null) {
  const panel = node?.closest('[aria-label="Account content"]');
  if (!node || !panel) return;
  node.focus({ preventScroll: true });
  const bounds = panel.getBoundingClientRect();
  const results = node.querySelectorAll("tbody > tr");
  const last = node.querySelector("[data-training-example]") ?? results[1] ?? results[0] ?? node;
  const overflow = last.getBoundingClientRect().bottom - bounds.bottom;
  if (overflow <= 0) return;
  const available = node.getBoundingClientRect().top - bounds.top - 16;
  panel.scrollTop += Math.max(0, Math.min(overflow + 16, available));
}

const FILTER_INPUT = "h-10 w-full min-w-0 rounded-md border bg-background px-2 text-sm font-medium tabular-nums hover:bg-accent data-[active=true]:border-primary data-[active=true]:bg-accent";

function coverageLabel(filter: ReplayFilter, setup?: ChartSetup) {
  if (!setup) return;
  switch (setup.segments.find((item) => item.filter === filter)?.group) {
    case "direct": return setup.kind === "proxy" ? "Personal proxy" : "First delegate";
    case "chain": return "Further down the chain";
    case "representative": return setup.kind === "representative" ? "District representative" : "District fallback";
    case "uncast": return "Uncast";
  }
}

function ReplayComparison({ rows, setups, active, quiz, view, update, changeList }: {
  rows: ReplayRow[];
  setups: ChartSetup[];
  active: Arrangement;
  quiz: AgreementQuiz;
  view: ReplayView;
  update: (changes: Partial<ReplayView>) => void;
  changeList: (filter: ReplayFilter) => void;
}) {
  const { practice } = useAccount();
  const comparing = setups.length > 1;
  const count = (filter: ReplayFilter) => filterReplay(rows, setups, filter).length;
  const scope = comparing ? setups.find(({ key }) => view.filter?.startsWith(key + ":")) : setups[0];
  const filters: [ReplayFilter, string][] = [
    [filterForSetup("all", scope?.key), "All"],
    [filterForSetup("changed", scope?.key), "Votes differ"],
    [filterForSetup("same", scope?.key), "Same vote"],
  ];
  const filter = scope && view.filter?.startsWith(scope.key + ":") ? view.filter
    : filterForSetup(view.filter ?? (comparing && count("changed") ? "changed" : "all"), scope?.key);
  const uncast = scope ? rows.length - scope.covered : 0;
  const coverage = coverageLabel(filter, scope);
  const selected = filterReplay(rows, setups, filter);
  const visible = view.all ? selected : selected.slice(0, LIMIT);
  // A topic setup can include district fallback. Look for a delegate's
  // own disagreement in any filter, including the initial comparison.
  const topics = setups.findIndex(({ key }) => key === "own");
  const example = practice === "record"
    ? selected.find(({ outcomes }) => delegateDisagreed(outcomes[topics]))
    : undefined;
  return (
    <section className="space-y-3">
      {practice === "record" && (
        <RecordTraining quiz={quiz} rows={rows} setups={setups} filter={filter} example={example}
          opened={visible.find((row) => row.id === view.expanded.at(-1))}
          truncated={!!example && !visible.includes(example)}
          reset={() => update({ expanded: [], all: false, filter: undefined })}
          closeDetail={() => update({ expanded: [] })} />
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-story-serif text-2xl font-medium tracking-tight">
          {comparing ? "Which votes would change?" : "Your skipped votes"}
        </h3>
        <div className="flex items-center gap-3 text-xs">
          <span role="status" className="min-w-[12ch] text-right tabular-nums text-story-ink-2">{selected.length} of {rows.length} votes</span>
          <button type="button" disabled={filter === "all" || (!comparing && filter.endsWith(":all"))}
            onClick={() => changeList("all")}
            className="min-h-8 font-medium text-liquid-outgoing enabled:hover:underline disabled:text-muted-foreground">
            Clear filters
          </button>
        </div>
      </div>
      <div className="grid gap-2 @min-[35rem]:grid-cols-[13rem_minmax(0,1fr)]" role="group" aria-label="Filter replayed votes">
        <select aria-label="Filter by setup" value={scope?.key ?? ""} disabled={!comparing}
          data-active={comparing && !!scope} className={FILTER_INPUT}
          onChange={(event) => changeList(filterForSetup(filter, setups.find(({ key }) => key === event.target.value)?.key))}>
          {comparing && <option value="">Compare all setups</option>}
          {setups.map(({ key, label }) => <option key={key} value={key}>{label}</option>)}
        </select>
        <div className="grid grid-cols-[0.7fr_1.1fr_1fr] gap-1" role="group" aria-label={scope ? "Compared with your simulated choice" : "Compared across setups"}>
          {filters.map(([key, label]) => (
            <button key={key} type="button" aria-pressed={filter === key} onClick={() => changeList(key)}
              className="h-10 rounded-md border text-xs font-medium tabular-nums hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground">
              {label}<span className="@max-[22rem]:hidden"> · </span><span className="@max-[22rem]:block">{count(key)}</span>
            </button>
          ))}
        </div>
        <div className="flex min-h-7 items-center text-xs text-story-ink-2 @max-[28rem]:min-h-9 @min-[35rem]:col-span-2">
          {coverage ? (
            <button type="button" aria-label={"Clear coverage filter · " + coverage}
              className="inline-flex min-h-7 items-center gap-1.5 rounded-full bg-primary px-2.5 font-medium text-primary-foreground hover:bg-primary/90"
              onClick={() => changeList(filterForSetup("all", scope?.key))}>
              {coverage} <X aria-hidden className="size-3.5" />
            </button>
          ) : scope ? (
            <span>Compared with your simulated choice.{uncast > 0 && <> {uncast} uncast {uncast === 1 ? "vote appears" : "votes appear"} only under <strong>All</strong>.</>}</span>
          ) : <span>Comparing Yes, No and uncast across setups.</span>}
        </div>
      </div>
      {selected.length ? (
        <ReplayTable rows={visible} setups={setups} active={active}
          trainingRow={filter === "own:differed" ? example : undefined} expanded={view.expanded}
          onToggle={(id) => update({ expanded: view.expanded.includes(id)
            ? view.expanded.filter((item) => item !== id) : [...view.expanded, id] })} />
      ) : <p className="text-sm text-muted-foreground">No votes in this filter. Clear filters to see every skipped question.</p>}
      {selected.length > LIMIT && (
        <button className="font-medium text-liquid-outgoing hover:underline" type="button" data-training="replay-more"
          onClick={() => update({ all: !view.all })}>
          {view.all ? "Show fewer" : <>Show all {selected.length} questions</>}
        </button>
      )}
    </section>
  );
}

export function Scorecard() {
  const saved = useScorecard();
  const { revision } = useAccount();
  const account = revision + saved.request;
  if (!saved.data) return saved.status;
  return <ScorecardView key={account} account={account} active={saved.active} data={saved.data} />;
}

function ScorecardView({ account, active, data }: {
  account: string;
  active: Arrangement;
  data: ScorecardData;
}) {
  const { directory, proxy, delegations, scenario } = useAccount();
  const [restored] = useState(() => restoreReplay(account));
  const [view, setView] = useState(restored?.view ?? INITIAL);
  const update = (changes: Partial<ReplayView>) => setView((previous) => ({ ...previous, ...changes }));
  const [picker, setPicker] = useState<PickerView | { mode: "resume" } | null>(null);
  const top = useRef<HTMLDivElement>(null);
  const votes = useRef<HTMLDivElement>(null);
  const { preview } = view;
  const proposed = useScorecard(preview);
  const proposal = proposed.data ?? null;
  const { questions, direct, skipped, unjudged_categories: missing } = data;
  const columns = comparisonSetups(data, proxy, preview, proposal);
  const rows = compareReplay(scenario, data, proposal, columns);
  const setups = chartSetups(rows, columns);
  const quiz = useAgreementQuiz(setups);
  const waiting = !!preview && proposed.data === undefined;

  // AppShell restores immediately. The replay (including a possible second
  // request) must be tall enough before restoring a position deep in the list.
  const restoreTop = useRef(restored?.top);
  useLayoutEffect(() => {
    if (waiting || restoreTop.current === undefined) return;
    const frame = requestAnimationFrame(() => {
      const panel = top.current?.closest('[aria-label="Account content"]');
      if (panel && restoreTop.current !== undefined) panel.scrollTop = restoreTop.current;
      restoreTop.current = undefined;
    });
    return () => cancelAnimationFrame(frame);
  }, [waiting]);

  const remember = () => {
    const panel = top.current?.closest('[aria-label="Account content"]');
    const snapshot: ReplayReturn = { account, view, top: panel?.scrollTop ?? 0 };
    window.history.replaceState({ ...window.history.state, liquidReplay: snapshot }, "");
  };
  // All filters, including bar clicks, preserve the visible part of the
  // table when a shorter list would otherwise clamp the panel's scrollTop.
  function changeList(filter: ReplayFilter) {
    const section = votes.current;
    const panel = section?.closest('[aria-label="Account content"]');
    if (section && panel) {
      const bounds = section.getBoundingClientRect();
      const visible = panel.getBoundingClientRect().bottom - bounds.top;
      section.style.minHeight = Math.ceil(Math.max(0, Math.min(visible, bounds.height))) + "px";
    }
    update({ filter, expanded: [], all: false });
  }

  function showPreview(choice: PreviewChoice | null) {
    if (window.history.state?.liquidReplay) window.history.replaceState({ ...window.history.state, liquidReplay: null }, "");
    setPicker(null);
    setView({ ...INITIAL, preview: choice });
    scrollWithinApp(top.current);
  }

  return (
    <div ref={top} className="@container space-y-4 text-sm">
      <p className="text-story-ink-2">
        You voted on {direct} of {questions} closed questions.{" "}
        {skipped ? <>We replay the <strong className="font-semibold">{skipped} you skipped</strong> against your simulated preferences.</>
          : "There are no skipped questions to compare yet."}
        {skipped > 0 && !quiz.choosing && <span className="block">Select any bar segment to see those votes below.</span>}
      </p>
      {!delegations.length && (
        <p className="text-story-ink-2">With no topics saved, your representative covers every skip in topic mode. Other people can still delegate to you.</p>
      )}
      {preview && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-liquid-outgoing/30 bg-accent/50 px-3 py-2.5">
          <div className="min-w-0 flex-1 basis-56 [overflow-wrap:anywhere]" role="status">
            <p className="font-semibold">
              Preview · {personLabel(directory, preview.person)} {preview.kind === "proxy" ? "as personal proxy" : <>for “{preview.category}”</>}
            </p>
            <p className="text-xs text-story-ink-2">No changes saved.{preview.kind === "own" && proxy && " Your proxy remains active until you return to topics."}</p>
            {!proposal && proposed.status}
            {proposal && preview.kind === "own" && !!proposal.unjudged_categories.length && (
              <p className="text-xs text-liquid-warning">Check the missing history to score this preview.</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => showPreview(null)}>Discard</Button>
            <Button size="sm" disabled={!proposal} onClick={() => setPicker({ mode: "apply", choice: preview })}>Review change</Button>
          </div>
        </div>
      )}
      {!!missing.length && (
        <section className="space-y-2 rounded-lg border px-3 py-2">
          <p>Check the missing history to include {active === "own" ? "your active" : "your saved"} topic delegates in this comparison.</p>
          {missing.map((category) => <CategoryHistory key={category} category={category} scope="replay" />)}
        </section>
      )}
      {!proxy && !data.proxy && preview?.kind !== "proxy" && (
        <p className="rounded-md bg-muted px-3 py-2 text-story-ink-2">
          {data.representative_record ? "No proxy beat your representative’s estimated match."
            : "You had no voting record before delegation began, so there’s no suggested proxy."} You can still try someone by name.
        </p>
      )}
      <RepresentationCharts data={data} proposal={proposal} setups={setups} total={rows.length} active={active} quiz={quiz}
        onTryProxy={(person) => showPreview({ kind: "proxy", person })}
        section={view.section} onSection={(section) => update({ section })} onNavigate={remember}
        filter={view.filter} onFilter={(filter) => {
          changeList(filter);
          requestAnimationFrame(() => revealResults(votes.current));
        }} />
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">{preview ? "Try a different comparison" : "Try a change without saving"}</p>
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" variant="outline" onClick={() => setPicker({ mode: "proxy" })}>
            <UserRoundSearch aria-hidden /> Try a proxy
          </Button>
          <Button size="sm" variant="outline" onClick={() => setPicker({ mode: "topics" })}>
            <UsersRound aria-hidden /> Try a topic delegate
          </Button>
          {proxy && (
            <Button size="sm" variant="ghost" onClick={() => setPicker({ mode: "resume" })}>
              {delegations.length ? "Return to topics" : "Remove proxy"}
            </Button>
          )}
        </div>
      </div>
      {skipped > 0 && !waiting && (
        <div data-replay className="border-t border-story-rule pt-4 [overflow-anchor:none]" ref={votes} tabIndex={-1} role="region" aria-label="Replayed votes">
          <ReplayComparison rows={rows} setups={setups} active={active} view={view} quiz={quiz}
            update={update} changeList={changeList} />
        </div>
      )}
      {picker?.mode === "resume" ? <PersonalProxySheet initialChoice={null} onClose={() => setPicker(null)} />
        : picker && <RepresentationPicker view={picker} onClose={() => setPicker(null)} onPreview={showPreview} onApplied={() => showPreview(null)} />}
    </div>
  );
}
