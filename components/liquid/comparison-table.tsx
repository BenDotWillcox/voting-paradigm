"use client";

import { Fragment, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { DelegateRecommendations, RecordMatch } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { compareBallots, type ComparisonSide, type ComparisonRow } from "./comparison";
import { percent, personLabel } from "./people";
import { RouteIcon, VoteDecision } from "./vote-route-badge";

function DirectAgreement({ match }: { match: RecordMatch }) {
  if (!match.cast) return <>No shared votes</>;
  return <>{percent(match.agreed / match.cast)} <span className="whitespace-nowrap text-xs text-muted-foreground">({match.agreed}/{match.cast})</span></>;
}

const metrics = [
  { label: "Estimated match", value: (m: RecordMatch) => percent(m.estimate, 1) },
  { label: "Matches with fallback", value: (m: RecordMatch) => <>{m.delivered} of {m.votes}</> },
  { label: "Direct agreement", value: (m: RecordMatch) => <DirectAgreement match={m} /> },
  { label: "Matches from fallback", value: (m: RecordMatch) =>
    m.votes === m.cast ? "None needed" : `${m.delivered - m.agreed} of ${m.votes - m.cast}` },
  { label: "Voting rate", value: (m: RecordMatch) =>
    <>{percent(m.cast / m.votes)} <span className="whitespace-nowrap text-xs text-muted-foreground">({m.cast}/{m.votes})</span></> },
];

function VoteCell({ side, rep, person }: { side: ComparisonSide; rep: string; person?: string }) {
  if (side.source === "unknown") return <span className="text-xs text-muted-foreground">No record</span>;
  const covered = side.source === "fallback" || (side.source === "uncast" && person !== rep);
  return (
    <VoteDecision
      choice={side.vote ? [side.vote] : null}
      route={person && covered ? { chain: [person], representative: rep } : undefined}
    />
  );
}

const changeLabels = { gained: "Gained", lost: "Lost", different: "Changed", same: "Same", unknown: "—" };
type Filter = "changes" | "all" | "gained" | "lost" | "direct";
const pageSize = 6;

function BallotTable({ rows, people, rep, comparable }: {
  rows: ComparisonRow[];
  people: [string, string];
  rep: string;
  comparable: boolean;
}) {
  const { directory } = useAccount();
  const names = people.map((id) => personLabel(directory, id));
  const short = names.map((name) => name.split(" ")[0]);
  const [left, right] = short[0] === short[1] ? names : short;
  const [filter, setFilter] = useState<Filter>(comparable ? "changes" : "all");
  const [limit, setLimit] = useState(pageSize);
  const [expanded, setExpanded] = useState<string | null>(null);
  const count = (kind: ComparisonRow["change"]) => rows.filter((row) => row.change === kind).length;
  const matches = (row: ComparisonRow, key: Filter) => {
    if (key === "all") return true;
    if (key === "direct") return row.after.source === "direct" || row.after.source === "representative";
    if (key === "changes") return row.change !== "same" && row.change !== "unknown";
    return row.change === key;
  };
  const filters: [Filter, string][] = [
    ["changes", "Differences"], ["gained", "Matches gained"], ["lost", "Matches lost"],
    ["direct", `${right} voted`], ["all", "All votes"],
  ];
  const filtered = rows.filter((row) => matches(row, filter));
  return (
    <section data-training-evidence className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h3 className="font-story-serif text-xl @min-[18rem]:text-[1.375rem] font-medium leading-tight tracking-tight">
            {comparable ? "What would have changed?" : "Your past votes"}
          </h3>
          {comparable && <p role="status" className="mt-1 text-[0.8125rem] text-story-ink-2 tabular-nums">
            {count("gained")} {count("gained") === 1 ? "match" : "matches"} gained · {count("lost")} lost · {count("same")} unchanged
            {count("different") > 0 && ` · ${count("different")} changed without a match`}
          </p>}
        </div>
        <select
          className="max-w-full cursor-pointer rounded-md border border-story-axis bg-story-surface px-2 py-2 text-[0.8125rem] text-story-ink pointer-coarse:min-h-11"
          aria-label="Filter past votes"
          value={filter}
          onChange={(event) => {
            setFilter(event.target.value as Filter);
            setLimit(pageSize);
            setExpanded(null);
          }}
        >
          {filters.filter(([key]) => comparable || key === "all" || key === "direct").map(([key, label]) =>
            <option key={key} value={key}>{label} ({rows.filter((r) => matches(r, key)).length})</option>
          )}
        </select>
      </div>
      <table className="w-full table-fixed text-center text-[0.8125rem]" aria-label="Past votes with each choice">
        <thead className="text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="py-2 text-left font-medium">Measure</th>
            <th scope="col" className="w-11 font-medium @min-[18rem]:w-[15%] @min-[34rem]:w-[12%]">You</th>
            <th scope="col" className="w-[3.25rem] font-medium @min-[18rem]:w-[21%] @min-[34rem]:w-[16%]">{left}</th>
            <th scope="col" className="w-[3.25rem] font-medium @min-[18rem]:w-[21%] @min-[34rem]:w-[16%]">{right}</th>
            <th scope="col" className="hidden w-[15%] font-medium @min-[34rem]:table-cell">Match</th>
          </tr>
        </thead>
        <tbody>
          {filtered.slice(0, limit).map(({ question_id: id, title, summary, viewer, before, after, change }) => (
            <Fragment key={id}>
              <tr className={cn("border-t border-story-rule",
                change === "gained" && "bg-emerald-500/10",
                change === "lost" && "bg-rose-500/10",
                change === "different" && "bg-amber-500/10")}>
                <th scope="row" className="pr-1 text-left font-normal">
                  <button type="button" aria-expanded={expanded === id}
                    className="flex min-h-11 w-full items-center gap-0.5 py-1.5 text-left @min-[18rem]:gap-1.5 text-story-ink hover:underline"
                    onClick={() => setExpanded(expanded === id ? null : id)}>
                    <ChevronDown aria-hidden className={cn("size-3 shrink-0 text-story-accent @min-[18rem]:size-3.5", expanded === id && "rotate-180")} />
                    <span>{title}{comparable && <span className="block text-xs font-medium text-story-accent @min-[34rem]:hidden">{changeLabels[change]}</span>}</span>
                  </button>
                </th>
                <td><VoteCell side={{ vote: viewer, source: "direct" }} rep={rep} /></td>
                <td className="py-1.5"><VoteCell side={before} rep={rep} person={people[0]} /></td>
                <td className="py-1.5"><VoteCell side={after} rep={rep} person={people[1]} /></td>
                <td className="hidden text-xs font-medium text-story-accent @min-[34rem]:table-cell">{changeLabels[change]}</td>
              </tr>
              {expanded === id && (
                <tr><td className="bg-story-page p-3 text-left leading-relaxed text-story-ink-2" colSpan={5}>
                  {summary}
                  {(before.source === "fallback" || after.source === "fallback") && (
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {personLabel(directory, rep)}, your district representative, covered a missing ballot on this question.
                    </span>
                  )}
                </td></tr>
              )}
            </Fragment>
          ))}
        </tbody>
      </table>
      {!filtered.length && (
        <p role="status" className="border-t border-story-rule py-3 text-sm text-muted-foreground">
          {filter === "changes" ? "You would have received the same votes on every question." : "No votes match this filter."}
        </p>
      )}
      {filtered.length > limit && (
        <Button variant="outline" size="sm" type="button" onClick={() => setLimit(limit + pageSize)}>
          Show more votes ({limit} of {filtered.length})
        </Button>
      )}
    </section>
  );
}

/** This is the evidence used in the ranking, before delegation chains existed. */
export function ComparisonTable({ data, baseline, candidate, proxy }: {
  data: DelegateRecommendations;
  baseline: string;
  candidate: string;
  proxy: boolean;
}) {
  const { directory } = useAccount();
  const rep = personLabel(directory, data.elected);
  const names = [baseline, candidate].map((id) => personLabel(directory, id));
  const voters = [data.comparison, data.chosen];
  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <table className="w-full table-fixed text-center text-[0.8125rem] tabular-nums @min-[30rem]:text-sm" aria-label="Agreement comparison">
          <thead>
            <tr className="text-xs font-normal text-muted-foreground">
              <th scope="col" className="w-[37%] pb-2 pr-1 text-left align-bottom font-normal">
                {data.record?.your_votes ? `${data.record.your_votes} past ${data.record.your_votes === 1 ? "vote" : "votes"}` : "Voting record"}
              </th>
              {[baseline, candidate].map((id, index) => (
                <th key={id} scope="col" className="px-1 pb-2 align-bottom font-normal">
                  {id === data.elected ? "District representative" : index ? "Considering" : proxy ? "Current proxy" : "Current delegate"}
                  <span className="mt-1 block text-sm font-semibold text-story-ink @min-[32rem]:text-base">{names[index]}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {metrics.map(({ label, value }, i) => (
              <tr key={label} className={cn("border-b border-story-rule", i === 0 && "border-t bg-[var(--ice)]/35")}>
                <th scope="row" className={cn("py-2 pr-1 text-left font-normal", !i && "pl-2 font-medium")}>{label}</th>
                {voters.map((match, j) => match ? (
                  <td key={j} className={cn("px-1 py-1.5", !i && "font-story-serif text-base font-medium @min-[18rem]:text-xl @min-[30rem]:text-2xl")}>
                    {label === "Matches from fallback" && match.person === data.elected ? "—" : value(match)}
                  </td>
                ) : !i ? (
                  <td key={j} rowSpan={metrics.length} className="px-2 text-xs text-muted-foreground">No comparable record</td>
                ) : null)}
              </tr>
            ))}
          </tbody>
        </table>
        {voters.some((voter) => !voter) && (
          <p className="text-xs text-story-ink-2">
            People outside the city have no comparable voting history. You can still choose them.
          </p>
        )}
        {data.representative && (
          <p className="text-xs leading-relaxed text-muted-foreground">
            {rep}, your district representative, matched {data.representative.delivered} of {data.representative.votes} · {percent(data.representative.estimate, 1)} estimated.
            {" "}Select the courthouse <span className="inline-block align-middle"><RouteIcon fallback /></span> on a vote to see how your representative stepped in.
          </p>
        )}
      </div>
      {data.ballots.length > 0 && (
        <BallotTable rows={compareBallots(data)} people={[baseline, candidate]} rep={data.elected}
          comparable={!!data.comparison && !!data.chosen} />
      )}
    </div>
  );
}
