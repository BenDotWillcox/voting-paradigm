"use client";

import { useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Loader2, X } from "lucide-react";
import { getCityVoteAction } from "@/actions/delegation-actions";
import { cn } from "@/lib/utils";
import type { CityResults, CityVote } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { mapGroup, mapHoldings, type Holdings, type Mode, type Resident } from "./city-map-data";
import { decisionMakers } from "./city-power-data";
import { updateView } from "./list-view";
import { percent, personHome, personLabel, personName, profileHref } from "./people";

const COLORS = {
  yes: "#126553", no: "#b34047", new: "#a66c00", same: "#a0abc5", uncast: "#848c9d",
  voted: "#116778", delegated: "#24599b", representative: "#80502c",
};
const MODES = { changes: "Changes", votes: "Yes / No", who: "Who voted" };
const KEYS: Record<Mode, [keyof typeof COLORS, string][]> = {
  changes: [["yes", "No → Yes"], ["no", "Yes → No"], ["new", "Newly counted"], ["same", "Unchanged"]],
  votes: [["yes", "Yes"], ["no", "No"], ["uncast", "Uncast"]],
  who: [["voted", "Personally"], ["delegated", "Delegate"], ["representative", "Representative"], ["uncast", "Uncast"]],
};
const at = ([x, y]: number[]) => ({ x: x * 100, y: (1 - y) * 100 });
const answer = (choice: string[] | null) => !choice?.length ? "Uncast" : choice[0] === "yes" ? "Yes" : "No";
const link = "font-medium text-liquid-outgoing underline decoration-story-axis underline-offset-4 hover:decoration-current";

// Closed ballots are immutable. Keep visited questions sized correctly when
// AppShell restores the previous scroll position after a trip to a profile.
const loaded = new Map<string, CityVote>();

export function CityMap({ questionId }: { questionId: string }) {
  return <QuestionMap key={questionId} questionId={questionId} />;
}

function QuestionMap({ questionId }: { questionId: string }) {
  const [vote, setVote] = useState<CityVote | null | undefined>(() => loaded.get(questionId));
  const params = useSearchParams();
  useEffect(() => {
    if (vote !== undefined) return;
    let current = true;
    void getCityVoteAction(questionId).then((result) => {
      const data = result.isSuccess && result.data ? result.data : null;
      if (data) loaded.set(questionId, data);
      if (current) setVote(data);
    }).catch(() => { if (current) setVote(null); });
    return () => { current = false; };
  }, [questionId, vote]);

  if (vote === undefined) return (
    <p role="status" className="flex items-center gap-2 py-4 text-sm text-muted-foreground">
      <Loader2 className="size-4 animate-spin" aria-hidden /> Loading the vote map…
    </p>
  );
  if (vote === null) return (
    <p role="alert" className="py-4 text-sm">
      Couldn’t load this vote map. <button type="button" className={link} onClick={() => setVote(undefined)}>Try again</button>
    </p>
  );

  const requested = params.get("mode");
  const mode = requested === "who" || requested === "votes" ? requested : "changes";
  const lines = params.has("lines") ? params.get("lines") === "on" : mode === "who";
  const counts = new Map<string, number>();
  for (const voter of vote.residents) {
    const group = mapGroup(voter, mode);
    counts.set(group, (counts.get(group) ?? 0) + 1);
  }

  return (
    <section aria-label={"Vote map for " + vote.title} className="@container space-y-3 text-left text-sm font-normal">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div role="group" aria-label="Color map by" className="flex flex-wrap gap-1 rounded-lg bg-muted p-1">
          {Object.entries(MODES).map(([key, label]) => (
            <button type="button" key={key} aria-pressed={mode === key}
              className="min-h-8 grow rounded-md px-2 text-xs font-medium hover:bg-background aria-pressed:bg-primary aria-pressed:text-primary-foreground @min-[24rem]:px-3"
              onClick={() => updateView({ mode: key })}>{label}</button>
          ))}
        </div>
        <label className="flex min-h-8 cursor-pointer items-center gap-1.5 text-xs">
          <input type="checkbox" checked={lines}
            onChange={(event) => updateView({ lines: event.target.checked ? "on" : "off" })} />
          Show connections
        </label>
      </div>
      <div className="space-y-1.5 text-xs text-story-ink-2">
        <p>{mode === "changes" ? "Direct + rep → Liquid. Each dot compares one person’s vote before and after delegation."
          : mode === "who" ? "Who cast the final ballot for each eligible resident."
          : "The final Yes or No vote that counted for each eligible resident."}</p>
        <ul className="flex flex-wrap gap-x-4 gap-y-1.5">
          {KEYS[mode].map(([key, name]) => (
            <li key={key} className="inline-flex items-center gap-1.5">
              <i className="size-2.5 rounded-full" aria-hidden style={{ backgroundColor: COLORS[key] }} />
              {name} <strong className="font-semibold tabular-nums text-foreground">{counts.get(key) ?? 0}</strong>
            </li>
          ))}
        </ul>
      </div>
      <MapPanel holdings={mapHoldings(vote.residents)} vote={vote} mode={mode} lines={lines} />
    </section>
  );
}

