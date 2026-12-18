"use client";

import { useId, useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { AxisX, AxisY, useElementWidth } from "@/components/story/chart";
import { INK, seriesColor } from "@/lib/story/palette";
import { cn } from "@/lib/utils";
import type { MeasureTrace } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink } from "./app-link";
import { choiceLabel } from "./ballots";
import { useExerciseStep } from "./exercise-bridge";
import { percent, personLabel, profileHref } from "./people";
import { votesSent } from "./trace-exercise-data";

type Props = { trace: MeasureTrace; onThreshold: (value: number) => void };
type Routing = MeasureTrace["routing"];
type Counts = NonNullable<Routing["outcomes"]>;
type Source = Exclude<keyof Counts, "without_chain_fallback">;

const LINK = "font-medium text-liquid-outgoing underline-offset-4 hover:underline";
const SUBHEAD = "cursor-pointer py-2.5 text-sm font-medium text-liquid-outgoing hover:underline";
const KEPT: Record<Routing["kept"][number]["reason"], string> = {
  direct_vote: "Direct vote",
  no_delegations: "No delegation",
  none_available: "No matching category",
  router_unavailable: "Missing category score",
  loop: "Loop with no ballot",
};

function Panel({ title, initiallyOpen, children }: {
  title: string;
  initiallyOpen?: boolean;
  children: React.ReactNode;
}) {
  return (
    <details open={initiallyOpen} className="liquid-panel group/panel">
      <summary className="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 px-3 py-3 hover:bg-accent/40 @min-[38rem]:px-5 [&::-webkit-details-marker]:hidden">
        <span className="font-story-serif text-xl font-medium tracking-tight @min-[38rem]:text-2xl">{title}</span>
        <ChevronDown aria-hidden className="size-4 shrink-0 text-liquid-outgoing group-open/panel:rotate-180" />
      </summary>
      <div className="space-y-3 border-t border-story-rule p-3 @min-[38rem]:p-5">{children}</div>
    </details>
  );
}

export function TraceCity({ trace, onThreshold, exercise }: Props & { exercise: boolean }) {
  const { directory } = useAccount();
  const { question, routing } = trace;
  const citywide = question.jurisdiction === "city";
  const place = directory.jurisdictions.get(question.jurisdiction) ?? question.jurisdiction;
  const scope = citywide ? "across the city" : "in " + place;
  const draft = question.open === null;
  const hasSweep = !trace.viewer_proxy && trace.sweep.length > 1 && trace.scores.some((s) => s.probability !== null);

  return (
    <div className="@container space-y-3 text-sm [overflow-wrap:anywhere]">
      <Panel title={draft ? `Where would votes go ${scope}?` : `How would votes count ${scope}?`}
        initiallyOpen={exercise}>
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-story-ink-2">
          <span>{draft ? "Draft · No ballots yet" : question.open ? "If voting closed now" : "Replay with today’s delegations"}</span>
          <span className="text-xs tabular-nums">
            {trace.voters} eligible voters · {trace.viewer_proxy ? "Personal proxies" : percent(routing.threshold) + " threshold"}
          </span>
        </div>
        {routing.outcomes && <Coverage trace={trace} counts={routing.outcomes} exercise={exercise} />}
        <Breakdown trace={trace} />
      </Panel>
      {hasSweep && (
        <Panel title="What changes when the threshold moves?">
          <Sweep trace={trace} onThreshold={onThreshold} />
        </Panel>
      )}
    </div>
  );
}

