"use client";

import { Fragment, useId, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronDown, Circle, CircleDot, RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";
import type { MeasureTrace } from "@/types/delegation";
import { useAccount, type HeldDelegation } from "./account-provider";
import { AppLink } from "./app-link";
import { VoteTags } from "./ballot-receipt";
import { findQuestion } from "./ballots";
import { percent, personLabel, profileHref, type Directory } from "./people";
import { PersonAvatar } from "./person-bits";
import { personRole, personTones } from "./person-roles";
import { changedHop, stepTopics, viewerPath, type Hop } from "./trace-path-data";
import { VoteDecision } from "./vote-route-badge";

type Viewer = NonNullable<MeasureTrace["routing"]["viewer"]>;
type PathProps = {
  trace: MeasureTrace;
  baseline?: MeasureTrace["routing"];
  delegations: HeldDelegation[];
  compact?: boolean;
  quiz?: { answer?: string; choose: (person: string) => void };
};
const link = "inline-flex min-h-8 items-center gap-1 font-medium text-liquid-outgoing hover:underline";

function name(directory: Directory, id: string) {
  return id === directory.viewer ? "You" : personLabel(directory, id);
}

function explanation(trace: MeasureTrace, viewer: Viewer, directory: Directory) {
  const { resolver, representative, office_voted, kept_because } = viewer;
  const yours = resolver === directory.viewer;
  const who = name(directory, resolver);
  const possessive = yours ? "your" : who + "’s";
  const reason = {
    direct_vote: yours ? "You voted directly. Your ballot takes priority."
      : who + " is the first person in your chain who voted.",
    no_delegations: who + (yours ? " have no " : " has no ") + (trace.viewer_proxy ? "personal proxy." : "topic delegates."),
    none_available: "None of " + possessive + " topics reached " + percent(trace.routing.threshold) + ".",
    router_unavailable: "A score is missing for one of " + possessive + " topics, so the chain stops here.",
    loop: "The chain returns to " + (yours ? "you" : who) + " without reaching a ballot.",
  }[kept_because];
  if (!representative) return reason;
  const rep = "Your district representative, " + name(directory, representative);
  return reason + " " + rep + (office_voted ? ", votes for you."
    : trace.question.open ? ", hasn’t voted either." : ", also skipped this measure.");
}

function ChainAction({ hop, trace, viewer }: { hop: Hop; trace: MeasureTrace; viewer: Viewer }) {
  if (hop.action === "office" || hop.action === "vote") {
    return (
      <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {hop.action === "office" && <span className="w-full">Your district representative</span>}
        {viewer.choice ? <>Voted <VoteDecision choice={viewer.choice} /></>
          : trace.question.open ? "No vote yet" : "Skipped"}
      </span>
    );
  }
  if (hop.action === "stop") {
    if (viewer.kept_because === "router_unavailable") return "Missing score";
    if (viewer.kept_because === "none_available") return "No matching topic";
    return trace.viewer_proxy ? "No proxy" : "No delegate";
  }
  const topic = hop.step?.category;
  const score = trace.scores.find((row) => row.text === topic)?.probability;
  return (
    <>
      <span className="block font-medium text-story-ink">
        {trace.question.open === null ? "Would delegate" : trace.question.open ? "No vote yet"
          : hop.person === viewer.chain[0] ? "If you skipped" : "Skipped"}
      </span>
      {trace.viewer_proxy ? "Via personal proxy" : topic}
      {score != null && <span className="whitespace-nowrap font-semibold tabular-nums"> · {percent(score)}</span>}
    </>
  );
}

function HopDetails({ hop, trace }: { hop: Hop; trace: MeasureTrace }) {
  const { directory } = useAccount();
  const topics = stepTopics(hop, trace);
  const label = name(directory, hop.person);
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-x-2">
        <h4 className="font-semibold">{label}</h4>
        <AppLink href={profileHref(directory, hop.person)}
          aria-label={hop.person === directory.viewer ? "View your profile" : "View profile for " + label} className={link}>
          View profile <ArrowUpRight className="size-3.5" aria-hidden />
        </AppLink>
      </div>
      {hop.action === "office" ? (
        <p>If the chain ends without a ballot, your own representative can vote for you even when the last delegate lives elsewhere.</p>
      ) : trace.viewer_proxy ? (
        <p>Personal proxies skip topic matching. The first person in the chain who votes decides.</p>
      ) : topics.length ? (
        <ul className="divide-y divide-story-rule">
          {topics.map(({ category, probability, text, status }) => (
            <li key={category} className={cn("grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 py-1.5 @min-[30rem]:grid-cols-[minmax(0,1fr)_auto_4rem]",
              status === "Selected" && "font-semibold text-liquid-success")}>
              <span>{text}</span>
              <span className="col-start-1 row-start-2 text-xs @min-[30rem]:col-start-2 @min-[30rem]:row-start-1">{status}</span>
              <span className="text-right tabular-nums">{probability == null ? "—" : percent(probability)}</span>
            </li>
          ))}
        </ul>
      ) : <p>No topics delegated.</p>}
    </>
  );
}

