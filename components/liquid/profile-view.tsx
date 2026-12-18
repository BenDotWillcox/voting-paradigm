"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { AppLink as Link, HUB_HREF } from "./app-link";
import { ArrowLeft, ArrowRight, Maximize2 } from "lucide-react";
import { getPersonProfileAction } from "@/actions/delegation-actions";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { HistoryEntry, PastVote, PersonProfile, PresetId } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { updateView, useListLimit } from "./list-view";
import { WindowOverlay } from "./app-window";
import { choiceLabel, findQuestion, outcomeLabel } from "./ballots";

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);
import { trustedWith } from "./categories";
import { ChangesList } from "./changes-list";
import { HubGraph } from "./hub-graph";
import {
  ago,
  closing,
  percent,
  personHome,
  personLabel,
  personName,
  profileHref,
} from "./people";
import { PersonAvatar } from "./person-bits";
import { Scorecard } from "./scorecard";
import { PersonalProxySheet } from "./personal-proxy-sheet";
import { StatCard, StatStrip } from "./stat-card";
import { TrendChart, type TrendPoint } from "./trend-chart";
import { personTones } from "./person-roles";
import { VoteDecision } from "./vote-route-badge";

type Tab = "stats" | "graph" | "history" | "past" | "scorecard" | "changes";
const TABS: { id: Tab; label: string }[] = [
  { id: "stats", label: "Stats" },
  { id: "graph", label: "Graph" },
  { id: "history", label: "Voting history" },
  { id: "past", label: "Before delegation" },
  { id: "scorecard", label: "Scorecard" },
  { id: "changes", label: "Changes" },
];

/** A tab named in the address (`?tab=scorecard`), if it is one. */
function tabFrom(value: string | null): Tab | null {
  return TABS.some((entry) => entry.id === value) ? (value as Tab) : null;
}

type Filter = "all" | HistoryEntry["how"];

const HOW: Record<HistoryEntry["how"], { tag: string; tone: string }> = {
  voted: {
    tag: "Voted",
    tone: "border-story-axis/60 bg-story-page text-story-ink",
  },
  representative: {
    tag: "District representative",
    tone: cn("border-transparent", personTones.representative),
  },
  delegated: {
    tag: "Delegated",
    tone: "border-liquid-outgoing/25 bg-liquid-outgoing/10 text-liquid-outgoing",
  },
  abstained: {
    tag: "Uncast",
    tone: "border-border bg-muted text-muted-foreground",
  },
};

/**
 * Anyone's profile: who they are, then stats, their delegation graph and
 * their voting history in a panel whose tabs can each be opened full screen.
 */
