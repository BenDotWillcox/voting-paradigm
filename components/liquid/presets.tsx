"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight, ArrowUpRight, BookOpen, CheckCheck, CornerDownRight, FlaskConical, GitCompare,
  Landmark, Leaf, RotateCcw, SlidersHorizontal, UserRoundSearch, Users, Vote,
} from "lucide-react";
import { useAccount } from "./account-provider";
import { EXPERIMENT_IDS, type ExperimentId } from "./account-session";
import { AppLink } from "./app-link";
import { personName } from "./people";

type Guide = {
  title: string;
  teaser: string;
  instruction: string;
  href: string;
  section: string;
  icon: typeof Vote;
  question?: string;
};

// Only the silent, library and newcomer examples need a change to the city.
// The other examples use the real routing, voting and comparison screens.
const guides: Record<ExperimentId, Guide> = {
  override: {
    title: "Vote for yourself",
    teaser: "Take back a single vote without losing a delegate.",
    instruction: "Your tax delegate voted Yes. Choose No, then select “Cast vote” to override that choice for this question alone.",
    href: "/liquid/votes/q01", question: "q01", section: "opening", icon: Vote,
  },
  compare: {
    title: "One proxy or several delegates?",
    teaser: "Compare three ways to cover the same skipped questions.",
    instruction: "Compare agreement with your simulated choices. Open a question where the arrangements differed to see who made each choice.",
    href: "/liquid/representation", section: "splitting", icon: GitCompare,
  },
  silent: {
    title: "Your delegate stops voting",
    teaser: "See who steps in when the first person skips a question.",
    instruction: "Follow the tax vote to the first person who cast a ballot. Open the question and vote to shorten the chain.",
    href: "/liquid/trace?question=q01", question: "q01", section: "chains", icon: CornerDownRight,
  },
  loop: {
    title: "You choose each other",
    teaser: "Break a two-person loop on the new library site.",
    instruction: "Choose a site, then select “Cast vote” to vote for both of you. Clear your vote to restore the loop.",
    href: "/liquid/votes/q60", question: "q60", section: "chains", icon: BookOpen,
  },
  fallback: {
    title: "Nobody in the chain votes",
    teaser: "Find which district covers an unanswered school vote.",
    instruction: "Follow the school breakfast vote to the end of the chain. Find your district representative, then expand “Compare fallback rules” below.",
    href: "/liquid/trace?question=q19", question: "q19", section: "chains", icon: Landmark,
  },
  frogs: {
    title: "Protect the tree frogs",
    teaser: "Can a more specific category win with a lower score?",
    instruction: "Compare the two matching categories. Raise the threshold to 0.85 and see which delegate gets the habitat grant instead.",
    href: "/liquid/trace?question=q10", question: "q10", section: "router", icon: Leaf,
  },
  newcomer: {
    title: "You’ve never voted",
    teaser: "Try to find a good match with no voting history.",
    instruction: "Choose a personal proxy in the Hub. With no past votes to compare, you can search by name or leave the decision with your representative.",
    href: "/liquid/hub", section: "choosing", icon: UserRoundSearch,
  },
  popular: {
    title: "Become a popular delegate",
    teaser: "Cast one ballot on behalf of several residents.",
    instruction: "Cast a ballot on paid sick leave. Return to My Ballot to see how many people your vote covers.",
    href: "/liquid/votes/q45", question: "q45", section: "costs", icon: Users,
  },
  threshold: {
    title: "Change the routing threshold",
    teaser: "See what happens when a topic has to be a closer match.",
    instruction: "Raise the threshold above 0.82. Compare the route of your tax vote and the share delegated across the city, then restore the ballot threshold.",
    href: "/liquid/trace?question=q01", question: "q01", section: "router", icon: SlidersHorizontal,
  },
};

function useGuide() {
  const router = useRouter();
  const { startExperiment, leaveExperiment } = useAccount();
  return {
    start(id: ExperimentId) {
      startExperiment(id);
      router.push(guides[id].href, { scroll: false });
    },
    exit() {
      leaveExperiment();
      router.push("/liquid/votes", { scroll: false });
    },
  };
}