function Coverage({ trace, counts, exercise }: { trace: MeasureTrace; counts: Counts; exercise: boolean }) {
  const { directory } = useAccount();
  const comparison = useRef<HTMLDetailsElement>(null);
  const [reviewed, setReviewed] = useState(false);
  const [active, setActive] = useState<Source | null>(null);
  const { voters, routing, viewer_proxy: proxy } = trace;
  const { direct, delegate, uncast, without_chain_fallback: withoutChain } = counts;
  const cast = voters - uncast;
  const withoutRep = direct + delegate;
  const abstentions = routing.viewer?.abstained ? 1 : 0;
  const sent = votesSent(voters, routing);
  const share = (n: number) => voters ? percent(n / voters, 1) : "—";
  const toggle = (key: Source) => setActive(key === active ? null : key);
  const sources: { key: Source; label: string; color: string; detail: string }[] = [
    { key: "direct", label: "Voted directly", color: "bg-liquid-incoming",
      detail: `Residents cast ${direct} of their own votes. Personal ballots take priority over delegation and representative fallback.` },
    { key: "delegate", label: proxy ? "Via proxy" : "Via delegate", color: proxy ? "bg-[#de802f]" : "bg-[#24599b]",
      detail: sent ? `${delegate} of the ${sent} votes sent to a ${proxy ? "proxy" : "delegate"} reached someone who voted. The first ballot in each chain counts.`
        : "No votes entered a delegation chain on this measure." },
    { key: "representative", label: "District representative", color: "bg-[#80502c]",
      detail: `District representatives covered ${withoutChain - withoutRep} votes that never entered a chain and ${cast - withoutChain} that went through a chain without finding a ballot.` },
    { key: "uncast", label: "Uncast", color: "bg-story-axis",
      detail: uncast ? `Votes without a ballot from the chain or the district representative remained uncast (${uncast - abstentions}).${abstentions ? " Your abstention adds one more." : ""}`
        : "Every eligible voter had a ballot counted on this measure." },
  ];
  const selected = sources.find((s) => s.key === active);
  const exerciseRules = [
    ["No representative fallback", withoutRep],
    ["Cover only votes outside chains", withoutChain],
    ["Also cover stalled chains", cast],
  ] as const;
  const rules = [
    ["Cover skipped votes even when a chain finds no ballot", cast],
    ["Cover only votes that never entered a chain", withoutChain],
    ["No representative fallback", withoutRep],
  ] as const;

  function compareRules() {
    const target = comparison.current;
    if (!target) return;
    const city = target.parentElement?.closest("details");
    if (city) city.open = true;
    target.open = true;
    setReviewed(true);
    target.querySelector("summary")?.focus({ preventScroll: true });
    const panel = target.closest('[aria-label="Account content"]');
    if (panel) panel.scrollTop += target.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12;
  }

  const viewer = routing.viewer;
  useExerciseStep("fallback", !exercise || !viewer?.representative || !viewer.office_voted ||
    !viewer.choice || viewer.chain.length < 2 ? null : reviewed ? {
    current: 2, total: 2, complete: true,
    evidence: `Your representative ${personLabel(directory, viewer.representative)} votes ${choiceLabel(undefined, viewer.choice)} for you.`,
    instruction: <>Representatives cover {cast - withoutRep} votes, including <strong>{cast - withoutChain} from chains like yours</strong>.<br />{uncast} remain uncast.</>,
  } : {
    current: 1, total: 2,
    instruction: "Who covers your school meals vote when the chain ends?",
    action: { label: "Compare fallback rules", onClick: compareRules },
  });

  return (
    <section className="space-y-2" aria-label="Voting coverage">
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 tabular-nums">
        <strong className="font-semibold">{share(cast)} voting coverage</strong>
        <span className="text-xs text-story-ink-2">{cast} of {voters} votes counted</span>
      </div>
      <div className="flex h-7 gap-px overflow-hidden rounded-md">
        {sources.map(({ key, label, color }) => counts[key] > 0 && (
          <button type="button" key={key} aria-pressed={active === key} onClick={() => toggle(key)}
            className={cn(color, "min-w-0 cursor-pointer hover:brightness-110 focus-visible:-outline-offset-4 aria-pressed:brightness-110")}
            style={{ flex: counts[key] }} aria-label={`${label} · ${counts[key]} of ${voters}`}
            title={`${label} · ${counts[key]} · ${share(counts[key])}`} />
        ))}
      </div>
      <div className="grid grid-cols-2 gap-1 @min-[41rem]:grid-cols-[1fr_1fr_1.3fr_0.9fr]">
        {sources.map(({ key, label, color }) => (
          <button type="button" key={key} onClick={() => toggle(key)} aria-pressed={active === key}
            className="group flex min-w-0 items-start gap-1.5 rounded p-1 text-left text-xs leading-5 hover:bg-accent/60 aria-pressed:bg-accent">
            <span aria-hidden className={cn("mt-1 size-2.5 shrink-0 rounded-xs", color)} />
            <span className="tabular-nums">
              <span className="block text-story-ink-2 group-hover:underline">{label}</span>
              <strong className="font-semibold">{share(counts[key])}</strong>
              <span className="text-muted-foreground"> · {counts[key]}</span>
            </span>
          </button>
        ))}
      </div>
      {selected && <p role="status" className="rounded-md bg-accent/60 p-3 text-[0.8125rem]">{selected.detail}</p>}
      <details ref={comparison} data-exercise-focus={exercise && reviewed ? "fallback" : undefined} className="border-t border-story-rule"
        onToggle={(event) => { if (exercise && event.currentTarget.open) setReviewed(true); }}>
        <summary className={SUBHEAD}>Compare fallback rules</summary>
        {exercise ? (
          <table aria-label="Citywide votes by fallback rule" className="w-full text-right text-xs tabular-nums @min-[36rem]:text-[0.8125rem]">
            <thead>
              <tr className="text-story-ink-2">
                <th scope="col" className="py-1.5 pl-1.5 text-left font-medium">Citywide rule</th>
                <th scope="col" className="whitespace-nowrap px-1.5 font-medium">Counted</th>
                <th scope="col" className="whitespace-nowrap px-1.5 font-medium">Uncast</th>
              </tr>
            </thead>
            <tbody>
              {exerciseRules.map(([label, total], index) => (
                <tr key={label} className={cn("border-t border-story-rule", index === 2 && "bg-[var(--ice)]/30 font-semibold")}>
                  <th scope="row" className="px-1.5 py-1.5 text-left font-medium @max-[18rem]:py-1">
                    {label}{index === 2 && <span className="ml-1.5 text-xs font-semibold text-liquid-outgoing">Current</span>}
                  </th>
                  <td className="px-1.5">{total}</td>
                  <td className="px-1.5">{voters - total}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <>
            <p className="mb-2 text-[0.8125rem] text-story-ink-2">
              Each rule keeps the same personal ballots and delegation chains. Only the district representative’s role changes.
            </p>
            <dl className="divide-y divide-story-rule text-[0.8125rem]">
              {rules.map(([label, count], index) => (
                <div key={label} className="flex items-baseline justify-between gap-3 py-2">
                  <dt>{label}{index === 0 && <span className="ml-2 rounded bg-accent px-1.5 py-0.5 text-xs font-medium">Current</span>}</dt>
                  <dd className="shrink-0 text-right tabular-nums">
                    <strong className="font-semibold">{count} of {voters}</strong>
                    <span className="block text-xs text-muted-foreground @min-[36rem]:ml-3 @min-[36rem]:inline-block @min-[36rem]:w-14">{share(count)}</span>
                  </dd>
                </div>
              ))}
            </dl>
          </>
        )}
      </details>
    </section>
  );
}

function Breakdown({ trace }: { trace: MeasureTrace }) {
  const { directory } = useAccount();
  const { routing } = trace;
  const draft = trace.question.open === null;
  const kept = routing.kept.reduce((sum, entry) => sum + entry.votes, 0);
  const longest = routing.metrics.chain_lengths.reduce((most, entry) => Math.max(most, entry.hops), 0);
  const loops = routing.metrics.loops.length;
  return (
    <div className="divide-y divide-story-rule border-t border-story-rule">
      {draft && (
        <p className="pb-3 pt-2 text-story-ink-2">
          {trace.voters - kept} of {trace.voters} votes would go to a {trace.viewer_proxy ? "proxy" : "delegate"} before anyone voted.
        </p>
      )}
      <details>
        <summary className={SUBHEAD}>{draft ? "Who would hold the votes?" : "Who decides the most votes?"}</summary>
        <p className="mb-3 text-[0.8125rem] text-story-ink-2">
          {draft ? "Each chain stops at its last person or a loop." : "Totals include votes decided by district representatives."}{" "}
          The largest share {draft ? "held" : "decided"} by one person is {percent(routing.metrics.largest_share, 1)}.
          {longest > 0 && ` The longest chain is ${longest} ${longest === 1 ? "hop" : "hops"}.`}
          {loops > 0 && ` ${loops} ${loops === 1 ? "loop has" : "loops have"} no ballot.`}
        </p>
        <div className="grid gap-4 pb-3 @min-[38rem]:grid-cols-2">
          {routing.resolvers.length > 0 && (
            <RankedList title={draft ? "Most votes held" : "Most votes decided"}
              rows={routing.resolvers.map((r) => ({
                id: r.person, name: personLabel(directory, r.person), href: profileHref(directory, r.person), votes: r.votes,
              }))} />
          )}
          {routing.by_category.length > 0 && (
            <RankedList title="First topic in the chain"
              rows={routing.by_category.map((r) => ({ id: r.category, name: r.category, votes: r.votes }))} />
          )}
        </div>
      </details>
      {routing.flows.length > 0 && (
        <details>
          <summary className={SUBHEAD}>From topic to {draft ? "final holder" : "final voter"}</summary>
          <table className="mb-3 w-full table-fixed text-left text-[0.8125rem]">
            <caption className="sr-only">Most common routes from a topic to a person</caption>
            <thead className="text-xs text-story-ink-2">
              <tr>
                <th scope="col" className="w-[48%] py-2 pr-2 font-medium">First topic</th>
                <th scope="col" className="pr-2 font-medium">{draft ? "Held by" : "Decided by"}</th>
                <th scope="col" className="w-11 text-right font-medium">Votes</th>
              </tr>
            </thead>
            <tbody>
              {routing.flows.map(({ category, resolver, votes }) => (
                <tr key={`${category}-${resolver}`} className="border-t border-story-rule">
                  <td className="py-1.5 pr-2">{category}</td>
                  <td className="pr-2">
                    <AppLink href={profileHref(directory, resolver)} className={LINK}>{personLabel(directory, resolver)}</AppLink>
                  </td>
                  <td className="text-right tabular-nums">{votes}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </details>
      )}
      {kept > 0 && (
        <details>
          <summary className={SUBHEAD}>Why {kept} {kept === 1 ? "vote never enters" : "votes never enter"} a chain</summary>
          <dl className="max-w-md space-y-1 pb-2 text-[0.8125rem]">
            {routing.kept.map(({ reason, votes }) => (
              <div key={reason} className="flex justify-between gap-3">
                <dt>{reason === "no_delegations" && trace.viewer_proxy ? "No personal proxy" : KEPT[reason]}</dt>
                <dd className="tabular-nums">{votes}</dd>
              </div>
            ))}
          </dl>
        </details>
      )}
    </div>
  );
}

function RankedList({ title, rows }: {
  title: string;
  rows: { id: string; name: string; href?: string; votes: number }[];
}) {
  const [more, setMore] = useState(false);
  const limit = 4;
  return (
    <div className="space-y-2 text-[0.8125rem]">
      <p className="liquid-label">{title}</p>
      <ol className="space-y-1.5">
        {rows.slice(0, more ? undefined : limit).map(({ id, name, href, votes }) => (
          <li key={id} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1">
            {href ? <AppLink href={href} className={LINK}>{name}</AppLink> : <span>{name}</span>}
            <span className="tabular-nums">{votes}</span>
            <span className="col-span-2 h-1.5 rounded-full bg-muted" aria-hidden>
              <span className="block h-full rounded-full bg-story-accent" style={{ width: percent(votes / rows[0].votes, 1) }} />
            </span>
          </li>
        ))}
      </ol>
      {rows.length > limit && (
        <button type="button" aria-expanded={more} className={cn(LINK, "min-h-8")} onClick={() => setMore(!more)}>
          {more ? "Show fewer" : `Show ${rows.length - limit} more`}
        </button>
      )}
    </div>
  );
}

const PLOT = { height: 200, left: 46, right: 6, top: 12, bottom: 28 };

function Sweep({ trace, onThreshold }: Props) {
  const { directory, scenario } = useAccount();
  const { sweep, routing } = trace;
  const [chart, measured] = useElementWidth<HTMLDivElement>();
  const group = useId();
  const width = measured || 520;
  const plotWidth = width - PLOT.left - PLOT.right;
  const plotHeight = PLOT.height - PLOT.top - PLOT.bottom;
  const top = Math.max(0.1, Math.ceil(Math.max(...sweep.map((row) => row.delegated_share)) * 10) / 10);
  const ticks = sweep.filter((_, i) => plotWidth >= 400 || i % 3 === 0 || i === sweep.length - 1);
  // One equal-width radio target per simulated threshold, centered on the plotted points.
  const x = (value: number) => PLOT.left + plotWidth * (sweep.findIndex((r) => r.threshold === value) + 0.5) / sweep.length;
  const y = (share: number) => PLOT.top + plotHeight - (share / top) * plotHeight;
  const current = sweep.find((r) => r.threshold === routing.threshold) ?? sweep[0];
  const ballots = trace.question.open !== null;
  const series = [
    { key: "delegated_share", name: "Sent to a delegate", color: seriesColor(0) },
    { key: "reached_share", name: "Reached a delegate’s ballot", color: seriesColor(1) },
  ] as const;
  const lines = ballots ? series : series.slice(0, 1);

  return (
    <div className="space-y-3">
      <p className="text-story-ink-2">
        A higher threshold rules out more topic matches. Select a point to update this trace for all {trace.voters} eligible voters.
      </p>
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <span className="font-semibold tabular-nums">Threshold · {percent(current.threshold)}</span>
        <button type="button" disabled={current.threshold === scenario.threshold} onClick={() => onThreshold(scenario.threshold)}
          className={cn(LINK, "min-h-8 text-xs disabled:text-muted-foreground disabled:no-underline")}>
          Reset to {percent(scenario.threshold)}
        </button>
      </div>
      <div className="flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] tabular-nums" aria-live="polite">
        {lines.map(({ key, name, color }) => (
          <span key={key} className="inline-flex items-center gap-2">
            <span aria-hidden className={cn("w-5 shrink-0 border-t-2", key === "reached_share" && "border-dashed")} style={{ borderColor: color }} />
            {name} · {percent(current[key], 1)}
          </span>
        ))}
      </div>
      <div ref={chart} className="relative">
        <svg viewBox={`0 0 ${width} ${PLOT.height}`} className="w-full" aria-hidden>
          <g transform={`translate(${PLOT.left},0)`}>
            <AxisY y={y} ticks={[0, top / 2, top]} format={percent} width={plotWidth} />
          </g>
          <AxisX x={x} ticks={ticks.map((row) => row.threshold)} y={PLOT.top + plotHeight} format={percent} />
          <line x1={x(current.threshold)} x2={x(current.threshold)} y1={PLOT.top} y2={PLOT.top + plotHeight}
            stroke={INK.muted} strokeDasharray="3 3" />
          {lines.map(({ key, color }) => (
            <g key={key}>
              <polyline points={sweep.map((r) => `${x(r.threshold)},${y(r[key])}`).join(" ")}
                fill="none" stroke={color} strokeWidth="2" strokeDasharray={key === "reached_share" ? "5 4" : undefined} />
              {sweep.map((r) => (
                <circle key={r.threshold} cx={x(r.threshold)} cy={y(r[key])} r={r === current ? 6 : 3.5}
                  fill={color} stroke={INK.surface} strokeWidth={1.5} />
              ))}
            </g>
          ))}
        </svg>
        <div role="radiogroup" aria-label="Set threshold for this trace"
          className="absolute inset-y-0 flex" style={{ left: PLOT.left, right: PLOT.right }}>
          {sweep.map((r) => {
            const label = [percent(r.threshold) + " threshold", ...lines.map((s) => s.name + " " + percent(r[s.key], 1))].join(" · ");
            return (
              <label key={r.threshold} title={label} className="relative flex-1 rounded hover:bg-story-accent/10 has-[:focus-visible]:outline-2">
                <input name={group} type="radio" className="absolute inset-0 size-full cursor-pointer opacity-0"
                  aria-label={label} value={r.threshold} checked={r === current} onChange={() => onThreshold(r.threshold)} />
              </label>
            );
          })}
        </div>
      </div>
      <details className="border-t border-story-rule">
        <summary className={SUBHEAD}>View as a table</summary>
        <table className="w-full table-fixed text-right text-xs tabular-nums @min-[36rem]:text-[0.8125rem]">
          <thead className="text-story-ink-2">
            <tr>
              <th scope="col" className="w-[4.5rem] py-2 text-left font-medium">Threshold</th>
              <th scope="col" className="px-1 font-medium">Sent<span className="hidden @min-[32rem]:inline"> to a delegate</span></th>
              {ballots && <th scope="col" className="px-1 font-medium">Reached<span className="hidden @min-[32rem]:inline"> a delegate’s ballot</span></th>}
              <th scope="col" className="w-[31%] pl-1 font-medium">Largest share{ballots && " after fallback"}</th>
            </tr>
          </thead>
          <tbody>
            {sweep.map((r) => (
              <tr key={r.threshold} className={cn("border-t border-story-rule", r === current && "bg-accent font-semibold")}>
                <th scope="row" className="text-left">
                  <button type="button" aria-pressed={r === current} onClick={() => onThreshold(r.threshold)}
                    className={cn(LINK, "min-h-10 px-2 underline")}>{percent(r.threshold)}</button>
                </th>
                {lines.map(({ key }) => <td key={key} className="px-1">{percent(r[key], 1)}</td>)}
                <td className="py-1 pl-1">
                  {percent(r.largest_share, 1)}
                  {r.largest_resolver && Math.round(r.largest_share * trace.voters) > 1 && (
                    <span className="block text-xs text-muted-foreground">{personLabel(directory, r.largest_resolver)}</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