export function ProfileView({ profile: served }: { profile: PersonProfile }) {
  const { directory, delegations, proxy, proxyLinks, preset, experiment } = useAccount();
  const [choosingProxy, setChoosingProxy] = useState(false);
  const asked = tabFrom(useSearchParams().get("tab"));
  const [full, setFull] = useState(false);
  const isViewer = served.person.id === directory.viewer;
  const past = usePresetPast(served, isViewer ? preset?.id ?? null : null);
  const profile = past ? { ...served, past } : served;
  const person = directory.persons.get(profile.person.id) ?? profile.person;

  useEffect(() => {
    if (!full) return;
    const close = (event: KeyboardEvent) =>
      event.key === "Escape" && setFull(false);
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [full]);

  // The viewer's graph is the one in their browser, which they may have edited.
  const edges = proxyLinks
    ? proxyLinks[person.id] ? [{ category: "Personal proxy", delegate: proxyLinks[person.id] }] : []
    : isViewer
      ? delegations.map(({ category, delegate }) => ({ category, delegate }))
      : profile.delegations;
  const incoming = proxyLinks
    ? Object.entries(proxyLinks)
        .filter(([, delegate]) => delegate === person.id)
        .map(([id]) => ({ person: id, category: "Personal proxy" }))
    : profile.received.map((entry) => ({ person: entry.delegator, category: entry.category }));
  // Only residents and the viewer have a record from before delegation, and
  // only the viewer has a scorecard
  const shown = TABS.filter(
    (entry) =>
      (entry.id !== "past" || profile.past.length > 0) &&
      (entry.id !== "scorecard" || isViewer),
  );

  const tab = shown.find((entry) => entry.id === asked)?.id ?? "stats";
  const tabs = (
    <div
      role="tablist"
      aria-label="Profile sections"
      className="flex flex-wrap gap-1"
    >
      {shown.map((entry) => (
        <button
          key={entry.id}
          type="button"
          role="tab"
          aria-selected={tab === entry.id}
          onClick={() => updateView({ tab: entry.id })}
          className="rounded-md px-3 py-1.5 text-sm text-story-ink-2 transition-colors hover:bg-accent aria-selected:bg-story-ink aria-selected:text-story-surface"
        >
          {entry.label}
        </button>
      ))}
    </div>
  );

  const content = (
    <div role="tabpanel">
      {tab === "stats" && (
        <StatsTab
          profile={profile}
          handedOver={edges.length}
          isViewer={isViewer}
        />
      )}
      {tab === "graph" && (
        <div className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {isViewer ? (
              <>
                Select a person to view their profile, or{" "}
                <Link href={HUB_HREF} className="text-primary underline underline-offset-4">
                  edit your delegations in the Hub
                </Link>.
              </>
            ) : proxyLinks ? (
              `Personal proxy connections for ${person.name}. Select a person to view their profile.`
            ) : (
              `Who hands ${person.name} a category, and what they hand over. Select a node to open that person's profile.`
            )}
          </p>
          <HubGraph
            directory={directory}
            owner={person.id}
            incoming={incoming}
            outgoing={edges}
          />
        </div>
      )}
      {tab === "history" && (
        <HistoryTab profile={profile} isViewer={isViewer} />
      )}
      {tab === "past" && <PastTab profile={profile} isViewer={isViewer} />}
      {tab === "scorecard" && isViewer && <Scorecard />}
      {tab === "changes" && (
        <ChangesList profile={profile} isViewer={isViewer} />
      )}
    </div>
  );

  if (full) {
    return (
      <WindowOverlay>
        <div className="space-y-6 p-4 sm:p-6 lg:p-7">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="ghost"
              size="sm"
              className="-ml-2"
              onClick={() => setFull(false)}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to profile
            </Button>
            <p className="flex flex-wrap items-center gap-2 text-sm [overflow-wrap:anywhere]">
              <PersonAvatar directory={directory} id={person.id} size="sm" />
              <span className="font-medium">{personLabel(directory, person.id)}</span>
            </p>
          </div>
          {tabs}
          {content}
        </div>
      </WindowOverlay>
    );
  }

  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-center gap-5">
        <PersonAvatar directory={directory} id={person.id} size="lg" />
        <div className="min-w-0 space-y-1">
          <h2>{person.name}</h2>
          <p className="text-sm text-muted-foreground">
            {personHome(directory, person.id)}
          </p>
          {profile.representative_for && (
            <p className="text-sm font-medium text-liquid-incoming">
              Elected representative for {directory.jurisdictions.get(profile.representative_for)}
            </p>
          )}
        </div>
        {!isViewer && (
          proxy === person.id ? (
            <Link href={HUB_HREF} className="text-sm text-primary underline underline-offset-4">
              Your personal proxy
            </Link>
          ) : (
            <Button variant="outline" size="sm" onClick={() => setChoosingProxy(true)}>
              Choose as personal proxy
            </Button>
          )
        )}
      </header>
      {choosingProxy && (
        <PersonalProxySheet initialChoice={person.id} onClose={() => setChoosingProxy(false)} />
      )}
      {experiment === "silent" && preset?.silent === person.id && (
        <OpenDelegateActivity profile={profile} />
      )}

      <section className="liquid-panel">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b p-3">
          {tabs}
          <Button variant="outline" size="sm" onClick={() => setFull(true)}>
            <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" />
            Full screen
          </Button>
        </div>
        <div className="p-4">{content}</div>
      </section>

      {proxyLinks ? (
        <section className="liquid-panel space-y-2 p-4 text-sm">
          <h3 className="font-semibold">Personal proxy connections</h3>
          <p className="text-muted-foreground">
            {incoming.length} {incoming.length === 1 ? "person chose" : "people chose"} {isViewer ? "you" : person.name} as their proxy.
            {" "}{edges[0] ? (
              <>
                {isViewer ? "Your" : `${person.name}’s`} proxy is{" "}
                <Link href={profileHref(directory, edges[0].delegate)} className="underline underline-offset-4">
                  {personName(directory, edges[0].delegate)}
                </Link>.
              </>
            ) : "They have no proxy to pass a question to."}
          </p>
        </section>
      ) : <TrustedWith profile={profile} isViewer={isViewer} />}
    </div>
  );
}

