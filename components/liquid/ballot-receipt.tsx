"use client";

import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { ChevronDown, Route } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DelegationQuestion, VoteReceipt } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { choiceLabel, choiceShort, type Choice } from "./ballots";
import { AddDelegateSheet, ManageDelegationSheet } from "./delegation-sheets";
import { categoryKey, personLabel, profileHref, type Directory } from "./people";
import { PersonalProxySheet } from "./personal-proxy-sheet";
import { Receipt } from "./vote-parts";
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
  me: { text: "Me", color: "bg-story-ink text-white" },
  delegate: { text: "Delegate", color: "bg-[#e1ebfc] text-[#224c88]" },
  proxy: { text: "Personal proxy", color: "bg-[#d2f0f1] text-[#105c65]" },
  representative: { text: "District representative", color: "bg-[#f2e6d9] text-[#654325]" },
} as const;

/** Projected choice and source are independent. A delegate may be the first
 * stop even when the representative's ballot is the one that would count. */
export function VoteTags({ question, choice, source, compact = false }: {
  question: DelegationQuestion;
  choice: Choice;
  source: keyof typeof roleTags;
  compact?: boolean;
}) {
  const role = roleTags[source];
  const vote = question.ballot_type === "single_choice" ? choice[0] : null;
  const label = choiceLabel(question, choice);
  return (
    <>
      <span className={cn(
        tag,
        vote === "yes" ? "bg-[#d8f2e6] text-[#0b6144]" :
        vote === "no" ? "bg-[#fbe0df] text-[#972f38]" : "bg-muted text-foreground",
      )} title={label}>
        <span className="sr-only">Vote · </span>{compact ? choiceShort(question, choice) : label}
      </span>
      <span className={cn(tag, role.color)}>{role.text}</span>
    </>
  );
}

function Outcome({ directory, question, receipt, compact, closed }: Props) {
  const outcome = voteOutcome(receipt);
  if (outcome === "abstained") {
    return <p className={cn(tag, "bg-muted text-muted-foreground")}>Abstained</p>;
  }
  if (!receipt.choice) {
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className={cn(tag, "bg-[#fff1d8] text-liquid-warning")}>Uncast</span>
        <span className="text-liquid-warning">{closed ? "No ballot counted for you." : "No ballot would count for you yet."}</span>
      </div>
    );
  }
  const source = outcome === "you" ? "me" : receipt.representative ? "representative" :
    receipt.proxy ? "proxy" : "delegate";
  const person = receipt.representative ?? receipt.resolver;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <VoteTags question={question} choice={receipt.choice} source={source} compact={compact} />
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
      <Outcome {...props} />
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
