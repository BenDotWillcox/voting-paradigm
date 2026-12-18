"use client";

import { useContext, useLayoutEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import {
  ArrowRight, ArrowUpRight, BookOpen, CornerDownRight, GitCompare,
  Landmark, Leaf, RotateCcw, SlidersHorizontal, UserRoundSearch, Users, Vote,
} from "lucide-react";
import { useAccount } from "./account-provider";
import type { ExperimentId } from "./account-session";
import { ExerciseCard, exerciseGrid } from "./exercise-card";
import { additionalExercises, lessons } from "./training-lessons";
import { TrainingContext } from "./training-bridge";
import { useCurrentExercise } from "./exercise-bridge";
import { personLabel, profileHref } from "./people";
import { exercisePrompt } from "./exercise-steps";
import { useAppWindow } from "./app-window";
import { TrainingPopup, TrainingWait } from "./training-popup";
import { promptKey, promptLines } from "./training-copy";

type Guide = {
  title: string;
  teaser: string;
  instruction?: React.ReactNode;
  href: string;
  section: string;
  icon: typeof Vote;
};

// Only the silent, library and newcomer examples need a change to the city.
// The other examples use the real routing, voting and comparison screens.
const guides: Record<ExperimentId, Guide> = {
  override: {
    title: "Vote for yourself",
    teaser: "Take back a single vote without losing a delegate.",
    instruction: <>Your tax delegate voted Yes. <strong>Choose No</strong>, then <strong>select Cast vote</strong> to override that choice for this question alone.</>,
    href: "/liquid/votes/q01", section: "opening", icon: Vote,
  },
  compare: {
    title: "One proxy or several delegates?",
    teaser: "Compare three ways to cover the same skipped questions.",
    instruction: <>Compare agreement and voting coverage. <strong>Select a bar segment</strong> to see who voted for you, then <strong>try another proxy</strong> without saving.</>,
    href: "/liquid/representation", section: "splitting", icon: GitCompare,
  },
  silent: {
    title: "Your delegate stops voting",
    teaser: "Compare open votes with a delegate’s track record, then find a replacement for taxes.",
    href: "/liquid/trace?question=q01", section: "chains", icon: CornerDownRight,
  },
  loop: {
    title: "You choose each other",
    teaser: "See who votes when you choose each other, then break the loop with your own ballot.",
    href: "/liquid/trace?question=q60", section: "chains", icon: BookOpen,
  },
  fallback: {
    title: "Nobody in the chain votes",
    teaser: "Compare citywide results with and without representative fallback.",
    href: "/liquid/trace?question=q19", section: "chains", icon: Landmark,
  },
  frogs: {
    title: "Protect the tree frogs",
    teaser: "Can a more specific category win with a lower score?",
    instruction: <>Compare the two matching categories. <strong>Raise the threshold to 85%</strong> and see which delegate gets the habitat grant instead.</>,
    href: "/liquid/trace?question=q10", section: "router", icon: Leaf,
  },
  newcomer: {
    title: "Start without a voting record",
    teaser: "Choose a proxy without a match score, then check whose vote counts on a tax freeze.",
    href: "/liquid/hub?proxy=edit", section: "choosing", icon: UserRoundSearch,
  },
  popular: {
    title: "Become a popular delegate",
    teaser: "Find out who relies on you, then cast one ballot for several residents.",
    href: "/liquid/votes?show=received&at=q45", section: "costs", icon: Users,
  },
  threshold: {
    title: "Change the routing threshold",
    teaser: "Raise the cutoff and see who votes for you and how many votes delegates decide citywide.",
    href: "/liquid/trace?question=q01", section: "router", icon: SlidersHorizontal,
  },
};

function exerciseStart(id: ExperimentId, { scenario, directory }: ReturnType<typeof useAccount>) {
  if (id === "silent") {
    const delegate = scenario.presets.find((item) => item.id === "delegate-stops-voting")?.silent;
    if (delegate) return profileHref(directory, delegate);
  }
  return guides[id].href;
}

function useGuide() {
  const router = useRouter();
  const account = useAccount();
  const { startExperiment, leaveExperiment } = account;
  const progress = useContext(TrainingContext)!;
  return {
    start(id: ExperimentId) {
      startExperiment(id);
      router.push(exerciseStart(id, account), { scroll: false });
    },
    finish(id?: ExperimentId) {
      const exercise = additionalExercises.find((item) => item === id);
      if (exercise) progress.finish(exercise);
      leaveExperiment();
      router.push("/liquid/training#more-exercises", { scroll: false });
    },
    exit() {
      leaveExperiment();
      router.push("/liquid/votes", { scroll: false });
    },
  };
}

export function Experiments() {
  const { ready, experiment } = useAccount();
  const { completed } = useContext(TrainingContext)!;
  const { start } = useGuide();
  return (
    <>
      <p className="text-sm leading-snug text-story-ink-2">
        Start with a real question in the sample account and follow what changes.
        {experiment && " Starting another scenario replaces your current experiment."}
      </p>
      <ol className={exerciseGrid} start={lessons.length + 1}>
        {additionalExercises.map((id, index) => {
          const { title, teaser, icon } = guides[id];
          const done = completed.includes(id);
          return (
            <ExerciseCard key={id} number={lessons.length + index + 1} title={title} teaser={teaser} icon={icon}
              done={done} disabled={!ready} onStart={() => start(id)}
              action={experiment === id ? "Restart" : done ? "Try again" : "Try it"} />
          );
        })}
      </ol>
      <p className="max-w-2xl text-xs leading-relaxed text-muted-foreground">
        These examples use recorded scores. If you ask Jev to check new wording, the server can keep that wording and its scores after you leave the experiment.
      </p>
    </>
  );
}

/** Follow late-loading results without reacting to unrelated route badges.
 * A comparison sheet contains its own instructions and focus scope. */
function useExerciseTarget(host: HTMLElement | null, exercise: ExperimentId | null, path: string) {
  const [target, setTarget] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    if (!host || !exercise) return;
    const panel = host.querySelector<HTMLElement>('[aria-label="Account content"]');
    if (!panel) return;
    const sync = () => {
      const sheet = host.querySelector<HTMLElement>('[data-training-panel][data-state="open"]');
      const focus = (key: string) => panel.querySelector<HTMLElement>('[data-exercise-focus="' + key + '"]');
      setTarget(sheet ?? focus("fallback") ?? focus("threshold") ?? focus("chain") ??
        focus("popular") ?? panel.querySelector<HTMLElement>(
          '[aria-labelledby="open-delegate-activity"], article form:has(input[name=vote]), [aria-label="How you delegate"]'));
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(host, { childList: true, subtree: true, attributes: true,
      attributeFilter: ["data-exercise-focus", "data-state", "hidden"] });
    return () => observer.disconnect();
  }, [host, exercise, path]);
  return target;
}

