"use client";

import * as Tooltip from "@radix-ui/react-tooltip";
import { ChevronDown, Circle, CircleX, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";
import type { Scorecard } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink } from "./app-link";
import { percent, personLabel, profileHref } from "./people";
import { PersonAvatar } from "./person-bits";
import { Metric, MetricKey, type ChartSetup } from "./replay-metrics";
import type { AgreementQuiz } from "./training-record";
import type { ReplayFilter, SegmentFilter, SetupKey } from "./representation";

const COLUMNS = "grid grid-cols-2 items-center gap-x-4 gap-y-1.5 px-3 py-2.5 @min-[41rem]:grid-cols-[1.1fr_1fr_1fr] @min-[41rem]:gap-x-6 @min-[41rem]:px-4";
const LINK = "text-liquid-outgoing hover:underline underline-offset-2";
const sections = ["How scores work", "Proxy record", "District election"] as const;
export type Section = typeof sections[number];

function ProxyRecord({ data, id }: { data: Scorecard; id?: string }) {
  const { directory } = useAccount();
  const { proxy: record, representative_record: rep } = data;
  if (!id || !record || !rep) return (
    <p>{!id && rep ? "Nobody beat your representative’s estimated match."
      : "There’s no earlier voting record to estimate this match."} You can still try a proxy by name.</p>
  );
  return (
    <p>
      Before delegation began, you and <strong>{personLabel(directory, id)}</strong> both voted on {record.cast} {record.cast === 1 ? "question" : "questions"}.
      {record.cast > 0 && <> Your direct agreement was <strong>{percent(record.agreed / record.cast, 1)}</strong> ({record.agreed} of {record.cast}).</>}
      {" "}Including representative fallback, this proxy would have matched {record.delivered} of your {record.votes} votes.
      Your representative matched {rep.agreed}. The estimated match is <strong>{percent(record.estimate, 1)}</strong> for
      this proxy and <strong>{percent(rep.estimate, 1)}</strong> for your representative. We pull short records closer to
      the city average and suggest only people who beat your representative’s estimate.
      The chart tests a separate set of later votes.
    </p>
  );
}