export function CityHomes({ city }: { city: CityResults }) {
  return (
    <div className="@container text-left text-sm font-normal">
      <MapPanel holdings={decisionMakers(city.questions)} />
    </div>
  );
}

function MapPanel({ holdings, vote, mode = "votes", lines = false }: {
  holdings: Holdings;
  vote?: CityVote;
  mode?: Mode;
  lines?: boolean;
}) {
  const { scenario, directory } = useAccount();
  const params = useSearchParams();
  const param = vote ? "person" : "homePerson";
  const select = (person: string | null) => updateView({ [param]: person });
  const byPerson = new Map(vote?.residents.map((r) => [r.person, r]));
  const residents = scenario.persons.filter((p) => p.location);
  const title = (id: string) => personLabel(directory, id);
  const total = (id: string) => {
    const entry = holdings.get(id);
    return entry ? entry.delegated + entry.representative : 0;
  };
  const alphabetical = (a: string, b: string) => title(a).localeCompare(title(b));
  const leaders = [...holdings.keys()].sort((a, b) => total(b) - total(a) || alphabetical(a, b));
  const others = residents.map(({ id }) => id).filter((id) => !holdings.has(id)).sort(alphabetical);
  const requested = params.get(param);
  const chosen = requested && (holdings.has(requested) || others.includes(requested)) ? requested : null;
  const selected = chosen ? byPerson.get(chosen) : undefined;
  const held = chosen ? holdings.get(chosen) : undefined;
  const roleBallot = (how: "delegated" | "representative") =>
    vote?.residents.find((r) => r.person !== chosen && r.resolver === chosen && r.how === how)?.choice;
  const most = leaders.length ? total(leaders[0]) : 1;
  const site = vote?.sites[0];
  const districts = scenario.jurisdictions.flatMap((place) => {
    if (!place.area) return [];
    const [x0, y0, x1, y1] = place.area;
    return [{ ...place, ...at([x0, y1]), width: (x1 - x0) * 100, height: (y1 - y0) * 100 }];
  });

  function describe(id: string, resident?: Resident) {
    if (!vote) return total(id) ? title(id) + " · " + total(id) + " votes for others" : title(id);
    if (!resident) return title(id) + " · Outside the electorate";
    const result = answer(resident.choice);
    const ballot = mode === "changes" ? answer(resident.representative_choice) + " → " + result : result;
    const route = resident.how === "delegated" ? "delegate " + title(resident.resolver)
      : resident.how === "representative" ? "district representative " + title(resident.resolver)
      : resident.how === "voted" ? "voted personally" : "no ballot counted";
    return title(id) + " · " + ballot + " · " + route;
  }

  return (
    <div className="grid min-w-0 items-start gap-3 @min-[39rem]:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)] @min-[39rem]:gap-5">
      <div className="mx-auto w-full min-w-0 max-w-[27rem] space-y-2">
        <svg viewBox="-3 -3 106 106" role="img" aria-label={vote
          ? `Map of ${scenario.city} showing ${MODES[mode]} for ${vote.title}. Select a person from the list for details.`
          : `Map of the ${residents.length} simulated homes in ${scenario.city}. Larger dots mark people who decided more votes for others.`}
          className="aspect-square w-full">
          {districts.map(({ id, x, y, width, height }) => (
            <rect key={id} x={x} y={y} width={width} height={height}
              className="fill-story-page stroke-story-axis" strokeWidth={0.3} />
          ))}
          {vote && lines && (
            <g strokeWidth={chosen ? 0.32 : 0.22} opacity={chosen ? 0.82 : 0.5} pointerEvents="none">
              {vote.residents.map(({ person, resolver, how }) => {
                if ((how !== "delegated" && how !== "representative") || person === resolver) return null;
                if (chosen && person !== chosen && resolver !== chosen) return null;
                const from = directory.persons.get(person)?.location;
                const to = directory.persons.get(resolver)?.location;
                if (!from || !to) return null;
                const a = at(from);
                const b = at(to);
                return <line key={person} x1={a.x} y1={a.y} x2={b.x} y2={b.y}
                  stroke={COLORS[how]} strokeDasharray={how === "delegated" ? "1.3 0.75" : undefined} />;
              })}
            </g>
          )}
          {site && (
            <circle cx={at(site.location).x} cy={at(site.location).y} r={vote.reach * 100}
              fill="none" className="stroke-story-ink-2" strokeWidth={0.3} strokeDasharray="1.2 1.2" />
          )}
          {residents.map(({ id, location }) => {
            const { x, y } = at(location!);
            const viewer = id === directory.viewer;
            const picked = id === chosen;
            const resident = byPerson.get(id);
            const countedByChosen = resident?.choice && resident.resolver === chosen;
            const outside = vote && !resident;
            const dim = vote && chosen && !picked && !countedByChosen;
            const group = resident ? mapGroup(resident, mode) : undefined;
            const decision = holdings.get(id);
            const color = vote ? (group ? COLORS[group] : COLORS.same)
              : decision?.representative ? COLORS.representative
              : decision?.delegated ? COLORS.delegated : COLORS.same;
            const r = !vote ? 0.82 + 1.65 * Math.sqrt(total(id) / most)
              : outside ? 0.63 : countedByChosen || group !== "same" ? 1.1 : 0.8;
            return (
              <g key={id} transform={`translate(${x} ${y})`} className="group/dot cursor-pointer"
                onClick={() => select(picked ? null : id)}>
                <title>{describe(id, resident)}</title>
                <circle r={1.65} fill="transparent" />
                <circle r={r} fill={color} opacity={dim ? 0.16 : outside ? 0.35 : 1}
                  className="stroke-story-surface group-hover/dot:opacity-100" strokeWidth={0.15} />
                <circle r={Math.max(r + 0.6, 1.9)} fill="none" pointerEvents="none"
                  className={cn("stroke-story-ink group-hover/dot:opacity-100", !picked && "opacity-0")} strokeWidth={0.42} />
                {viewer && <text x={x > 89 ? -2.4 : 2.4} textAnchor={x > 89 ? "end" : "start"} y={0.95}
                  fontSize={2.85} className="pointer-events-none fill-story-ink stroke-story-surface font-semibold [paint-order:stroke]">
                  You
                </text>}
              </g>
            );
          })}
          {site && (
            <g transform={`translate(${at(site.location).x} ${at(site.location).y})`} pointerEvents="none">
              <rect x={-1.45} y={-1.45} width={2.9} height={2.9} transform="rotate(45)"
                className="fill-story-surface stroke-story-ink" strokeWidth={0.4} />
              <circle r={0.63} className="fill-story-ink" />
            </g>
          )}
          {districts.map(({ id, name, x, y }) => (
            <text key={id} x={x + 1.5} y={y + 4} fontSize={2.9}
              className="pointer-events-none fill-story-ink-2 stroke-story-page font-mono uppercase [paint-order:stroke]">
              {name}
            </text>
          ))}
        </svg>
        {vote ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {lines && (["delegated", "representative"] as const).map((type) => (
              <span key={type} className="inline-flex items-center gap-1">
                <i className={cn("w-5 border-t-2", type === "delegated" && "border-dashed")} style={{ borderColor: COLORS[type] }} />
                {type === "delegated" ? "Delegate" : "District representative"}
              </span>
            ))}
            {vote.residents.length < residents.length && <span className="inline-flex items-center gap-1">
              <i aria-hidden className="size-2 rounded-full bg-story-axis/35" /> Outside the district
            </span>}
          </div>
        ) : (
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>Each dot is a simulated home. Larger dots show who decided more votes for others.</p>
            <div className="flex flex-wrap gap-x-3 gap-y-1">
              {(["representative", "delegated", "same"] as const).map((key) => (
                <span key={key} className="inline-flex items-center gap-1">
                  <i aria-hidden className="size-2 rounded-full" style={{ backgroundColor: COLORS[key] }} />
                  {key === "representative" ? "District representative" : key === "delegated" ? "Delegate" : "Other resident"}
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="min-w-0 space-y-3">
        <div className="flex items-center gap-1.5">
          <select aria-label={vote ? "Highlight a person on this vote" : "Find a person on the city map"}
            value={chosen ?? ""} onChange={(e) => select(e.target.value || null)}
            className="h-9 min-w-0 flex-1 cursor-pointer rounded-md border bg-background px-2 text-sm hover:border-story-axis">
            <option value="">Select a person</option>
            {leaders.length > 0 && (
              <optgroup label="Votes decided for others">
                {leaders.map((id) => <option key={id} value={id}>{title(id)} · {total(id)}</option>)}
              </optgroup>
            )}
            <optgroup label="Other residents">
              {others.map((id) => <option key={id} value={id}>{title(id)}</option>)}
            </optgroup>
          </select>
          {chosen && <button type="button" onClick={() => select(null)} aria-label="Clear map selection"
            className="inline-flex size-9 shrink-0 items-center justify-center rounded-md border bg-background hover:bg-accent">
            <X className="size-4" aria-hidden />
          </button>}
        </div>
        {chosen ? (
          <div aria-live="polite" className="space-y-1.5 rounded-md bg-muted px-3 py-2 text-xs text-story-ink-2">
            <p>
              <Link href={profileHref(directory, chosen)} className={cn(link, "text-sm")}>{personName(directory, chosen)}</Link>
              {" · "}{personHome(directory, chosen)}
            </p>
            {vote && (!selected ? <p>Outside this measure’s electorate.</p> : (
              <>
                <div className="flex flex-wrap gap-x-4 gap-y-1">
                  <span>Direct + rep <strong>{answer(selected.representative_choice)}</strong></span>
                  <span>Liquid <strong>{answer(selected.choice)}</strong></span>
                </div>
                <p>
                  {selected.how === "voted" ? "Voted personally." : (
                    <>
                      {selected.how === "delegated" ? "Delegate" : "District representative"}{" "}
                      <Link className={link} href={profileHref(directory, selected.resolver)}>{title(selected.resolver)}</Link>
                      {selected.choice ? " cast the vote." : " also skipped this question."}
                    </>
                  )}
                </p>
              </>
            ))}
            <p className="font-medium text-foreground">
              {held ? <>Decided {total(chosen)} {total(chosen) === 1 ? "vote" : "votes"} for others</> : "No votes decided for others"}
              {vote ? " on this question." : " across the closed questions."}
            </p>
            {held && (["delegated", "representative"] as const).map((role) => {
              const ballot = roleBallot(role);
              return held[role] > 0 && (
                <div key={role} className="flex items-center gap-1.5">
                  <i aria-hidden className="size-2 shrink-0 rounded-full" style={{ backgroundColor: COLORS[role] }} />
                  {role === "delegated" ? "As a delegate" : "In office"}
                  <strong className="ml-auto">{held[role]}{ballot && " " + answer(ballot)}</strong>
                </div>
              );
            })}
          </div>
        ) : (
          <div className="space-y-1 text-xs text-muted-foreground">
            <p>{vote ? "Select a dot to see whose votes that person decided." : "Select a dot to see that resident’s role."}</p>
            {leaders.length > 0 && (
              <div className="divide-y">
                {leaders.slice(0, 3).map((id) => (
                  <button key={id} type="button" onClick={() => select(id)}
                    className="flex w-full items-center justify-between gap-2 py-2 text-left text-liquid-outgoing hover:underline">
                    <span>{title(id)}</span>
                    <span className="shrink-0 tabular-nums text-story-ink-2">
                      {total(id)} {total(id) === 1 ? "vote" : "votes"} for others
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {vote && <DistrictResults vote={vote} />}
      </div>
    </div>
  );
}

function DistrictResults({ vote }: { vote: CityVote }) {
  const { directory } = useAccount();
  const site = vote.sites[0];
  const near = { yes: 0, total: 0 };
  const far = { yes: 0, total: 0 };
  if (site) {
    const [sx, sy] = site.location;
    for (const resident of vote.residents) {
      const home = directory.persons.get(resident.person)?.location;
      if (!home || !resident.choice) continue;
      const bucket = Math.hypot(home[0] - sx, home[1] - sy) <= vote.reach ? near : far;
      bucket.total++;
      if (resident.choice[0] === "yes") bucket.yes++;
    }
  }

  return (
    <>
      <div className="overflow-x-auto">
        <table className="w-full text-right text-xs tabular-nums">
          <caption className="pb-1 text-left font-medium">Final votes by district</caption>
          <thead className="text-muted-foreground">
            <tr>
              <th scope="col" className="py-1 text-left font-normal">District</th>
              <th scope="col" className="pl-2 font-normal">Yes</th>
              <th scope="col" className="pl-2 font-normal">No</th>
              <th scope="col" className="pl-2 font-normal">Uncast</th>
            </tr>
          </thead>
          <tbody>
            {vote.districts.map((district) => (
              <tr key={district.jurisdiction} className="border-t">
                <th scope="row" className="py-1.5 text-left font-normal">
                  {directory.jurisdictions.get(district.jurisdiction) ?? district.jurisdiction}
                </th>
                <td>{district.by_option.yes ?? 0}</td>
                <td>{district.by_option.no ?? 0}</td>
                <td>{district.voters - district.counted}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {site && (
        <p className="text-xs leading-relaxed text-story-ink-2">
          The diamond marks the proposed site.{" "}
          {near.total > 0 && far.total > 0 && <>
            Inside the dashed circle, <strong>{percent(near.yes / near.total)}</strong> voted Yes
            {" "}({near.yes} of {near.total} ballots). Further away, <strong>{percent(far.yes / far.total)}</strong> voted Yes
            {" "}({far.yes} of {far.total}).
          </>}
        </p>
      )}
    </>
  );
}
