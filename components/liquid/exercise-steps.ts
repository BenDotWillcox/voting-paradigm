import { createElement } from "react";
import type { MeasureTrace } from "@/types/delegation";
import type { useAccount, OpenVote } from "./account-provider";
import type { ExerciseStep } from "./exercise-bridge";

type Account = ReturnType<typeof useAccount>;
type NameOf = (id: string) => string;

const taxes = "all things taxes";
const taxTrace = "/liquid/trace?question=q01";
const libraryTrace = "/liquid/trace?question=q60";
const proxyPicker = "/liquid/hub?proxy=edit";

function command(text: string) {
  return createElement("strong", { key: text }, text);
}

function restart(total: number, reason: string): ExerciseStep {
  return {
    current: 1, total, evidence: reason,
    instruction: [command("Select Restart"), " to restore the sample setup."],
  };
}

function libraryPartner(account: Account, entry: OpenVote) {
  if (account.proxy) return;
  const delegate = account.delegations.find((d) => d.category === "public libraries")?.delegate;
  // Incoming votes alone do not prove that the delegation is reciprocal.
  return entry.result.inbox.held.find(({ voter }) => voter === delegate)?.voter;
}

function ballotCount(entry: OpenVote) {
  const count = entry.result.inbox.votes_for_others;
  const others = count === 1 ? "one other person" : count + " other people";
  if (!entry.result.receipt) return "Your ballot counts for " + others + ".";
  return "Your ballot counts for you" + (count ? " and " + others : "") + ".";
}

function newDelegate({ delegations, preset, proxy }: Account) {
  const delegate = delegations.find((held) => held.category === taxes)?.delegate;
  return !proxy && delegate !== preset?.silent ? delegate : undefined;
}

// Report the route that is actually on screen. A trial threshold or a
// different example can change who votes, even on the same measure.
export function routePrompt(account: Account, trace: MeasureTrace, nameOf: NameOf, reset?: () => void): ExerciseStep | null {
  const { experiment, directory, proxy, openVotes, votes } = account;
  const id = trace.question.id;
  const viewer = trace.routing.viewer;
  if (experiment === "threshold" && id === "q01" && (trace.viewer_proxy || trace.sweep.length < 2)) {
    return restart(3, "This setup doesn’t use a topic cutoff.");
  }
  const fallback = experiment === "fallback" && id === "q19";
  const eligible = fallback || (experiment === "loop" ? id === "q60"
    : (experiment === "silent" || experiment === "newcomer") && id === "q01");
  if (!eligible || !viewer) return null;
  const total = fallback || experiment === "newcomer" ? 2 : 3;
  if (reset) return {
    current: 1, total, instruction: "Return to the ballot threshold to check your actual route.",
    action: { label: "Reset threshold", onClick: reset },
  };
  if (fallback) {
    if (!viewer.representative || !viewer.office_voted || !viewer.choice || viewer.chain.length < 2) {
      return restart(total, "The school meals vote no longer reaches your representative through a chain.");
    }
    return null; // The live city comparison supplies the next step.
  }
  if (experiment === "loop") {
    if (!votes.q60) return null;
    const entry = openVotes?.find(({ question }) => question.id === id);
    if (account.resolving || account.error || !entry?.result.inbox.answered || viewer.resolver !== directory.viewer) return null;
    const partner = libraryPartner(account, entry);
    if (!partner || viewer.choice?.[0] !== votes.q60[0]) return null;
    return {
      current: total, total, complete: true, evidence: ballotCount(entry),
      instruction: nameOf(partner) + " still delegates to you. Your direct vote stops the loop on this question.",
    };
  }
  const first = experiment === "silent" ? newDelegate(account) : proxy;
  if (!first || viewer.chain[1] !== first) return null;
  const who = viewer.representative ?? viewer.resolver;
  const name = nameOf(first);
  return {
    current: total, total, complete: true,
    evidence: experiment === "newcomer" ? "Your proxy " + name + " gets skipped votes on any topic."
      : "Your new delegate gets the tax freeze vote first.",
    instruction: !viewer.choice || !who ? "No one in this route has voted for you yet."
      : viewer.representative ? "Nobody in the chain voted, so your representative " + nameOf(who) + " covers you."
      : nameOf(who) + " voted " + (viewer.choice[0] === "yes" ? "Yes" : "No") +
        (who === first ? ", so the chain stops there." : " and was the first voter in the chain."),
  };
}

type PromptContext = {
  path: string;
  question: string | null;
  show: string | null;
  example: boolean;
  start: string;
  targetReady?: boolean;
  reported?: ExerciseStep;
  nameOf: NameOf;
  navigate: (href: string) => void;
};

/** Derive the next task from the temporary ballot so that Back, undoing a
 * vote, leaving a picker early and resuming an exercise all stay in sync. */