export function ExerciseGuide() {
  const account = useAccount();
  const { experiment } = account;
  const { host } = useAppWindow();
  const path = usePathname();
  const params = useSearchParams();
  const router = useRouter();
  const reported = useCurrentExercise();
  const target = useExerciseTarget(host, experiment, path);
  const { start, finish, exit } = useGuide();
  // The account switches before the router leaves the exercise grid.
  if (!experiment || !host || path === "/liquid/training" || target?.hasAttribute("data-training-panel")) return null;
  const guide = guides[experiment];
  const href = exerciseStart(experiment, account);
  const navigate = (url: string) => router.push(url, { scroll: false });
  const step = exercisePrompt(account, {
    path, question: params.get("question"), show: params.get("show"), example: params.has("example"),
    start: href, targetReady: !!target?.isConnected, reported, navigate, nameOf: (id) => personLabel(account.directory, id),
  });
  const action = step?.action ?? (!step && path !== href.split("?")[0]
    ? { label: "Open example", onClick: () => navigate(href) } : undefined);
  const done = !step || step.complete;
  const controls = (
    <>
      {!done && <button className="min-h-8 hover:underline" type="button" onClick={() => finish()}>All exercises</button>}
      <button type="button" className="inline-flex min-h-8 items-center gap-1 hover:underline" onClick={() => start(experiment)}>
        <RotateCcw className="size-3" aria-hidden /> Restart
      </button>
      <button className="min-h-8 hover:underline" type="button" onClick={exit} aria-label="Return to my setup">Exit</button>
      <Link className="inline-flex min-h-8 items-center gap-1 hover:underline" href={`/liquid#${guide.section}`}>Essay <ArrowUpRight className="size-3" aria-hidden /></Link>
    </>
  );
  if (step?.pending) return <TrainingWait root={host} controls={controls} />;
  const instruction = step?.instruction ?? guide.instruction;
  return (
    <TrainingPopup root={host} target={target} title={guide.title} controls={controls}
      key={[account.revision, experiment, step?.current, done, promptKey(instruction), action?.label].join("/")}
      progress={<>Training{step && (done ? " · Complete" : ` · Step ${step.current} of ${step.total}`)}</>}
      action={(done || action) && (
        <button type="button"
          className="inline-flex min-h-9 items-center gap-2 rounded-md bg-primary px-3 text-[0.8125rem] font-semibold text-primary-foreground hover:opacity-90"
          onClick={action?.onClick ?? (() => finish(experiment))}>
          {action?.label ?? "Finish exercise"} <ArrowRight className="size-4" aria-hidden />
        </button>
      )}>
      {step?.evidence && <p>{promptLines(step.evidence)}</p>}
      <p className="font-medium">{promptLines(instruction)}</p>
    </TrainingPopup>
  );
}
