"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Route } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DelegationQuestion, VoteReceipt } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink as Link } from "./app-link";
import type { Choice } from "./ballots";
import { AddDelegateSheet, ManageDelegationSheet } from "./delegation-sheets";
import { categoryKey, personLabel, profileHref, type Directory } from "./people";
import { PersonalProxySheet } from "./personal-proxy-sheet";
import { Receipt } from "./vote-parts";
import { personTones } from "./person-roles";
import { VoteDecision } from "./vote-route-badge";
import { VoteTraceSheet } from "./vote-trace-sheet";
import { voteOutcome } from "./votes";

type Props = {
  directory: Directory;
  question: DelegationQuestion;
  receipt: VoteReceipt;
  closed?: boolean;
  compact?: boolean;
  pending?: boolean;
  notices?: ReactNode;
  children?: ReactNode;
};

const tag = "inline-flex min-h-7 items-center rounded-md px-2.5 py-1 text-[0.8125rem] font-semibold leading-snug";
const roleTags = {
  me: { text: "Me", color: personTones.viewer },
  delegate: { text: "Delegate", color: personTones.delegate },
  proxy: { text: "Personal proxy", color: personTones.proxy },
  representative: { text: "District representative", color: personTones.representative },
} as const;

/** Projected choice and source are independent. A delegate may be the first
 * stop even when the representative's ballot is the one that would count. */
export function VoteTags({ question, choice, source, compact = false, route }: {
  question: DelegationQuestion;
  choice: Choice;
  source: keyof typeof roleTags;
  compact?: boolean;
  route?: Pick<VoteReceipt, "chain" | "representative">;
}) {
  const role = roleTags[source];
  return (
    <>
      <VoteDecision question={question} choice={choice} compact={compact} ballot route={route} />
      <span className={cn(tag, role.color)}>{role.text}</span>
    </>
  );
}

export function BallotOutcome({ directory, question, receipt, compact, closed }: Props) {
  const outcome = voteOutcome(receipt);
  if (outcome === "abstained") {
    return <p className={cn(tag, "bg-muted text-muted-foreground")}>Abstained</p>;
  }
  if (!receipt.choice) {
    return (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <VoteDecision choice={null} route={receipt} ballot />
        {receipt.representative && <span className={cn(tag, personTones.representative)}>District representative</span>}
        <span className="text-liquid-warning">{closed ? "No ballot counted for you." : "No ballot would count for you yet."}</span>
      </div>
    );
  }
  const source = outcome === "you" ? "me" : receipt.representative ? "representative" :
    receipt.proxy ? "proxy" : "delegate";
  const person = receipt.representative ?? receipt.resolver;
  return (
    <div data-training={source === "me" && question.id === "q01" ? "vote-result" : undefined}
      className={cn("flex flex-wrap items-center gap-x-3 gap-y-2", source === "me" && "w-fit")}>
      <VoteTags question={question} choice={receipt.choice} source={source} compact={compact} route={receipt} />
      {source !== "me" && (
        <Link href={profileHref(directory, person)} className="font-medium text-story-ink-2 underline-offset-4 hover:underline">
          {personLabel(directory, person)}
        </Link>
      )}
    </div>
  );
}

type Panel = "trace" | "delegate" | "proxy" | "add";

/** Keep the open question, selected filters and scroll position mounted while
 * the voter inspects a route or changes a delegation. */
export function BallotReceipt(props: Props) {
  const { directory, question, receipt, closed = false, pending, children } = props;
  const { delegations, proxy } = useAccount();
  const [expanded, setExpanded] = useState(false);
  const explanation = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (expanded) explanation.current?.scrollIntoView({ block: "nearest" });
  }, [expanded]);
  const [panel, setPanel] = useState<Panel | null>(null);
  const close = () => setPanel(null);
  const category = receipt.category;
  const index = category ? delegations.findIndex((d) => categoryKey(d.category) === categoryKey(category)) : -1;
  const edit = proxy ? "proxy" : index >= 0 ? "delegate" : "add";
  const canEdit = !closed && !receipt.abstained && receipt.outcome !== "direct_vote";
  const action = "inline-flex min-h-8 items-center gap-1.5 font-medium text-story-accent underline-offset-4 hover:underline pointer-coarse:min-h-11";
  return (
    <div className="space-y-2 text-sm leading-relaxed [overflow-wrap:anywhere]">
      <BallotOutcome {...props} />
      {props.notices}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded(!expanded)}
          className={action}
        >
          Why this vote?
          <ChevronDown className={cn("size-4", expanded && "rotate-180")} aria-hidden />
        </button>
        {children}
      </div>
      {expanded && (
        <div ref={explanation} className="scroll-my-3 rounded-lg border border-story-rule bg-story-page px-4 py-3">
          <Receipt directory={directory} receipt={receipt} closed={closed} />
          <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 border-t border-story-rule pt-2">
            <button type="button" aria-haspopup="dialog" aria-disabled={pending} onClick={() => !pending && setPanel("trace")} className={action}>
              <Route className="size-4" aria-hidden />
              {closed ? "Replay this vote" : "Trace this vote"}
            </button>
            {canEdit && (
              <button type="button" aria-haspopup="dialog" aria-disabled={pending} onClick={() => !pending && setPanel(edit)} className={action}>
                {edit === "proxy" ? "Change proxy" : edit === "delegate" ? "Change delegate" : "Add a category"}
              </button>
            )}
          </div>
        </div>
      )}
      {panel === "trace" && <VoteTraceSheet question={question} onClose={close} />}
      {panel === "delegate" && index >= 0 && <ManageDelegationSheet compare index={index} onClose={close} />}
      {panel === "proxy" && <PersonalProxySheet onClose={close} />}
      {panel === "add" && <AddDelegateSheet startWith="category" onClose={close} />}
    </div>
  );
}
