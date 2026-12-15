"use client";

import { ArrowRight, ChevronDown, ChevronRight, Users } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAccount, type OpenVote } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { AppSheet } from "./app-window";
import type { IncomingEdge } from "./hub-graph";
import { categoryKey, closing, personName, profileHref } from "./people";
import { PersonAvatar, PersonLine, ProfileButton } from "./person-bits";
import { matchesFilter, OUTCOMES, outcomeCounts, voteOutcome } from "./votes";

const RECEIVED = "/liquid/votes?show=received";

function QuestionLinks({ questions, received = false }: { questions: OpenVote[]; received?: boolean }) {
  const { directory } = useAccount();
  return (
    <ul className="divide-y">
      {questions.map(({ paper, question, result: { receipt } }) => {
        const outcome = voteOutcome(receipt);
        return (
          <li key={question.id}>
            <Link
              href={`/liquid/votes/${question.id}${received ? "?show=received" : ""}`}
              className="flex items-center justify-between gap-3 rounded-md p-2 text-sm hover:bg-accent"
            >
              <span className="min-w-0">
                <span className="block font-medium">{question.title}</span>
                <span className="block text-xs text-muted-foreground">
                  {closing(paper.closes_in_days)}
                  {!received && receipt && (
                    outcome === "uncast" ? " · Currently uncast" :
                    outcome === "representative" ? " · Covered by your representative" :
                    outcome === "delegate" ? ` · Decided by ${personName(directory, receipt.resolver)}` : null
                  )}
                </span>
              </span>
              <ArrowRight className="size-4 shrink-0" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

function OpenStatus() {
  const { resolving, error } = useAccount();
  if (error) return <p role="alert" className="text-sm text-liquid-warning">{error}</p>;
  if (resolving) return <p role="status" className="text-sm text-muted-foreground">Updating open questions…</p>;
  return null;
}

/** Count by the ballot that would count for you, including fallback. */
function Coverage({ questions }: { questions: OpenVote[] }) {
  const { proxy } = useAccount();
  const counts = outcomeCounts(questions);
  const labels = {
    you: "direct",
    delegate: proxy ? "via proxy" : "via delegates",
    representative: "via district representative",
    abstained: "abstained",
    uncast: "uncast",
  };
  if (OUTCOMES.every((key) => !counts[key])) return null;
  return (
    <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 text-sm">
      <span className="text-muted-foreground">If voting closed now</span>
      {OUTCOMES.map((key) => counts[key] > 0 && (
        <Link key={key} href={`/liquid/votes?show=${key}`} className="underline decoration-story-axis underline-offset-4">
          {counts[key]} {labels[key]}
        </Link>
      ))}
    </div>
  );
}

function Assignment({
  category, delegate, questions, warning, onManage, onCompare,
}: {
  category: string;
  delegate: string;
  questions?: OpenVote[];
  warning?: string;
  onManage: () => void;
  onCompare?: () => void;
}) {
  const { directory } = useAccount();
  const [expanded, setExpanded] = useState(false);
  return (
    <li className="p-3 @min-[37rem]:px-4">
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-2 @min-[37rem]:grid-cols-[1.2fr_1fr_8rem_auto]">
        <div className="min-w-0 [overflow-wrap:anywhere]">
          <span className="font-medium">{category}</span>
          {warning && <span className="mt-1 block text-xs text-liquid-warning">{warning}</span>}
        </div>
        <Link
          href={profileHref(directory, delegate)}
          className="col-start-1 flex min-w-0 items-center gap-2 hover:underline @min-[37rem]:col-start-auto"
        >
          <PersonAvatar directory={directory} id={delegate} size="sm" />
          <span className="[overflow-wrap:anywhere]">{personName(directory, delegate)}</span>
        </Link>
        {questions?.length ? (
          <button
            type="button"
            className="col-start-1 inline-flex items-center gap-1 text-left text-story-accent hover:underline @min-[37rem]:col-start-auto"
            aria-label={`Open questions for ${category}, ${questions.length}`}
            aria-expanded={expanded}
            onClick={() => setExpanded(!expanded)}
          >
            {questions.length} open {questions.length === 1 ? "vote" : "votes"}
            <ChevronDown className={expanded ? "size-4 shrink-0 rotate-180" : "size-4 shrink-0"} aria-hidden />
          </button>
        ) : (
          <span className="col-start-1 text-muted-foreground @min-[37rem]:col-start-auto">
            {questions ? "No open votes" : "—"}
          </span>
        )}
        <div className="col-start-2 row-start-1 row-span-2 flex flex-col gap-1 @min-[37rem]:col-start-4 @min-[37rem]:row-span-1 @min-[46rem]:flex-row">
          {onCompare && (
            <Button size="sm" variant="outline" aria-label={"Compare delegates for " + category} onClick={onCompare}>
              Compare
            </Button>
          )}
          <Button size="sm" variant={onCompare ? "ghost" : "outline"} aria-label={"Manage " + category} onClick={onManage}>
            Manage
          </Button>
        </div>
      </div>
      {expanded && !!questions?.length && (
        <div className="mt-3 rounded-md bg-story-page px-2">
          <QuestionLinks questions={questions} />
        </div>
      )}
    </li>
  );
}

export function DelegationList({ onManage, onProxy }: {
  onManage: (index: number, compare?: boolean) => void;
  onProxy: () => void;
}) {
  const { delegations, proxy, directory, resolving, openVotes, error } = useAccount();
  const votes = resolving || error ? null : openVotes;
  const routed = votes?.filter((entry) => matchesFilter(entry, "sent", directory.viewer));
  return (
    <section className="space-y-3 text-sm" aria-label="Your delegations">
      <h3 className="liquid-label liquid-label-rule">{proxy ? "Your proxy" : `Your topics · ${delegations.length}`}</h3>
      <OpenStatus />
      {proxy || delegations.length > 0 ? (
        <>
          <p className="text-muted-foreground">
            Expand an open vote count to see the questions and whose ballot would count.
          </p>
          <ul className="liquid-panel divide-y">
            {proxy ? (
              <Assignment category="All topics" delegate={proxy} questions={routed} onManage={onProxy} />
            ) : delegations.map((held, index) => {
              const key = categoryKey(held.category);
              const warnings = votes ? held.warnings : [];
              return (
                <Assignment
                  key={key}
                  category={held.category}
                  delegate={held.delegate}
                  questions={routed?.filter(({ result }) => categoryKey(result.receipt?.category ?? "") === key)}
                  warning={
                    votes && !held.judged ? "Scores missing · review this topic"
                    : warnings.length ? "Loop without a ballot · representative fallback"
                    : undefined
                  }
                  onManage={() => onManage(index)}
                  onCompare={() => onManage(index, true)}
                />
              );
            })}
          </ul>
        </>
      ) : (
        <p className="liquid-panel p-4 text-muted-foreground">
          No topics assigned. You can vote yourself or leave the questions you skip to your district representative.
        </p>
      )}
      {votes && <Coverage questions={votes} />}
      {proxy && delegations.length > 0 && (
        <details className="liquid-panel p-3">
          <summary className="cursor-pointer font-medium">Paused topics · {delegations.length}</summary>
          <p className="mt-2 text-muted-foreground">Return to topics to manage these assignments.</p>
          <ul className="mt-2 divide-y">
            {delegations.map((held) => (
              <li key={held.category} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
                <span className="[overflow-wrap:anywhere]">{held.category}</span>
                <Link className="hover:underline" href={profileHref(directory, held.delegate)}>
                  {personName(directory, held.delegate)}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

export function IncomingList({ incoming, onPick }: { incoming: IncomingEdge[]; onPick: (index: number) => void }) {
  const { directory, resolving, openVotes, error } = useAccount();
  const received = resolving || error ? null : openVotes?.filter((entry) => matchesFilter(entry, "received", directory.viewer));
  const people = new Map<string, { index: number; topics: string[] }>();
  incoming.forEach(({ person, category }, index) => {
    const entry = people.get(person) ?? { index, topics: [] };
    entry.topics.push(category);
    people.set(person, entry);
  });

  return (
    <section className="space-y-4 text-sm" aria-label="People who chose you">
      <OpenStatus />
      <div className="liquid-panel flex flex-wrap items-center justify-between gap-4 bg-accent/50 p-4">
        <div className="min-w-0 flex-1 basis-72 space-y-1">
          <p className="flex items-center gap-2 font-medium">
            <Users className="size-4" aria-hidden />
            {received ? `${received.length} open ${received.length === 1 ? "question" : "questions"} with votes for others` : "Votes that reached you"}
          </p>
          <p className="text-muted-foreground">Some votes reach you through a chain, even from people outside your district.</p>
        </div>
        <Button size="sm" asChild>
          <Link href={RECEIVED}>Review on My Ballot <ArrowRight aria-hidden className="size-4" /></Link>
        </Button>
      </div>
      <h3 className="liquid-label liquid-label-rule">People who chose you · {people.size}</h3>
      <p className="text-muted-foreground">
        {people.size ? "These people have chosen you directly. They can still vote for themselves on each question." :
          "Nobody has chosen you directly in this arrangement."}
      </p>
      {people.size > 0 && (
        <ul className="liquid-panel divide-y">
          {Array.from(people, ([person, { index, topics }]) => (
            <li key={person}>
              <button
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-4 py-3 text-left hover:bg-accent @min-[30rem]:grid-cols-[1fr_1fr_auto]"
                onClick={() => onPick(index)}
              >
                <PersonLine directory={directory} id={person} />
                <span className="col-start-1 pl-[3.25rem] text-muted-foreground [overflow-wrap:anywhere] @min-[30rem]:col-start-auto @min-[30rem]:pl-0">
                  {topics.join(" · ")}
                </span>
                <ChevronRight className="col-start-2 row-start-1 size-4 @min-[30rem]:col-start-3" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function IncomingSheet({ inbound, incoming, onClose }: {
  inbound: IncomingEdge;
  incoming: IncomingEdge[];
  onClose: () => void;
}) {
  const { directory, proxy, resolving, openVotes, error } = useAccount();
  const reaching = resolving || error ? null : openVotes?.filter((entry) =>
    entry.result.inbox.held.some((held) => held.voter === inbound.person)
  );
  const topics = incoming.filter((entry) => entry.person === inbound.person);
  return (
    <AppSheet open onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-1.5 pr-6">
          <p className="liquid-label">Handed to you</p>
          <SheetTitle>{personName(directory, inbound.person)}</SheetTitle>
          <SheetDescription>
            {proxy ? "They chose you as their personal proxy." :
              `They chose you for “${topics.map(({ category }) => category).join("”, “")}”.`}{" "}
            The first person in the chain who votes decides. If nobody votes, their district representative steps in.
          </SheetDescription>
        </div>
        <div className="liquid-panel flex items-center justify-between gap-3 p-3">
          <PersonLine directory={directory} id={inbound.person} />
          <ProfileButton directory={directory} id={inbound.person} />
        </div>
        <OpenStatus />
        {reaching && (
          <section>
            <h3 className="liquid-label mb-2">Their open votes with you · {reaching.length}</h3>
            {reaching.length ? <QuestionLinks questions={reaching} received /> : (
              <p className="text-sm text-muted-foreground">
                None right now. They may have voted directly, or the vote may have gone to someone else.
              </p>
            )}
          </section>
        )}
      </div>
    </AppSheet>
  );
}
