"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ChevronDown, Loader2 } from "lucide-react";
import { getScorecardAction } from "@/actions/delegation-actions";
import { INK, seriesColor } from "@/lib/story/palette";
import type { Scorecard as ScorecardData, ScorecardRow } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink as Link, HUB_HREF } from "./app-link";
import { choiceLabel, findQuestion } from "./ballots";
import { CategoryHistory } from "./category-history";
import { percent, personLabel, profileHref } from "./people";

type Arrangement = ScorecardRow["arrangement"];
type Replay = ScorecardData["replay"][number];

const ARRANGEMENTS: Arrangement[] = ["representative", "proxy", "own"];
const LABELS = {
  representative: "District representative",
  proxy: "Personal proxy",
  own: "Topic delegates",
};

const PARTS = [
  { key: "matched", label: "matched", swatch: seriesColor(0) },
  { key: "contrary", label: "differed", swatch: seriesColor(1) },
  { key: "not_cast", label: "uncast", swatch: INK.empty },
] as const;

const UNDERLINE = "font-medium underline decoration-story-axis underline-offset-4 hover:decoration-current";

/** Keep the preview and the detailed replay on the very same cohort of skips. */
function useScorecard() {
  const { ready, scenario, delegations, preset, proxy, historyRevision } = useAccount();
  const request = JSON.stringify({
    delegations: delegations.map(({ category, delegate }) => ({ category, delegate })),
    viewer_proxy: proxy,
    threshold: scenario.threshold,
    preset: preset?.id ?? null,
  });
  const [loaded, setLoaded] = useState<{ request: string; data: ScorecardData | null } | null>(null);
  const [attempt, setAttempt] = useState(0);

  // A completed history check must not unmount any check still running.
  useEffect(() => {
    if (!ready) return;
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
  }, [ready, request, historyRevision.replay, attempt]);

  const data = ready && loaded?.request === request ? loaded.data : undefined;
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

  const rows = ARRANGEMENTS.flatMap((key) => data?.rows.filter((row) => row.arrangement === key) ?? []);
  const active: Arrangement = proxy ? "proxy" : delegations.length ? "own" : "representative";
  const available = (key: Arrangement) => {
    if (key === "own" && data?.unjudged_categories.length) return false;
    // A manual proxy can supply ballots even without any prior voting record.
    if (key === "proxy" && !proxy && !data?.proxy) return false;
    return true;
  };
  return { data, status, rows, active, available };
}