export function RepresentationCharts({ quiz, data, proposal, setups, total, active, section, onSection, filter, onFilter, onNavigate, onTryProxy }: {
  quiz: AgreementQuiz;
  data: Scorecard;
  proposal: Scorecard | null;
  setups: ChartSetup[];
  total: number;
  active: SetupKey;
  section: Section | null;
  onSection: (value: Section | null) => void;
  onTryProxy: (person: string) => void;
  filter?: ReplayFilter;
  onFilter: (filter: SegmentFilter) => void;
  onNavigate: () => void;
}) {
  const { directory, delegations, proxy } = useAccount();
  const { election } = data;
  const { choosing } = quiz;
  const proxies = setups.filter(({ kind }) => kind === "proxy");
  return (
    <section aria-label="Agreement and voting coverage by setup" className="liquid-panel divide-y divide-story-rule">
      <div className="divide-y divide-story-rule" data-training={choosing ? "agreement-chart" : undefined}>
        <div className={cn(COLUMNS, "hidden bg-story-page/60 @min-[41rem]:grid", choosing && "!pr-10")}>
          <h3 className="font-semibold">Setup</h3>
          <div>
            <h3 className="font-semibold">Agreement</h3>
            <p className="text-xs text-muted-foreground">Matched your simulated choice</p>
          </div>
          <div>
            <h3 className="font-semibold">Voting Coverage</h3>
            <p className="text-xs text-muted-foreground">Who cast your vote?</p>
          </div>
        </div>
        <Tooltip.Provider delayDuration={120}>
          {setups.map((setup) => {
            const { key, person, label } = setup;
            const wrong = choosing && quiz.selected?.key === key;
            return (
              <div key={key} className="relative" data-training-context={key === "own" || undefined}>
                {choosing && (
                  <button type="button" onClick={() => quiz.setAnswer(key)}
                    aria-label={`Choose ${label}, Agreement ${percent(setup.matched / total, 1)}, Voting coverage ${percent(setup.covered / total, 1)}`}
                    aria-pressed={wrong}
                    className={cn("absolute inset-0 z-10 flex w-full items-center justify-end rounded-md pr-2 text-story-accent hover:bg-liquid-outgoing/5 hover:ring-1 hover:ring-inset hover:ring-liquid-outgoing",
                      wrong && "bg-liquid-warning/5 text-liquid-warning")}>
                    {wrong ? <CircleX className="size-5" aria-hidden /> : <Circle className="size-5" aria-hidden />}
                  </button>
                )}
                <div inert={choosing} className={cn(COLUMNS, key === active && "bg-[var(--ice)]/15", key === "preview" && "bg-accent/40",
                  choosing && "!pr-10 @max-[41rem]:!py-1 @max-[41rem]:gap-y-0.5 @max-[41rem]:gap-x-2")}>
                  <div data-setup-name className="col-span-2 flex min-w-0 items-center gap-2 @min-[41rem]:col-span-1">
                    <span data-setup-caption>{person ? <PersonAvatar directory={directory} id={person} size="sm" />
                      : <span className="grid size-7 shrink-0 place-items-center rounded-full bg-secondary text-liquid-outgoing">
                        <UsersRound className="size-4" aria-hidden />
                      </span>}</span>
                    <div className="min-w-0 [overflow-wrap:anywhere]">
                      <h4 className="flex flex-wrap items-center gap-x-2 font-semibold">
                        {label}
                        {key === active && <span data-setup-caption className="rounded-full bg-[var(--ice)]/60 px-2 text-xs font-medium">Active</span>}
                        {key === "preview" && <span className="rounded-full border border-liquid-outgoing/40 px-2 text-xs font-medium text-liquid-outgoing">Preview</span>}
                      </h4>
                      <div data-setup-caption className="flex flex-wrap items-baseline gap-x-1 text-xs text-muted-foreground">
                        {key === "proxy" && !proxy && "Suggested · "}
                        {person ? (
                          <AppLink onClick={onNavigate} className="hover:underline" href={profileHref(directory, person)}>
                            {personLabel(directory, person)}
                          </AppLink>
                        ) : <span>{delegations.length} {delegations.length === 1 ? "topic" : "topics"}</span>}
                        {!choosing && key === "proxy" && !proxy && person && (
                          <><span>·</span><button type="button" className={LINK} onClick={() => onTryProxy(person)}
                            aria-label={`Preview suggested proxy ${personLabel(directory, person)}`}>Preview</button></>
                        )}
                      </div>
                    </div>
                  </div>
                  <Metric label="Agreement" total={total} setup={setup} selected={filter} onSelect={onFilter} />
                  <Metric label="Voting Coverage" total={total} setup={setup} selected={filter} onSelect={onFilter} />
                </div>
              </div>
            );
          })}
        </Tooltip.Provider>
      </div>
      <div className="flex flex-wrap justify-between gap-x-4 gap-y-1 px-3 py-1.5 text-xs text-story-ink-2 @min-[41rem]:px-4">
        <MetricKey setups={setups} />
        <div className="flex flex-wrap gap-x-4">
          {sections.map((name) => (
            <button key={name} type="button" className={cn(LINK, "flex min-h-8 items-center gap-1 font-medium")}
              aria-expanded={section === name} onClick={() => onSection(section === name ? null : name)}>
              {name} <ChevronDown aria-hidden className={cn("size-3.5", section === name && "rotate-180")} />
            </button>
          ))}
        </div>
      </div>
      {section && (
        <div className="space-y-2 bg-story-page/60 px-4 py-3 leading-relaxed text-story-ink-2 [&>p]:max-w-prose">
          {section === "How scores work" && (
            <>
              <p><strong>Agreement</strong> is the share of skipped questions where the vote cast for you matched your simulated choice.
                The essay calls this stand-in fidelity. An uncast vote counts as a miss.</p>
              <p><strong>Voting Coverage</strong> is the share of those same questions where anyone cast a vote for you.
                The first person in your delegation chain who votes decides. Stripes mark a vote cast further down the chain.</p>
              <p>If nobody in the chain votes, your district representative can still vote for you.
                If they skip too, your vote stays uncast.</p>
              <p>Each setup applies citywide. These results are for your simulated account. The essay averages many cities.</p>
            </>
          )}
          {section === "Proxy record" && (proxies.length
            ? proxies.map(({ key, person }) => <ProxyRecord key={key} id={person} data={key === "preview" && proposal ? proposal : data} />)
            : <ProxyRecord data={data} />)}
          {section === "District election" && (
            <>
              <p>In {directory.jurisdictions.get(election.district) ?? "your district"}, {election.turnout} of {election.eligible} eligible residents voted.
                The elected representative is {personLabel(directory, election.elected)}.</p>
              <ul className="max-w-prose divide-y text-sm tabular-nums">
                {election.candidates.map(({ person, votes }) => (
                  <li key={person} className="flex items-baseline justify-between gap-3 py-1">
                    <span>
                      <AppLink className={LINK} href={profileHref(directory, person)} onClick={onNavigate}>{personLabel(directory, person)}</AppLink>
                      {person === election.elected && " · Elected"}
                      {person === election.viewer_voted_for && " · Your vote"}
                    </span>
                    <span className="shrink-0">{votes} {votes === 1 ? "vote" : "votes"}</span>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}