// Short chains fit across the panel. In a vertical chain, open each person's
// details directly beneath their name, including on a narrow embedded screen.
const layout = [
  { row: "@min-[23rem]:flex-row", arrow: "@min-[23rem]:rotate-0", details: "@min-[23rem]:order-last" },
  { row: "@min-[34rem]:flex-row", arrow: "@min-[34rem]:rotate-0", details: "@min-[34rem]:order-last" },
  { row: "@min-[46rem]:flex-row", arrow: "@min-[46rem]:rotate-0", details: "@min-[46rem]:order-last" },
  { row: "@min-[54rem]:flex-row", arrow: "@min-[54rem]:rotate-0", details: "@min-[54rem]:order-last" },
];

function Chain({ trace, baseline, viewer, delegations, quiz, compact }: PathProps & { viewer: Viewer }) {
  const { directory, scenario, practice } = useAccount();
  const guided = practice === "trace";
  const shortCards = guided || compact;
  const [active, setActive] = useState<string | null>(null);
  const detailId = useId();
  const path = viewerPath(trace.routing);
  const previous = baseline && viewerPath(baseline);
  // In training, leave room for each person's name beside the action on
  // phones. Both chains turn horizontal at the same width.
  const style = layout[shortCards && path.length <= 3 ? 1 : path.length - 2];
  return (
    <div role="group" data-training="trace-chain" data-exercise-focus={compact ? "chain" : undefined}
      aria-label={quiz ? "Whose ballot counts?" : "Follow your vote"} className={cn("flex flex-col flex-wrap", style?.row)}>
      {path.map((hop, index) => {
        const { person, action } = hop;
        const key = action + "-" + person;
        const open = !quiz && active === key;
        const selected = quiz?.answer === person;
        const Indicator = selected ? CircleDot : Circle;
        const changed = previous && changedHop(hop, previous[index]);
        const role = personRole(person, { scenario, proxy: trace.viewer_proxy, delegations });
        return (
          <Fragment key={key}>
            {index > 0 && (
              <ArrowRight className={cn("size-6 shrink-0 rotate-90 self-center p-1 text-story-accent", style?.arrow, shortCards && "@max-[34rem]:size-4 @max-[34rem]:p-0", compact && "@max-[18rem]:size-3")} aria-hidden />
            )}
            {action === "loop" ? (
              <span className="flex flex-1 items-center justify-center gap-2 rounded-lg border border-dashed border-story-axis p-2 text-sm font-medium">
                <RotateCcw aria-hidden className="size-4 shrink-0" />
                Back to {person === directory.viewer ? "you" : name(directory, person)}
              </span>
            ) : (
              <button type="button" aria-expanded={quiz ? undefined : open} aria-controls={open ? detailId : undefined}
                aria-label={quiz ? "Choose " + name(directory, person) : undefined}
                aria-describedby={quiz ? detailId + "-" + index : undefined}
                aria-pressed={quiz ? selected : undefined}
                onClick={() => quiz ? quiz.choose(person) : setActive(open ? null : key)}
                className={cn("flex min-w-0 flex-1 flex-col gap-1.5 rounded-lg border bg-story-surface p-2.5 text-left hover:border-story-accent",
                  shortCards && "@max-[34rem]:flex-row @max-[34rem]:items-center @max-[34rem]:p-1.5",
                  compact && "@max-[18rem]:py-1",
                  changed ? "border-liquid-outgoing bg-[var(--ice)]/40" : "border-story-grid",
                  quiz && "relative cursor-pointer border-story-accent bg-story-surface pr-8 hover:bg-accent focus-visible:ring-2 focus-visible:ring-story-accent @max-[34rem]:pr-8",
                  selected && "border-liquid-warning bg-[var(--sand)]/30",
                  open && "ring-1 ring-story-accent")}>
                {quiz && <Indicator aria-hidden className={cn("absolute right-2 top-3.5 size-4 @max-[34rem]:top-1/2 @max-[34rem]:-translate-y-1/2", selected ? "text-liquid-warning" : "text-story-accent")} />}
                <span className={cn("flex w-full items-center gap-1.5 font-semibold leading-snug", shortCards && "@max-[34rem]:w-2/5 @max-[34rem]:shrink-0 @max-[34rem]:text-[0.8125rem]")}>
                  <PersonAvatar directory={directory} id={person} size="sm" className={cn(personTones[role], shortCards && "@max-[18rem]:hidden", compact && "@max-[34rem]:hidden")} />
                  {name(directory, person)}
                  {!guided && <ChevronDown className={cn("ml-auto size-3.5 shrink-0 text-story-accent", open && "rotate-180")} aria-hidden />}
                </span>
                <span id={quiz ? detailId + "-" + index : undefined} className="text-[0.8125rem] leading-snug text-story-ink-2">
                  <ChainAction hop={hop} trace={trace} viewer={viewer} />
                  {changed && !guided && <span className="mt-1 block text-xs font-medium text-liquid-outgoing">Changed</span>}
                </span>
              </button>
            )}
            {open && (
              <div id={detailId} className={cn("mt-2 w-full basis-full rounded-lg border bg-story-surface px-3 py-2 text-[0.8125rem] text-story-ink-2", style?.details)}>
                <HopDetails hop={hop} trace={trace} />
              </div>
            )}
          </Fragment>
        );
      })}
    </div>
  );
}