export function RepresentationSummary() {
  const { data, status, rows, active, available } = useScorecard();
  return (
    <section className="liquid-panel @container space-y-3 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-medium">
          {data?.skipped ? <>Matches on {data.skipped} skipped questions</> : "Past agreement"}
        </p>
        <Link href="/liquid/representation" className="inline-flex items-center gap-1 text-liquid-outgoing hover:underline">
          Compare representation <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </div>
      {!data ? status : !data.skipped ? (
        <p className="text-muted-foreground">No skipped questions to replay yet.</p>
      ) : (
        <dl className="grid gap-2 @min-[34rem]:grid-cols-3">
          {rows.map((row) => (
            <div key={row.arrangement} className="flex flex-wrap items-center justify-between gap-1.5 @min-[34rem]:flex-col @min-[34rem]:items-start">
              <dt className="text-xs text-muted-foreground">{LABELS[row.arrangement]}</dt>
              <dd className="flex flex-wrap items-center gap-2 font-medium tabular-nums">
                {available(row.arrangement)
                  ? <>{row.matched} of {data.skipped}</>
                  : row.arrangement === "own" ? "Check history" : "No suggestion"}
                {active === row.arrangement && <Active />}
              </dd>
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

/** Evidence for choosing a proxy comes from a separate era, before delegation. */
function ProxyEvidence({ data }: { data: ScorecardData }) {
  const { proxy } = useAccount();
  const { representative_record: rep, proxy: record } = data;
  const id = proxy ?? record?.person;
  if (!id) return (
    <p className="text-muted-foreground">
      {rep ? "Nobody beat your representative’s estimated agreement."
        : "You have no earlier votes to recommend a proxy from."}{" "}
      Your representative covers skips until you choose someone.{" "}
      <Link className={UNDERLINE} href={HUB_HREF + "?proxy=edit"}>Choose by name</Link>
    </p>
  );
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-muted-foreground">
      <span>{proxy ? "Chosen" : "Suggested"} · <Person id={id} /></span>
      <Link className={UNDERLINE} href={HUB_HREF + "?proxy=edit"}>Compare proxies</Link>
      {record && rep ? (
        <details className="w-full text-xs leading-relaxed">
          <summary className="cursor-pointer text-foreground">
            {record.agreed} matches on {record.cast} shared ballots before delegation
          </summary>
          <p className="mt-1 max-w-prose">
            Of your {record.votes} earlier votes, this proxy would have matched {record.delivered} including
            representative fallback. Your representative matched {rep.agreed}. We adjust for luck by pulling
            shorter records closer to the city average. The adjusted estimates are{" "}
            {percent(record.estimate, 1)} for this proxy and {percent(rep.estimate, 1)} for your
            representative. Only someone who beats that baseline earns a suggestion.
          </p>
        </details>
      ) : <p className="w-full text-xs">No earlier voting record to compare. The replay uses the proxy you chose.</p>}
    </div>
  );
}

function Breakdown({ row, baseline }: { row: ScorecardRow; baseline: number }) {
  const delta = row.matched - baseline;
  return (
    <>
      <div className="flex h-2.5 gap-0.5 overflow-hidden rounded-xs" aria-hidden>
        {PARTS.map(({ key, swatch }) =>
          row[key] > 0 ? <span key={key} style={{ flex: row[key], background: swatch }} /> : null
        )}
      </div>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums text-muted-foreground">
        {PARTS.map(({ key, label, swatch }) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className="size-2.5 rounded-xs" style={{ background: swatch }} aria-hidden />
            {row[key]} {label}
          </li>
        ))}
        {row.arrangement !== "representative" && (
          <li className="font-medium text-foreground">
            {delta === 0
              ? "Tied with your representative"
              : <>{Math.abs(delta)} {delta > 0 ? "more" : "fewer"} {Math.abs(delta) === 1 ? "match" : "matches"} than your representative</>}
          </li>
        )}
      </ul>
    </>
  );
}

function ReplayQuestion({ item, arrangements, open }: {
  item: Replay;
  arrangements: Arrangement[];
  open: boolean;
}) {
  const { scenario, proxy } = useAccount();
  const question = findQuestion(scenario, item.question_id);
  const matches = arrangements.filter((key) => item.outcomes[key].agrees);
  const describe = (choice: string[]) => choiceLabel(question, choice) || "None approved";
  const category = !proxy && arrangements.includes("own") && item.outcomes.own.category;

  return (
    <details open={open} className="group">
      <summary className="flex cursor-pointer items-center gap-3 px-4 py-3 hover:bg-accent/60">
        <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1">
          <span className="font-medium">{question?.title ?? item.question_id}</span>
          <span className="text-xs text-muted-foreground">
            {matches.length === 1 ? LABELS[matches[0]] + " matched"
              : matches.length === arrangements.length ? "All matched"
              : matches.length === 0 ? "No matches" : <>{matches.length} of {arrangements.length} matched</>}
          </span>
        </span>
        <ChevronDown aria-hidden className="size-4 shrink-0 group-open:rotate-180" />
      </summary>
      <div className="space-y-3 px-4 pb-4">
        <p className="rounded-md bg-accent/65 px-3 py-2 text-story-ink-2">
          Your simulated choice · <strong className="font-medium">{describe(item.own_choice)}</strong>
        </p>
        <dl className="divide-y">
          {arrangements.map((key) => {
            const result = item.outcomes[key];
            return (
              <div key={key} className="grid gap-1 py-2 @min-[32rem]:grid-cols-[11rem_minmax(0,1fr)]">
                <dt className="font-medium">{LABELS[key]}</dt>
                <dd className="space-y-0.5">
                  <p>
                    {result.choice ? describe(result.choice) : "Uncast"}
                    {result.agrees !== null && (
                      <span className={result.agrees ? "text-liquid-success" : "text-liquid-warning"}>
                        {result.agrees ? " · Matched" : " · Differed"}
                      </span>
                    )}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <Person id={result.person} />
                    {!result.choice ? " missed the vote in office"
                      : key !== "representative" && result.via_representative ? " · Representative fallback" : null}
                  </p>
                </dd>
              </div>
            );
          })}
        </dl>
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-xs text-liquid-outgoing">
          {category && (
            <Link className={UNDERLINE + " [overflow-wrap:anywhere]"} href={HUB_HREF + "?category=" + encodeURIComponent(category)}>
              Review “{category}”
            </Link>
          )}
          <Link className={UNDERLINE} href={"/liquid/votes/" + item.question_id}>
            See the actual closed vote
          </Link>
        </div>
      </div>
    </details>
  );
}

function ReplayQuestions({ replay, arrangements }: { replay: Replay[]; arrangements: Arrangement[] }) {
  const [all, setAll] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const { scenario } = useAccount();
  // Match the scorecard's rule for ranking and approvals. An absent ballot is distinct.
  const differences = replay.filter((item) => {
    const type = findQuestion(scenario, item.question_id)?.ballot_type;
    const choices = arrangements.map((key) => {
      const choice = item.outcomes[key].choice;
      return type === "approval" && choice ? JSON.stringify([...choice].sort()) : choice?.[0] ?? null;
    });
    return new Set(choices).size > 1;
  });
  const selected = all || differences.length === 0 ? replay : differences;
  const visible = expanded ? selected : selected.slice(0, 4);
  return (
    <section className="@container space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="font-story-serif text-2xl font-medium tracking-tight">Which votes would change?</h3>
        {differences.length > 0 && differences.length < replay.length && (
          <div className="flex flex-wrap gap-1 rounded-lg border p-1">
            {[false, true].map((every) => (
              <button key={String(every)} type="button" aria-pressed={every === all}
                className="rounded-md px-2.5 py-1.5 text-xs hover:bg-accent aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                onClick={() => { setAll(every); setExpanded(false); }}>
                {every ? "All skipped" : "Different choices"} · {every ? replay.length : differences.length}
              </button>
            ))}
          </div>
        )}
      </div>
      {differences.length === 0 && (
        <p className="text-muted-foreground">The available arrangements yield the same choices on every skip.</p>
      )}
      <div key={String(all)} className="liquid-panel divide-y">
        {visible.map((item, index) => (
          <ReplayQuestion key={item.question_id} item={item} arrangements={arrangements} open={index === 0} />
        ))}
      </div>
      {selected.length > 4 && (
        <button className="text-liquid-outgoing hover:underline" type="button" onClick={() => setExpanded(!expanded)}>
          {expanded ? "Show fewer" : <>Show all {selected.length} questions</>}
        </button>
      )}
    </section>
  );
}

/** Hold turnout fixed and compare the same skipped questions in every row. */
export function Scorecard() {
  const { delegations } = useAccount();
  const { data, status, rows, active, available } = useScorecard();
  if (!data) return status;
  const { questions, direct, skipped, election } = data;
  const baseline = rows.find((row) => row.arrangement === "representative")?.matched ?? 0;
  const winner = election.candidates.find((entry) => entry.person === election.elected);
  const arrangements = ARRANGEMENTS.filter(available);

  return (
    <div className="space-y-7 text-sm">
      <section className="space-y-4">
        <p className="max-w-3xl leading-relaxed text-muted-foreground">
          Since delegation began, this simulated account voted on {direct} of {questions} closed questions.{" "}
          {skipped ? (
            <>We replay the <strong className="font-medium text-foreground">{skipped} it skipped</strong>{" "}
              to see how often each arrangement would have matched your choice. Your votes stay unchanged.</>
          ) : "There are no skipped questions to compare yet."}
        </p>
        {skipped > 0 && (
          <>
            <ol className="liquid-panel divide-y" aria-label="Agreement on skipped votes">
              {rows.map((row) => (
                <li key={row.arrangement} className="space-y-2 p-4">
                  <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                    <h3 className="flex flex-wrap items-center gap-2 text-base font-semibold">
                      {LABELS[row.arrangement]} {row.arrangement === active && <Active />}
                    </h3>
                    {available(row.arrangement) && row.fidelity !== null && (
                      <p className="flex items-baseline gap-2 tabular-nums">
                        <span className="text-muted-foreground">{row.matched} of {skipped}</span>
                        <span className="text-lg font-semibold">{percent(row.fidelity, 1)}</span>
                      </p>
                    )}
                  </div>
                  {available(row.arrangement) && <Breakdown row={row} baseline={baseline} />}
                  {row.arrangement === "representative" ? (
                    <p className="text-muted-foreground">
                      <Person id={election.elected} /> won {winner?.votes ?? 0} of {election.turnout} votes in your district.
                    </p>
                  ) : row.arrangement === "proxy" ? (
                    <ProxyEvidence data={data} />
                  ) : !available("own") ? (
                    <>
                      <p className="text-muted-foreground">
                        The topic comparison is paused until every category has scores for past questions.
                        Check the missing history below to include topic delegates in the replay.
                      </p>
                      {data.unjudged_categories.map((category) => (
                        <CategoryHistory key={category} category={category} scope="replay" />
                      ))}
                    </>
                  ) : (
                    <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-muted-foreground">
                      <p>
                        {delegations.length > 0
                          ? <>{delegations.length} saved {delegations.length === 1 ? "category" : "categories"} · {row.via_representative} of {skipped} went to your representative</>
                          : "Without saved categories, every skip goes to your representative."}
                      </p>
                      <Link className={UNDERLINE} href={HUB_HREF}>Review delegates</Link>
                    </div>
                  )}
                </li>
              ))}
            </ol>
            <details className="text-xs leading-relaxed text-muted-foreground">
              <summary className="cursor-pointer font-medium text-foreground">How agreement is measured</summary>
              <p className="mt-1 max-w-prose">
                The essay calls this stand-in fidelity. We compare the first choice on ranked ballots and the full
                set of approvals on approval ballots. The first person in a chain who votes decides. If nobody votes,
                your district representative steps in. A missed office ballot leaves your vote uncast and counts
                as a miss. These results come from this single simulated account. The essay averages many cities.
              </p>
            </details>
          </>
        )}
      </section>

      {skipped > 0 && arrangements.length > 1 && (
        <ReplayQuestions replay={data.replay} arrangements={arrangements} />
      )}

      <section className="space-y-2">
        <h3 className="font-story-serif text-2xl font-medium tracking-tight">How often would votes reach you?</h3>
        <p className="max-w-3xl leading-relaxed text-muted-foreground">
          Across all {questions} questions, how often did someone else’s vote reach you or your own vote loop
          back? The essay calls this overhead. Each question counts once, even if you passed the vote on.
        </p>
        <dl className="divide-y tabular-nums">
          {rows.map((row) => (
            <div key={row.arrangement} className="flex flex-wrap justify-between gap-x-3 py-2">
              <dt>{LABELS[row.arrangement]}</dt>
              <dd className="font-medium">
                {available(row.arrangement) ? (
                  <>{row.reached} of {questions}
                    {questions > 0 && <span className="text-muted-foreground"> · {percent(row.overhead, 1)}</span>}
                  </>
                ) : "Unavailable"}
              </dd>
            </div>
          ))}
        </dl>
        <Link href={HUB_HREF + "?view=received"} className="inline-flex items-center gap-1 text-liquid-outgoing hover:underline">
          People who chose you <ArrowRight className="size-3.5" aria-hidden />
        </Link>
      </section>
    </div>
  );
}