/** The experiment affects only open ballots. A vote from someone farther
 * along the chain or from the district office isn't the delegate's vote. */
function OpenDelegateActivity({ profile }: { profile: PersonProfile }) {
  const { directory, delegations, openVotes, resolving, error, proxy } = useAccount();
  const { person, stats } = profile;
  const first = personName(directory, person.id).split(" ")[0];
  if (error) return <p role="alert" className="text-sm text-liquid-warning">{error}</p>;
  if (!openVotes || resolving) return <p role="status" className="text-sm">Checking open questions…</p>;
  const sent = openVotes.flatMap(({ paper, question, result: { receipt } }) =>
    receipt?.chain[1] === person.id && !receipt.abstained ? [{ paper, question, receipt }] : []
  );
  if (!sent.length) return <p className="text-sm">None of your open questions currently go to {first}.</p>;
  const voted = sent.filter(({ receipt }) => receipt.choice && !receipt.representative && receipt.resolver === person.id);
  const handlesTaxes = !proxy && delegations.some((d) => d.category === "all things taxes" && d.delegate === person.id);
  return (
    <section className="liquid-panel space-y-3 p-4 text-sm" aria-labelledby="open-delegate-activity">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-[min(100%,22rem)] flex-1 space-y-1">
          <h3 id="open-delegate-activity" className="font-semibold">Open questions you sent to {first}</h3>
          <p>{first} has voted on <strong>{voted.length} of {sent.length}</strong> so far.{" "}
            On closed ballots, {first} voted personally on <strong>{stats.voted_personally} of {stats.votes_issued}</strong> questions received.
          </p>
        </div>
        {handlesTaxes && (
          <Button asChild size="sm">
            <Link href={HUB_HREF + "?compare=taxes"}>Compare tax delegates <ArrowRight aria-hidden /></Link>
          </Button>
        )}
      </div>
      <div>
        <h4 className="liquid-label pb-1">Your votes if voting closed now</h4>
        <ul className="divide-y divide-story-rule border-y border-story-rule">
          {sent.map(({ paper, question, receipt }) => (
            <li key={question.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 py-2">
              <div>
                <p className="font-medium">{question.title}</p>
                <p className="text-xs text-muted-foreground first-letter:uppercase">
                  {receipt.category && receipt.category + " · "}{closing(paper.closes_in_days)}
                </p>
              </div>
              <div className="flex items-center gap-3 text-[0.8125rem] text-story-ink-2">
                <VoteDecision question={question} choice={receipt.choice} route={receipt} />
                {receipt.choice && (receipt.representative ? "Your district representative" :
                  <span>{receipt.chain.length === 3 && first + "’s delegate · "}{personLabel(directory, receipt.resolver)}</span>)}
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** One stat's value at each closed ballot, oldest first. */
type Series = {
  title: string;
  format: (value: number) => string;
  points: TrendPoint[];
};

/**
 * A person's record ballot by ballot. Each closed ballot paper is one point
 * in time; a stat with no history behind it (who delegates to them, what
 * they hand over) has no series, because delegations are not dated yet.
 */
function seriesFrom(
  history: HistoryEntry[],
): Record<"rate" | "voted" | "others" | "share", Series> {
  const ballots = new Map<
    string,
    { label: string; daysAgo: number; entries: HistoryEntry[] }
  >();
  for (const entry of history) {
    const ballot = ballots.get(entry.ballot_paper) ?? {
      label: entry.paper_title,
      daysAgo: entry.closed_days_ago,
      entries: [],
    };
    ballot.entries.push(entry);
    ballots.set(entry.ballot_paper, ballot);
  }
  const ordered = [...ballots.values()].sort((a, b) => b.daysAgo - a.daysAgo);
  const points = (
    value: (entries: HistoryEntry[]) => number | null,
  ): TrendPoint[] =>
    ordered.flatMap(({ label, daysAgo, entries }) => {
      const result = value(entries);
      return result === null ? [] : [{ label, daysAgo, value: result }];
    });
  const whole = (value: number) => String(Math.round(value));
  return {
    rate: {
      title: "Delegation rate",
      format: (value) => percent(value),
      points: points((entries) => {
        const issued = entries.filter((entry) => entry.issued);
        if (issued.length === 0) return null;
        return (
          issued.filter((entry) => entry.how === "delegated").length /
          issued.length
        );
      }),
    },
    voted: {
      title: "Votes cast",
      format: whole,
      points: points(
        (entries) => entries.filter((entry) => entry.how === "voted").length,
      ),
    },
    others: {
      title: "Votes decided",
      format: whole,
      points: points((entries) =>
        entries.reduce((sum, entry) => sum + entry.votes_for_others, 0),
      ),
    },
    share: {
      title: "Peak share",
      format: (value) => percent(value, 1),
      points: points((entries) =>
        Math.max(...entries.map((entry) => entry.share)),
      ),
    },
  };
}

function StatsTab({
  profile,
  handedOver,
  isViewer,
}: {
  profile: PersonProfile;
  handedOver: number;
  isViewer: boolean;
}) {
  const { stats } = profile;
  const { proxyLinks } = useAccount();
  const who = isViewer ? "you" : "they";
  const whom = isViewer ? "you" : "them";
  const series = useMemo(() => seriesFrom(profile.history), [profile.history]);
  type Key = keyof typeof series;

  const tiles: {
    key?: Key;
    label: string;
    hint: string;
    value: string;
    badge?: string;
  }[] = [
    {
      key: "rate",
      label: "Delegation Rate",
      hint: `Share of the votes issued to ${whom} that a delegate decided`,
      value:
        stats.delegation_rate === null ? "–" : percent(stats.delegation_rate),
    },
    {
      key: "voted",
      label: "Votes Cast",
      hint: `Number of votes ${who} cast personally`,
      value: String(
        profile.history.filter((entry) => entry.how === "voted").length,
      ),
      badge: stats.representative > 0 ? `${stats.representative} via representative` : undefined,
    },
    {
      key: "others",
      label: "Votes Decided",
      hint: `Number of other people's votes ${who} decided`,
      value: String(stats.votes_decided_for_others),
    },
    {
      key: "share",
      label: "Peak Share",
      hint: `Largest share of one vote's ballots ${who} decided`,
      value: percent(stats.largest_share, 1),
    },
    {
      label: "Delegators",
      hint: proxyLinks ? `People who chose ${whom} as proxy` : `Number of people who hand ${whom} a category`,
      value: String(proxyLinks
        ? Object.values(proxyLinks).filter((id) => id === profile.person.id).length
        : stats.delegators),
    },
    {
      label: "Delegates",
      hint: proxyLinks ? "Personal proxy for all topics" : `Number of categories ${who} hand${isViewer ? "" : "s"} to someone else`,
      value: String(handedOver),
    },
  ];

  // Delegation rate first; for someone with no votes of their own, the first stat that has a history.
  const drawable = (key: Key) => series[key].points.length > 1;
  const fallback =
    (["rate", "voted", "others", "share"] as Key[]).find(drawable) ?? "rate";
  const [picked, setPicked] = useState<Key>("rate");
  const selected = drawable(picked) ? picked : fallback;

  return (
    <div className="space-y-6">
      <StatStrip columns="grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
        {tiles.map((tile) => {
          const key = tile.key;
          const hasTrend = key !== undefined && drawable(key);
          return (
            <StatCard
              key={tile.label}
              label={tile.label}
              hint={tile.hint}
              value={tile.value}
              badge={tile.badge}
              trend={
                hasTrend
                  ? series[key].points.map((point) => point.value)
                  : undefined
              }
              selected={hasTrend && key === selected}
              onSelect={hasTrend ? () => setPicked(key) : undefined}
            />
          );
        })}
      </StatStrip>

      <div className="liquid-panel p-4">
        <TrendChart
          title={series[selected].title}
          points={series[selected].points}
          format={series[selected].format}
        />
      </div>

      <p className="text-xs text-muted-foreground">
        Counted over the ballots that have closed. In this demo&apos;s world
        every vote is public, which is what lets you judge a delegate by their
        record.
      </p>
    </div>
  );
}

/** What people hand to this person, grouped by category. Always shown, whatever the tab. */
function TrustedWith({
  profile,
  isViewer,
}: {
  profile: PersonProfile;
  isViewer: boolean;
}) {
  const { directory } = useAccount();
  const { person } = profile;
  const subject = isViewer ? "you" : "them";
  // Wordings the decision model judged to be the same thing count together
  const received = useMemo(
    () => trustedWith(directory.groups, profile.received),
    [directory.groups, profile.received],
  );

  return (
    <section className="liquid-panel space-y-2 p-4">
      <h3 className="text-sm font-semibold">
        Trusted with{isViewer ? "" : ` · what people hand to ${personName(directory, person.id)}`}
      </h3>
      {received.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nobody has handed {subject} a category.
        </p>
      ) : (
        <ul className="space-y-1.5 text-sm">
          {received.map(({ label, people, wordings }) => (
            <li key={label}>
              <span className="font-medium">{label}</span>
              <span className="text-muted-foreground">
                {" "}
                ·{" "}
                {people.length <= 3
                  ? people.map((id, index) => (
                      <span key={id}>
                        {index > 0 && ", "}
                        <Link
                          href={profileHref(directory, id)}
                          className="underline-offset-4 hover:underline"
                        >
                          {personLabel(directory, id)}
                        </Link>
                      </span>
                    ))
                  : `${people.length} people`}
              </span>
              {wordings.length > 1 && (
                <span className="block text-xs text-muted-foreground">
                  written as{" "}
                  {wordings.map((wording, index) => (
                    <span key={wording.text}>
                      {index > 0 && ", "}“{wording.text}” ({wording.count})
                    </span>
                  ))}
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

const HISTORY_PAGE_SIZE = 4;

function HistoryTab({
  profile,
  isViewer,
}: {
  profile: PersonProfile;
  isViewer: boolean;
}) {
  const { scenario, directory } = useAccount();
  const params = useSearchParams();
  const filters: { id: Filter; label: string }[] = [
    { id: "all", label: "All" },
    { id: "voted", label: "Voted" },
    { id: "delegated", label: "Delegated" },
    { id: "representative", label: "Representative" },
    { id: "abstained", label: "Uncast" },
  ];
  const filter = filters.find((entry) => entry.id === params.get("how"))?.id ?? "all";
  const newestFirst = params.get("order") !== "oldest";
  const { limit, showMore } = useListLimit(HISTORY_PAGE_SIZE);
  const name = isViewer ? "You" : profile.person.name.split(" ")[0];

  const counts = useMemo(() => {
    const tally = {
      all: profile.history.length,
      voted: 0,
      delegated: 0,
      representative: 0,
      abstained: 0,
    };
    for (const entry of profile.history) tally[entry.how] += 1;
    return tally;
  }, [profile.history]);

  const rows = useMemo(() => {
    const kept = profile.history.filter(
      (entry) => filter === "all" || entry.how === filter,
    );
    return newestFirst ? kept : [...kept].reverse();
  }, [profile.history, filter, newestFirst]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {filters
            .filter((entry) => entry.id === "all" || counts[entry.id] > 0)
            .map((entry) => (
              <button
                key={entry.id}
                type="button"
                aria-pressed={filter === entry.id}
                onClick={() => updateView({ how: entry.id === "all" ? null : entry.id, count: null })}
                className="rounded-full border border-story-grid px-3 py-1.5 text-[0.8125rem] text-story-ink-2 transition-colors hover:border-story-axis aria-pressed:border-story-ink aria-pressed:bg-story-ink aria-pressed:text-story-surface"
              >
                {entry.label}{" "}
                <span className="tabular-nums">
                  {counts[entry.id]}
                </span>
              </button>
            ))}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => updateView({ order: newestFirst ? "oldest" : null, count: null })}
        >
          {newestFirst ? "Newest first" : "Oldest first"}
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-muted-foreground">No closed vote to show.</p>
      ) : (
        <ol className="space-y-2">
          {rows.slice(0, limit).map((entry) => {
            const how = HOW[entry.how];
            const viaDelegation = entry.votes_for_others - entry.votes_for_district;
            const decision = (
              <VoteDecision
                question={findQuestion(scenario, entry.question_id)}
                choice={entry.choice}
                route={{
                  chain: entry.chain,
                  representative: entry.how === "representative" || entry.how === "abstained" ? entry.resolver : null,
                }}
              />
            );
            return (
              <li key={entry.question_id}>
                <div className="liquid-panel relative p-3 transition-colors hover:border-primary hover:bg-accent">
                  <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1">
                    <p className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/liquid/votes/${entry.question_id}`}
                        className="font-medium after:absolute after:inset-0"
                      >
                        {entry.title}
                      </Link>
                      <span className={cn("order-first rounded-full border px-2 py-0.5 text-xs font-medium", how.tone)}>
                        {how.tag}
                      </span>
                      <span className="font-story-mono text-xs text-muted-foreground">
                        {entry.label}
                      </span>
                    </p>
                    <span className="text-xs tabular-nums text-muted-foreground">
                      {ago(entry.closed_days_ago)}
                    </span>
                  </div>
                  <p className="mt-1 line-clamp-2 text-sm text-muted-foreground">
                    {entry.summary}
                  </p>
                  <p className="mt-2 text-sm">
                    <span className="mr-3">{decision}</span>
                    {entry.how === "voted" && <>{name} voted personally.</>}
                    {entry.how === "representative" && (
                      <>{personLabel(directory, entry.resolver)} cast the deciding ballot for {isViewer ? "you" : "them"}.</>
                    )}
                    {entry.how === "delegated" && (
                      <>
                        {personLabel(directory, entry.resolver)} voted for {isViewer ? "you" : "them"}
                        {entry.category && ` under “${entry.category}”`}.
                      </>
                    )}
                    {entry.how === "abstained" && (
                      <>{personLabel(directory, entry.resolver)} also missed the vote.</>
                    )}
                    {viaDelegation > 0 &&
                      ` ${name} decided ${viaDelegation} other ${viaDelegation === 1 ? "vote" : "votes"} through delegation.`}
                  </p>
                  {profile.representative_for && entry.issued && (
                    <p className="mt-1 text-sm text-liquid-incoming">
                      {entry.office_choice
                        ? `In office, ${name} voted ${choiceLabel(findQuestion(scenario, entry.question_id), entry.office_choice)}. ${entry.votes_for_district} other ${entry.votes_for_district === 1 ? "resident relied" : "residents relied"} on that ballot.`
                        : `${name} also served as district representative and missed this vote in office.`}
                    </p>
                  )}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {entry.paper_title} ·{" "}
                    {directory.jurisdictions.get(entry.jurisdiction) ??
                      entry.jurisdiction}
                    {!entry.issued &&
                      " · not issued to them; other people's votes reached them"}
                    {" · "}
                    {capitalize(
                      outcomeLabel(
                        findQuestion(scenario, entry.question_id),
                        entry.winners,
                      ),
                    )}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      {rows.length > limit && (
        <Button
          variant="outline"
          size="sm"
          onClick={showMore}
        >
          Show more votes ({limit} of {rows.length})
        </Button>
      )}
      <p className="text-xs text-muted-foreground">
        Includes every closed vote {isViewer ? "you were" : "they were"} issued
        and every vote {isViewer ? "you" : "they"} decided for someone else.
      </p>
    </div>
  );
}

/**
 * A resident's own ballots from the years the city voted directly, grouped
 * by the day each round closed. They are the record delegates were chosen
 * by; they are not ballot papers anyone can open.
 */
function PastTab({ profile, isViewer }: { profile: PersonProfile; isViewer: boolean }) {
  const { scenario, directory } = useAccount();
  const [newestFirst, setNewestFirst] = useState(true);
  const name = isViewer ? "You" : profile.person.name.split(" ")[0];
  const them = isViewer ? "you" : "them";
  const voted = profile.past.filter((entry) => entry.voted).length;

  const rounds = useMemo(() => {
    const byDay = new Map<number, PastVote[]>();
    for (const entry of profile.past) {
      byDay.set(entry.closed_days_ago, [
        ...(byDay.get(entry.closed_days_ago) ?? []),
        entry,
      ]);
    }
    const ordered = [...byDay.entries()].sort((a, b) => a[0] - b[0]);
    return newestFirst ? ordered : ordered.reverse();
  }, [profile.past, newestFirst]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <p className="max-w-prose text-sm text-muted-foreground">
          Until {ago(-scenario.history.switch_day)}, {scenario.city} voted on
          every question directly. {name} voted on {voted} of the{" "}
          {profile.past.length} questions issued to {them}.{" "}
          {isViewer
            ? "Recommendations use these votes to estimate agreement, including your district representative’s vote when a candidate missed a question."
            : "These votes are the record delegates were chosen by when the city switched to delegation."}
        </p>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => setNewestFirst((value) => !value)}
        >
          {newestFirst ? "Newest first" : "Oldest first"}
        </Button>
      </div>
      <ol className="divide-y">
        {rounds.map(([days, entries], index) => (
          <li key={days}>
            <details>
              <summary className="cursor-pointer py-3 text-sm font-medium text-story-accent hover:underline">
                Round {newestFirst ? rounds.length - index : index + 1} · Closed {ago(days)}
                <span className="ml-2 font-normal text-muted-foreground">
                  {entries.filter((entry) => entry.voted).length} of {entries.length} votes cast
                </span>
              </summary>
              <ul className="divide-y">
                {entries.map((entry) => (
                  <li
                    key={entry.question_id}
                    className="flex items-start justify-between gap-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium">{entry.title}</p>
                      <p className="text-xs text-muted-foreground">
                        {entry.kind} ·{" "}
                        {directory.jurisdictions.get(entry.jurisdiction) ??
                          entry.jurisdiction}{" "}
                        · {entry.summary}
                      </p>
                    </div>
                    <span
                      className={cn(
                        "shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium",
                        entry.voted ? HOW.voted.tone : HOW.abstained.tone,
                      )}
                    >
                      {entry.voted ? `Voted ${entry.choice}` : "Did not vote"}
                    </span>
                  </li>
                ))}
              </ul>
            </details>
          </li>
        ))}
      </ol>
      <p className="text-xs text-muted-foreground">
        Includes every question issued to {them} before delegation began.
      </p>
    </div>
  );
}

/**
 * The viewer's past ballots under a preset that changes them (never voted),
 * fetched from the service; null when the served profile already fits.
 */
function usePresetPast(profile: PersonProfile, preset: PresetId | null): PastVote[] | null {
  const changes = preset === "never-voted";
  const [past, setPast] = useState<PastVote[] | null>(null);
  useEffect(() => {
    setPast(null);
    if (!changes || !preset) return;
    let current = true;
    void getPersonProfileAction({ person: profile.person.id, preset }).then((result) => {
      if (current && result.data) setPast(result.data.past);
    });
    return () => {
      current = false;
    };
  }, [changes, preset, profile.person.id]);
  return changes ? past : null;
}