export function exercisePrompt(account: Account, context: PromptContext): ExerciseStep | undefined {
  const { experiment: id, openVotes, proxy, resolving, votes, error, abstentions } = account;
  const { path, question, show, example, start, targetReady = true, reported, navigate, nameOf } = context;
  const go = (label: string, href: string) => ({ label, onClick: () => navigate(href) });
  const tracing = path === "/liquid/trace" && !example;
  const traceHere = (href: string) => tracing && href === "/liquid/trace?question=" + question;
  const total = id === "fallback" || id === "newcomer" ? 2 : 3;
  const waiting = (current: number): ExerciseStep => ({
    current, total, pending: !error, instruction: error,
  });
  // An explicit decision suppresses the very chain these exercises need.
  // Offer the actual undo control even when there is no chain to focus.
  const skipped = id === "fallback" ? "q19" :
    id === "threshold" || id === "silent" || id === "newcomer" ? "q01" : null;
  if (skipped && (votes[skipped] || abstentions.includes(skipped))) {
    const ballot = "/liquid/votes/" + skipped;
    const undo = votes[skipped] ? "Clear vote" : "Undo abstention";
    return {
      current: 1, total,
      evidence: (votes[skipped] ? "You voted directly on " : "You abstained on ") +
        (skipped === "q19" ? "school meals." : "the tax freeze."),
      instruction: path === ballot ? [command("Select " + undo), " to restore your usual route."]
        : "This exercise follows a question you leave to others.",
      action: path === ballot ? undefined : go("Review vote", ballot),
    };
  }
  if (id === "silent" && (proxy || !account.delegations.some((d) => d.category === taxes))) {
    return restart(total, "Your original tax delegation is no longer active.");
  }
  if (reported && tracing) return reported;

  // Navigation, the live vote and its on-screen target may arrive separately.
  // Keep off-route recovery actions available if the reader went elsewhere.
  if (id === "fallback" || id === "threshold") {
    if (traceHere(start)) return waiting(1);
    return {
      current: 1, total, instruction: "Return to the exercise measure to compare vote routes.",
      action: go("Return to trace", start),
    };
  }
  if (id === "silent" || id === "newcomer") {
    const newcomer = id === "newcomer";
    const person = newcomer ? proxy : newDelegate(account);
    if (!person && newcomer) return {
      current: 1, total, instruction: ["Check why there’s no match score, then ", command("choose a personal proxy"), " by name."],
      action: go("Choose a proxy", proxyPicker),
    };
    if (!person) {
      const atProfile = path === start;
      if (atProfile && !targetReady) return waiting(1);
      return {
        current: atProfile ? 1 : 2, total,
        instruction: atProfile ? ["How often has your delegate voted on open questions compared with past ballots? ", command("Select Compare tax delegates"), " to look for a replacement."]
          : "Find a tax delegate who votes more often and usually agrees with you.",
        action: atProfile ? undefined : path === "/liquid/hub"
          ? go("Compare tax delegates", "/liquid/hub?compare=taxes") : go("Check activity", start),
      };
    }
    const receipt = openVotes?.find(({ question }) => question.id === "q01")?.result.receipt;
    if (!resolving && receipt && receipt.chain[1] !== person) {
      return restart(total, "The tax freeze no longer goes to " + nameOf(person) + " first.");
    }
    if (traceHere(taxTrace)) return waiting(total);
    return {
      current: total - 1, total,
      evidence: nameOf(person) + (newcomer ? " is your personal proxy." : " now covers taxes."),
      instruction: "Whose ballot counts on the senior property tax freeze?",
      action: go("Trace the tax vote", taxTrace),
    };
  }
  if (id !== "loop" && id !== "popular") return;
  const loop = id === "loop";
  const measure = loop ? "q60" : "q45";
  const entry = openVotes?.find(({ question }) => question.id === measure);
  const ballot = "/liquid/votes/" + measure;
  const voting = path === ballot;
  const atSource = loop ? traceHere(libraryTrace) : path === "/liquid/votes" && show === "received";
  if (!entry || resolving || error) return waiting(voting ? 2 : 1);
  const { inbox, receipt } = entry.result;
  const abstained = abstentions.includes(measure);
  if (loop && (!libraryPartner(account, entry) || (!abstained && !votes[measure] && !receipt?.loop))) {
    return restart(total, "You no longer have a two-way library delegation.");
  }
  if (!loop && !inbox.votes_for_others) {
    return restart(total, "No one is sending you the sick leave vote in this setup.");
  }
  if ((voting || (atSource && !abstained)) && !targetReady) return waiting(voting ? 2 : 1);
  if (votes[measure] && entry.result.inbox.answered) {
    if (atSource) return loop ? waiting(total) : {
      current: total, total, complete: true, evidence: ballotCount(entry),
      instruction: "Each person keeps one vote. All " + (inbox.votes_for_others + 1) +
        " now count as " + (votes[measure][0] === "yes" ? "Yes" : "No") + " on “" + entry.question.title + "”.",
    };
    return {
      current: 2, total, evidence: "You voted " + (votes[measure][0] === "yes" ? "Yes" : "No") + ".",
      instruction: loop ? "Follow the library vote again to see where the chain stops."
        : "Check how many people your ballot now covers.",
      action: go(loop ? "Trace your vote" : "See who you represent", start),
    };
  }
  if (voting) return {
    current: 2, total,
    evidence: abstained ? "You abstained on this measure." : loop
      ? "Until one of you votes, each of you falls back to your own district representative."
      : "The people relying on you will share your choice.",
    instruction: [command("Choose Yes or No"), " and ", command(abstained ? "select Update vote" : "select Cast vote"), "."],
  };
  if (!atSource) return {
    current: 1, total, instruction: loop ? "Find where the library vote comes back to you."
      : "Find the number of people relying on you for paid sick leave.",
    action: go(loop ? "See the loop" : "Voting for others", start),
  };
  return {
    current: 1, total,
    evidence: abstained ? "Abstaining stops your vote here, even before fallback."
      : !loop && receipt?.representative ? "The representative badge shows who covers your own vote." : undefined,
    instruction: abstained ? [command("Replace your abstention"), " with Yes or No."]
      : loop ? "You chose each other for libraries. Who covers you if neither votes?"
      : "Who is relying on you for “" + entry.question.title + "”?",
    action: go(loop ? "Vote on the library" : "Vote on sick leave", ballot + (loop ? "" : "?show=received")),
  };
}
