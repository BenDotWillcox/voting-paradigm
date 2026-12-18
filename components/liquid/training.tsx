"use client";

import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { ArrowDown, ArrowRight, ChartNoAxesColumn, Route, UsersRound, Vote } from "lucide-react";
import { useAccount } from "./account-provider";
import { ExerciseCard, exerciseGrid } from "./exercise-card";
import { Experiments } from "./presets";
import { useAppWindow } from "./app-window";
import { lessons, nextLesson, readProgress, type ExerciseId, type Lesson, type LessonId } from "./training-lessons";
import { ExerciseProvider } from "./exercise-bridge";
import { TrainingBridge, TrainingContext } from "./training-bridge";
import { TrainingCoach } from "./training-coach";

const home = "/liquid/training";
const ballot = "/liquid/votes";
export function TrainingProvider({ children, closeMenu }: { children: React.ReactNode; closeMenu: () => void }) {
  const { ready, scenario, practice, setPractice, experiment, revision } = useAccount();
  const { host } = useAppWindow();
  const router = useRouter();
  const path = usePathname();
  const key = "liquid-training:v1:" + scenario.scenario + ":" + scenario.seed;
  const [completed, setCompleted] = useState<ExerciseId[] | null>(null);
  const active = lessons.find(({ id }) => id === practice);
  const previousPath = useRef(path);
  const pendingLesson = useRef<LessonId | null>(null);

  // Only intercept the essay's plain entry point. Bookmarks, filtered ballots
  // and a restored experiment should open exactly where the reader left them.
  useEffect(() => {
    if (!ready || completed !== null) return;
    let saved = null;
    try { saved = readProgress(localStorage.getItem(key)); } catch { /* Session only. */ }
    if (saved === null && path === ballot && !experiment && !practice && !location.search && !location.hash) {
      router.replace(home, { scroll: false });
      return;
    }
    setCompleted(saved ?? []);
  }, [ready, completed, path, experiment, practice, key, router]);

  // An empty array means the reader has seen the introduction, including if
  // they skipped every exercise. No practice choices are stored with it.
  useEffect(() => {
    if (completed && (path === home || completed.length)) {
      try {
        // Preserve any exercises completed in another open tab.
        const saved = readProgress(localStorage.getItem(key)) ?? [];
        const all = [...new Set([...saved, ...completed])];
        localStorage.setItem(key, JSON.stringify(all));
        if (all.length !== completed.length) setCompleted(all);
      } catch { /* Session only. */ }
    }
  }, [completed, key, path]);

  // Back from the first app screen restarts the navigation step on the grid.
  useLayoutEffect(() => {
    if (path === home && previousPath.current !== home) {
      if (pendingLesson.current || practice) setPractice(pendingLesson.current);
      pendingLesson.current = null;
    }
    previousPath.current = path;
  }, [path, practice, setPractice]);

  function start(lesson: Lesson) {
    closeMenu();
    if (path === home) setPractice(lesson.id);
    else {
      pendingLesson.current = lesson.id;
      router.replace(home, { scroll: false });
    }
  }

  function leave(destination: string) {
    pendingLesson.current = null;
    closeMenu();
    if (practice) setPractice(null);
    router.replace(destination, { scroll: false });
  }

  if (!completed) return <p role="status" className="p-5 text-sm text-story-ink-2">Opening your account…</p>;

  const skip = () => leave(ballot);
  const finish = (id: ExerciseId) => setCompleted((done) => !done || done.includes(id) ? done : [...done, id]);
  return (
    <TrainingContext.Provider value={{ completed, start, skip, finish }}>
      <TrainingBridge active={practice} coach={(step) => host && active && (
        <TrainingCoach key={revision} lesson={active} host={host} path={path} screen={step}
          finish={() => finish(active.id)}
          start={start}
          exercises={() => leave(home)} skip={skip} />
      )}>
        <ExerciseProvider>{children}</ExerciseProvider>
      </TrainingBridge>
    </TrainingContext.Provider>
  );
}

const icons = { vote: Vote, trace: Route, delegate: UsersRound, record: ChartNoAxesColumn };

export function TrainingHome() {
  const { completed, start, skip } = useContext(TrainingContext)!;
  const next = nextLesson(completed);
  const introCount = lessons.filter(({ id }) => completed.includes(id)).length;
  const more = useRef<HTMLHeadingElement>(null);

  function showMore() {
    const heading = more.current;
    const panel = heading?.closest('[aria-label="Account content"]');
    if (!panel || !heading) return;
    heading.focus({ preventScroll: true });
    panel.scrollTop += heading.getBoundingClientRect().top - panel.getBoundingClientRect().top - 20;
  }

  useEffect(() => {
    if (location.hash !== "#more-exercises") return;
    const frame = requestAnimationFrame(showMore);
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <section className="@container mx-auto max-w-5xl space-y-4" aria-labelledby="training-title">
      <header className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
          <h2 id="training-title">{next ? "Training" : "Introductory training complete"}</h2>
          <button type="button" onClick={skip} className="inline-flex min-h-9 items-center gap-1.5 text-sm font-semibold text-story-accent hover:underline">
            {next ? "Skip training" : "Explore the app"} <ArrowRight aria-hidden className="size-4" />
          </button>
        </div>
        <p className="max-w-3xl text-sm leading-snug text-story-ink-2">
          {next ? "Start anywhere. Each exercise uses a fresh sample ballot. Your saved votes and delegates stay the same."
            : "You’ve completed all four introductions. Try another scenario below or return to your ballot."}
        </p>
      </header>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="flex items-center gap-2.5 text-sm font-semibold">
          Introductory exercises
          <span className="text-xs font-medium tabular-nums text-liquid-success">{introCount} of {lessons.length} complete</span>
        </h3>
        <button type="button" onClick={showMore}
          className="inline-flex min-h-8 items-center gap-1.5 text-[0.8125rem] font-medium text-story-accent hover:underline">
          More exercises <ArrowDown aria-hidden className="size-3.5" />
        </button>
      </div>
      <ol className={exerciseGrid}>
        {lessons.map((lesson, index) => {
          const done = completed.includes(lesson.id);
          return (
            <ExerciseCard key={lesson.id} icon={icons[lesson.id]} number={index + 1} title={lesson.title}
              teaser={lesson.teaser} done={done} recommended={lesson === next}
              action={done ? "Try again" : "Start exercise"} onStart={() => start(lesson)} />
          );
        })}
      </ol>
      <section aria-labelledby="more-exercises" className="space-y-3 border-t border-story-rule pt-4">
        <h3 id="more-exercises" ref={more} tabIndex={-1} className="font-story-serif text-2xl font-medium tracking-tight">More exercises</h3>
        <Experiments />
      </section>
    </section>
  );
}