export function TracePath({ trace, baseline, delegations, quiz, compact }: PathProps) {
  const { directory, scenario, experiment, openVotes, resolving } = useAccount();
  const { viewer } = trace.routing;
  if (!viewer) return <p className="liquid-panel p-4 text-sm">Your district doesn’t vote on this measure.</p>;
  if (viewer.abstained) return (
    <p className="liquid-panel p-4 text-sm">
      <strong>You abstained.</strong> Nobody votes for you on this measure, including your representative.
    </p>
  );
  const { id, open } = trace.question;
  const question = id ? findQuestion(scenario, id) : undefined;
  const source = viewer.representative ? "representative" : viewer.resolver === directory.viewer ? "me"
    : trace.viewer_proxy ? "proxy" : "delegate";
  const incomplete = viewer.kept_because === "router_unavailable";
  const thresholdVoter = compact && experiment === "threshold" && viewer.choice
    ? name(directory, viewer.representative ?? viewer.resolver) : null;
  const incoming = compact && experiment === "loop" && !resolving && source === "me"
    ? openVotes?.find((entry) => entry.question.id === id)?.result.inbox : null;
  return (
    <section data-training-context={compact || undefined}
      className="@container space-y-3 rounded-lg border border-story-grid bg-[var(--ice)]/25 p-3 text-sm [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1.5" aria-live="polite">
        <h3 className="mr-1 font-story-serif text-2xl font-medium leading-tight tracking-tight">
          <span className={thresholdVoter ? "@max-[30rem]:sr-only" : undefined}>{open === null ? "Your route" : "Your vote"}</span>
          {thresholdVoter && <span className="@min-[30rem]:hidden"> {thresholdVoter}</span>}
        </h3>
        {question && (viewer.choice
          ? <VoteTags question={question} choice={viewer.choice} source={source} />
          : <VoteDecision choice={null} ballot />)}
        <span className={cn("text-xs @min-[30rem]:ml-auto", incomplete ? "font-semibold text-liquid-warning" : "text-muted-foreground")}>
          {incomplete && "Incomplete · "}{open === null ? "No ballots yet" : open && baseline ? "Trial at " + percent(trace.routing.threshold) : open ? "If voting closed now" : trace.viewer_proxy ? "Using today’s proxy" : "Using today’s delegations"}
        </span>
      </div>
      <Chain key={id ?? trace.question.title} trace={trace} baseline={baseline} viewer={viewer} delegations={delegations} quiz={quiz} compact={compact} />
      <p className="text-[0.8125rem] leading-relaxed text-story-ink-2">
        {explanation(trace, viewer, directory)}
        {incoming?.answered && incoming.held.map(({ voter }) => (
          <span key={voter} className="block font-medium">{name(directory, voter)} → You · <VoteDecision choice={viewer.choice} /></span>
        ))}
        {incomplete && open === false && viewer.resolver === directory.viewer && (
          <> <AppLink className={link} href="/liquid/representation">Check custom category history <ArrowUpRight aria-hidden className="size-3.5" /></AppLink></>
        )}
      </p>
    </section>
  );
}
