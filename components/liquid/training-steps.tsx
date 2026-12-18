"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import type { VoteReceipt } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { personName } from "./people";
import { VoteDecision } from "./vote-route-badge";
import type { TrainingStep } from "./training-bridge";
import type { Lesson } from "./training-lessons";

const destinations = {
  vote: "My Ballot",
  trace: "Explore vote tracing",
  delegate: "Delegation Hub",
  record: "My Representation",
};

function TaxResult({ before, after }: { before: VoteReceipt | null; after: VoteReceipt }) {
  const { directory } = useAccount();
  return (
    <div className="rounded-lg border bg-story-page/60 px-3 py-2 text-[0.8125rem]">
      <p className="font-semibold">Senior property tax freeze</p>
      {[before, after].map((receipt, index) => {
        if (!receipt) return null;
        const path = receipt.chain.slice(1);
        const final = receipt.representative ?? receipt.resolver;
        if (path.at(-1) !== final) path.push(final);
        return (
          <div key={index} className="mt-1.5 flex items-center justify-between gap-3 border-t pt-1.5">
            <div>
              <span className="text-xs text-muted-foreground">{index ? "Now" : "Before"}</span>
              <div className="flex flex-wrap items-center gap-x-1">
                {path.map((id, i) => (
                  <span key={i} className="inline-flex items-center gap-1">
                    {i > 0 && <ArrowRight aria-hidden className="size-3 text-muted-foreground" />}
                    {personName(directory, id)}
                  </span>
                ))}
              </div>
            </div>
            <VoteDecision choice={receipt.choice} />
          </div>
        );
      })}
    </div>
  );
}

/** Navigation, the starter ballot and the handoff after a delegate is saved.
 * Other steps come from the screen that owns the data and controls. */
export function useLessonStep(lesson: Lesson, path: string, screen?: TrainingStep): TrainingStep | null {
  const { openVotes, resolving, votes, vote, log, directory, error } = useAccount();
  const router = useRouter();
  const [initial, setInitial] = useState<VoteReceipt | null>(null);
  const tax = openVotes?.find((entry) => entry.question.id === "q01")?.result.receipt;
  const move = log.find((e) => e.kind === "moved" && e.category === "all things taxes");

  useEffect(() => {
    if (!initial && tax && !resolving && !move && !votes.q01) setInitial(tax);
  }, [initial, tax, resolving, move, votes]);

  if (lesson.id === "vote" && path === "/liquid/votes/q01") {
    if (!screen) return null;
    return { ...screen, back: screen.back ?? (() => router.replace(lesson.path, { scroll: false })) };
  }
  if (path !== lesson.path) {
    return {
      index: 1, target: lesson.path, mode: "guide",
      title: lesson.title, interactive: true,
      text: lesson.id === "record"
        ? <><strong>Open My Representation</strong> to find out who best matched your choices on the votes you skipped.</>
        : <><strong>Open {destinations[lesson.id]}</strong> to start with a fresh sample ballot.</>,
    };
  }

  if (lesson.id === "vote") {
    if (!votes.q01) return {
      index: 2, target: "read", interactive: true,
      title: "Who would vote for you?",
      text: <>Your tax delegate would vote Yes on Senior property tax freeze. <strong>Open Read and vote</strong> to decide for yourself.</>,
    };
    if (resolving || !tax || tax.outcome !== "direct_vote") return null;
    return {
      index: 5, mode: "complete", target: "vote-result",
      title: "Your vote counts",
      text: <>{votes.q01[0] === "no"
        ? <>Your <strong>No</strong> overrides your delegate’s Yes on this measure.</>
        : <>You both chose Yes. The <strong>Me</strong> tag shows that your own ballot counts.</>}<br />Your delegate still covers other tax questions.</>,
      back: () => {
        vote("q01", null);
        router.replace("/liquid/votes/q01?show=all", { scroll: false });
      },
    };
  }

  if (lesson.id !== "delegate") return screen ?? null;
  if (!move?.delegate) return screen ?? {
    index: 2, target: "tax-compare", interactive: true, title: "Choose a topic",
    text: <><strong>Select Compare</strong> for All things taxes. See how often other residents vote and how often they agree with you.</>,
  };
  if (resolving) return null;
  const name = personName(directory, move.delegate);
  const result = !error && tax;
  const final = result && (result.representative ?? result.resolver);
  return {
    index: 7, mode: "complete", target: "",
    title: "You changed your tax delegate",
    text: !result ? name + " now covers taxes. The open vote preview is unavailable."
      : !result.choice ? name + " now covers taxes. No one has cast a ballot for you on this measure yet."
      : final && final !== move.delegate
        ? name + " didn’t vote on this measure. " + personName(directory, final) +
          (result.representative ? ", your district representative, cast the vote that counts." : " was the first person in the chain to vote.")
        : name + " voted directly on this measure. Their ballot now counts for you.",
    extra: result && <TaxResult before={initial} after={result} />,
  };
}