export function Experiments() {
  const { ready, experiment } = useAccount();
  const { start } = useGuide();
  return (
    <div className="@container space-y-6">
      <header className="max-w-2xl space-y-2">
        <p className="liquid-label liquid-label-rule">From the essay</p>
        <h2>Try an experiment</h2>
        <p className="text-sm leading-relaxed text-story-ink-2">
          Each example opens a temporary account in this tab. Change a vote or a delegate,
          then return to your setup with your own choices intact.
          {experiment && " Starting another example replaces the current experiment."}
        </p>
      </header>
      <ol className="grid gap-3 @min-[32rem]:grid-cols-2 @min-[48rem]:grid-cols-3">
        {EXPERIMENT_IDS.map((id, index) => {
          const { title, teaser, icon: Icon } = guides[id];
          return (
            <li key={id}>
              <button
                type="button"
                disabled={!ready}
                onClick={() => start(id)}
                className="liquid-panel group flex h-full w-full flex-col gap-3 p-4 text-left transition-colors hover:border-story-accent hover:bg-accent/50 disabled:opacity-60 @min-[32rem]:p-5"
              >
                <span className="flex w-full items-center justify-between">
                  <span className="flex size-9 items-center justify-center rounded-full bg-[var(--ice)]/45 text-story-accent">
                    <Icon className="size-[1.125rem]" aria-hidden />
                  </span>
                  <span className="liquid-label">{String(index + 1).padStart(2, "0")}</span>
                </span>
                <span className="font-story-serif text-[1.375rem] leading-tight font-medium tracking-tight">{title}</span>
                <span className="flex-1 text-sm leading-relaxed text-muted-foreground">{teaser}</span>
                <span className="inline-flex items-center gap-2 text-sm font-medium text-story-accent">
                  {experiment === id ? "Restart" : "Try it"}
                  <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-1" aria-hidden />
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
        These examples use recorded scores. If you ask Jev to check new wording, the server can keep that wording and its scores after you leave the experiment.
      </p>
    </div>
  );
}

/** Guidance stays with the temporary account across page changes. */
export function ExperimentBanner() {
  const { experiment, preset, directory, openVotes, resolving, votes, proxy, abstentions, error } = useAccount();
  const pathname = usePathname();
  const params = useSearchParams();
  const { start, exit } = useGuide();
  if (!experiment) return null;
  const guide = guides[experiment];
  const question = guide.question;
  const current = openVotes?.find((entry) => entry.question.id === question);
  const atExample = pathname === guide.href.split("?")[0] &&
    (pathname !== "/liquid/trace" || params.get("question") === question);
  const voted = !!question && !!votes[question] && !resolving && !error && !!current?.result.inbox.answered;
  const received = current?.result.inbox.votes_for_others ?? 0;
  const result = question && abstentions.includes(question)
    ? "You abstained. Undo the abstention on this question to restore your usual route."
    : voted
    ? received > 0
      ? `Your ballot decides your vote and ${received === 1 ? "one other vote" : received + " other votes"}. Clear it to see where those votes go.`
      : "Your own ballot now comes first. Clear it to see who would decide if you skipped this question."
    : experiment === "newcomer" && proxy
      ? `You chose ${personName(directory, proxy)} without a voting record. Check My Ballot to see how your votes changed.`
      : null;
  return (
    <aside aria-label="Experiment" className="mb-5 space-y-2 rounded-lg border border-story-axis/60 bg-[var(--sky)]/30 px-4 py-3 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <FlaskConical className="size-4 text-story-accent" aria-hidden />
          <span className="liquid-label">Experiment</span>
          <strong className="font-semibold">{guide.title}</strong>
        </span>
        <button type="button" className="rounded-md bg-story-ink px-3 py-1.5 text-xs font-medium text-white hover:bg-story-accent" onClick={exit}>
          Return to my setup
        </button>
      </div>
      <p aria-live="polite" className="max-w-3xl leading-relaxed text-story-ink-2">
        {result ? <><CheckCheck className="mr-1 inline size-4 text-liquid-success" aria-hidden /> {result}</> : <>
          {experiment === "silent" && preset?.silent && `${personName(directory, preset.silent)} has stopped voting. `}
          {experiment === "loop" && preset?.loop && `You and ${personName(directory, preset.loop.loop[1])} chose each other for public libraries. `}
          {experiment === "popular" && received > 0 && `${received} other votes have reached you. `}
          {guide.instruction}
        </>}
      </p>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs font-medium text-story-accent [&>*]:inline-flex [&>*]:items-center [&>*]:gap-1 [&>*]:py-1 [&>*:hover]:underline">
        {!atExample && <AppLink href={guide.href}>Open example <ArrowRight className="size-3" aria-hidden /></AppLink>}
        <button type="button" onClick={() => start(experiment)}><RotateCcw className="size-3" aria-hidden /> Restart</button>
        <AppLink href="/liquid/experiments">All experiments</AppLink>
        <Link href={`/liquid#${guide.section}`}>In the essay <ArrowUpRight className="size-3.5" aria-hidden /></Link>
      </div>
    </aside>
  );
}
