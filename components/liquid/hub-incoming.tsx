"use client";

import { ArrowLeftRight, ArrowRight, Check, ChevronRight, UsersRound } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { useAccount, type OpenVote } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { AppSheet } from "./app-window";
import { BallotDeadline } from "./ballot-deadline";
import type { IncomingEdge } from "./hub-graph";
import { OpenStatus } from "./hub-lists";
import { personName } from "./people";
import { PersonLine, ProfileButton } from "./person-bits";
import { matchesFilter } from "./votes";

function IncomingQuestions({ questions }: { questions: OpenVote[] }) {
  const from = useSearchParams().get("view") === "network" ? "network" : "received";
  return (
    <ul className="divide-y text-sm">
      {questions.map(({ question, paper, result: { inbox } }) => {
        const count = inbox.votes_for_others;
        const people = count === 1 ? "1 person" : `${count} people`;
        return (
          <li key={question.id}>
            <Link
              href={`/liquid/votes/${encodeURIComponent(question.id)}?show=received&from=${from}`}
              className="flex items-center gap-3 rounded-md px-3 py-3 hover:bg-accent sm:px-4"
            >
              <span className="flex min-w-0 flex-1 flex-wrap items-center justify-between gap-x-5 gap-y-1.5">
                <span className="flex flex-col gap-1">
                  <span className="font-medium">{question.title}</span>
                  <span className="inline-flex items-center gap-1.5 text-[0.8125rem] text-liquid-incoming">
                    {inbox.answered ? <Check className="size-4" aria-hidden /> : <UsersRound className="size-4" aria-hidden />}
                    {inbox.answered ? `Your ballot covers ${people}` : `${people} relying on you`}
                  </span>
                </span>
                <BallotDeadline days={paper.closes_in_days} />
              </span>
              <ChevronRight className="size-4 shrink-0" aria-hidden />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export function IncomingList({ incoming, onPick }: { incoming: IncomingEdge[]; onPick: (index: number) => void }) {
  const { directory, resolving, openVotes, error } = useAccount();
  const received = resolving || error ? null : openVotes?.filter((entry) => matchesFilter(entry, "received", directory.viewer));
  const waiting = received?.filter(({ result }) => !result.inbox.answered);
  const covered = received?.filter(({ result }) => result.inbox.answered);

  // A person may choose you for several topics. Count each originating voter
  // once per question, even if their vote reached you through other people.
  const people = new Map<string, { index: number; topics: string[]; waiting: number; covered: number }>();
  incoming.forEach(({ person, category }, index) => {
    const entry = people.get(person) ?? { index, topics: [], waiting: 0, covered: 0 };
    entry.topics.push(category);
    people.set(person, entry);
  });
  for (const { result: { inbox } } of received ?? []) {
    for (const { voter } of inbox.held) {
      const entry = people.get(voter);
      if (entry) entry[inbox.answered ? "covered" : "waiting"]++;
    }
  }
  const ordered = Array.from(people).sort(([, a], [, b]) => b.waiting - a.waiting || b.covered - a.covered);

  return (
    <section className="space-y-4 text-sm" aria-label="People who chose you">
      <OpenStatus />
      {waiting && covered && (
        <section className="liquid-panel">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-3 sm:px-4">
            <h3 className="font-semibold">Waiting for your vote · {waiting.length}</h3>
            {!!received?.length && (
              <Link href="/liquid/votes?show=received" className="inline-flex items-center gap-1 text-story-accent hover:underline">
                Review on My Ballot <ArrowRight className="size-4" aria-hidden />
              </Link>
            )}
          </div>
          {waiting.length ? (
            <>
              <IncomingQuestions questions={waiting} />
              <p className="rounded-b-lg bg-accent/40 px-3 py-2.5 text-[0.8125rem] text-story-ink-2 sm:px-4">
                If no one in the chain votes, each voter’s own district representative can step in.
              </p>
            </>
          ) : (
            <p className="px-3 py-3 text-muted-foreground sm:px-4">
              {covered.length ? "You’ve voted on every question that reached you." : "No one is waiting for your vote right now."}
            </p>
          )}
          {covered.length > 0 && (
            <details className="border-t">
              <summary className="cursor-pointer px-3 py-3 font-medium sm:px-4">Already voted for others · {covered.length}</summary>
              <IncomingQuestions questions={covered} />
            </details>
          )}
        </section>
      )}
      <div className="space-y-1.5">
        <h3 className="liquid-label liquid-label-rule">People who chose you directly · {people.size}</h3>
        <p className="text-muted-foreground">
          {people.size ? "They can still vote for themselves." : "Nobody has chosen you directly in this arrangement."}{" "}
          Votes can also reach you through other delegates.
        </p>
      </div>
      {people.size > 0 && (
        <ul className="liquid-panel divide-y">
          {ordered.map(([person, { index, topics, waiting, covered }]) => (
            <li key={person}>
              <button
                type="button"
                className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 px-3 py-3 text-left hover:bg-accent sm:px-4 @min-[38rem]:grid-cols-[1fr_1fr_9rem_auto]"
                onClick={() => onPick(index)}
              >
                <PersonLine directory={directory} id={person} />
                <span className="col-start-1 pl-[3.25rem] text-muted-foreground [overflow-wrap:anywhere] @min-[38rem]:col-start-2 @min-[38rem]:pl-0">
                  {topics.join(" · ")}
                </span>
                {waiting + covered > 0 && (
                  <span className="col-start-1 ml-[3.25rem] w-fit rounded-md bg-[var(--ice)]/55 px-2 py-1 text-xs font-medium text-liquid-incoming @min-[38rem]:col-start-3 @min-[38rem]:ml-0">
                    {waiting > 0 ? `${waiting} ${waiting === 1 ? "question" : "questions"} waiting` : `${covered} covered by you`}
                  </span>
                )}
                <ChevronRight className="col-start-2 row-start-1 size-4 @min-[38rem]:col-start-4" aria-hidden />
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
  const { directory, proxy, delegations, resolving, openVotes, error } = useAccount();
  const reaching = resolving || error ? null : openVotes?.filter((entry) =>
    entry.result.inbox.held.some((held) => held.voter === inbound.person)
  );
  const topics = incoming.filter((entry) => entry.person === inbound.person);
  const shared = proxy ? [] : delegations.filter(({ delegate }) => delegate === inbound.person);
  return (
    <AppSheet open onClose={onClose}>
      <div className="space-y-5">
        <div className="space-y-1.5 pr-6">
          <p className="liquid-label">Handed to you</p>
          <SheetTitle>{personName(directory, inbound.person)}</SheetTitle>
          <SheetDescription>
            {proxy ? "They chose you as their personal proxy." :
              `They chose you for “${topics.map(({ category }) => category).join("”, “")}”.`}{" "}
            The first person in the chain who votes decides. If nobody votes, their district representative can step in.
          </SheetDescription>
        </div>
        <div className="liquid-panel p-3">
          <div className="flex items-center justify-between gap-3">
            <PersonLine directory={directory} id={inbound.person} />
            <ProfileButton directory={directory} id={inbound.person} />
          </div>
          {(proxy === inbound.person || shared.length > 0) && (
            <p className="mt-3 flex items-start gap-2 border-t pt-3 text-sm text-liquid-incoming">
              <ArrowLeftRight className="mt-0.5 size-4 shrink-0" aria-hidden />
              {proxy ? "You chose them as your personal proxy, too." :
                `You chose them for “${shared.map(({ category }) => category).join("”, “")}”.`}
            </p>
          )}
        </div>
        <OpenStatus />
        {reaching && (
          <section>
            <h3 className="liquid-label mb-2">Their open votes with you · {reaching.length}</h3>
            {reaching.length ? <IncomingQuestions questions={reaching} /> : (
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
