"use client";

import { useEffect, useLayoutEffect, useState } from "react";
import { ArrowLeft, ArrowRight, CheckCircle2, GraduationCap, Lightbulb, X } from "lucide-react";
import { useAccount } from "./account-provider";
import { lessons, type Lesson } from "./training-lessons";
import type { TrainingStep } from "./training-bridge";
import { promptKey, promptLines } from "./training-copy";
import { useLessonStep } from "./training-steps";
import { Spotlight } from "./training-spotlight";
import { TrainingPopup, TrainingWait } from "./training-popup";

/** Geometry and visibility live in the DOM. Instructions and outcomes come
 * from the actual screen state, including when a person takes another path. */
function useTarget(host: HTMLElement, marker?: string) {
  const [view, setView] = useState<{ root: HTMLElement; target: HTMLElement | null }>({ root: host, target: null });
  useLayoutEffect(() => {
    const read = () => {
      // A route preview also uses role="dialog", but leaves the underlying lesson active.
      const root = host.querySelector<HTMLElement>('[data-training-panel][data-state="open"]') ?? host;
      const find = (id: string) => Array.from(root.querySelectorAll<HTMLElement>('[data-training="' + CSS.escape(id) + '"]'))
        .find((element) => element.getClientRects().length && getComputedStyle(element).visibility !== "hidden");
      const target = marker ? find(marker) ?? (marker.startsWith("/") ? find("menu") : null) ?? null : null;
      setView((last) => last.root === root && last.target === target ? last : { root, target });
    };
    read();
    const observer = new MutationObserver(read);
    observer.observe(host, { subtree: true, childList: true, attributes: true,
      attributeFilter: ["data-training", "data-state", "hidden", "aria-expanded"] });
    const resize = new ResizeObserver(read);
    resize.observe(host);
    return () => { observer.disconnect(); resize.disconnect(); };
  }, [host, marker]);
  return view;
}

type Props = {
  host: HTMLElement;
  lesson: Lesson;
  path: string;
  screen?: TrainingStep;
  finish: () => void;
  start: (lesson: Lesson) => void;
  exercises: () => void;
  skip: () => void;
};

const link = "inline-flex min-h-8 items-center gap-1 rounded text-xs font-semibold hover:underline";
const primary = "inline-flex min-h-9 items-center justify-center gap-2 rounded-md bg-primary px-3 text-[0.8125rem] font-semibold text-primary-foreground hover:opacity-90";

export function TrainingCoach({ host, lesson, path, screen, finish, start, exercises, skip }: Props) {
  const { error } = useAccount();
  const step = useLessonStep(lesson, path, screen);
  const { root, target } = useTarget(host, step?.target);
  const [hint, setHint] = useState<string>();
  const complete = step?.mode === "complete";
  const menu = target?.dataset.training === "menu";
  const showing = !!target && hint === target.dataset.training;
  const index = lessons.indexOf(lesson) + 1;
  const openMenu = host.querySelector<HTMLButtonElement>('[data-training="menu"][aria-expanded="true"]');
  const close = root.querySelector<HTMLButtonElement>("[data-training-close]");

  useEffect(() => { if (complete) finish(); }, [finish, complete]);
  useEffect(() => { setHint(undefined); }, [step?.target, menu]);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented || root !== host || openMenu ||
        host.querySelector('[role="dialog"][data-state="open"]')) return;
      if (showing) setHint(undefined);
      else exercises();
    };
    host.addEventListener("keydown", escape);
    return () => host.removeEventListener("keydown", escape);
  }, [exercises, host, root, openMenu, showing]);

  const back = step?.back ?? (openMenu ? () => openMenu.click() :
    close ? () => close.click() : step && step.index > 1 && !complete ? () => start(lesson) : undefined);
  const label = <>Training {index}/{lessons.length}{step && <> · Step {step.index} of {lesson.steps}</>}</>;
  const progress = (
    <p className="mr-auto inline-flex items-center gap-1.5 font-mono text-[0.65625rem] font-medium uppercase tracking-[0.035em] tabular-nums">
      <GraduationCap aria-hidden className="size-4" /> {label}
    </p>
  );
  const exits = (
    <>
      {back && <button type="button" className={link} onClick={back}>
        <ArrowLeft className="size-3" aria-hidden /> Back
      </button>}
      {!complete && <button type="button" className={link} onClick={exercises}>All exercises</button>}
      {!complete && <button type="button" className={link} onClick={skip} aria-label="Skip training">
        <span>Skip<span className="@max-[23rem]/prompt:hidden"> training</span></span>
      </button>}
    </>
  );
  const text = menu ? <><strong>Open the menu</strong> to find {lesson.id === "vote" ? "My Ballot" : lesson.id === "trace"
    ? "Explore vote tracing" : lesson.id === "record" ? "My Representation" : "Delegation Hub"}.</> : step?.text;
  if (!step || (step.target && !target && !complete)) {
    if (!error) return <TrainingWait root={root} controls={exits} />;
    return (
      <TrainingPopup root={root} progress={label} title={lesson.title} controls={exits}>
        {promptLines(error)}
      </TrainingPopup>
    );
  }
  const question = step.mode === "question";
  if (question || (step.mode === "hint" && !showing)) {
    const help = !question && target && !target.matches(":disabled") && (
      <button type="button" className="inline-flex min-h-8 items-center gap-1 rounded-md bg-primary px-2 text-xs font-semibold text-primary-foreground hover:opacity-90" onClick={() => setHint(target.dataset.training)}>
        <Lightbulb aria-hidden className="hidden size-3.5 @min-[23rem]/prompt:block" /> Show me
      </button>
    );
    return (
      <TrainingPopup key={[step.index, step.target, promptKey(text)].join("/")}
        root={root} target={target} question={question}
        progress={label} title={step.title} action={help} controls={exits}>
        {promptLines(text)}
        {question && step.extra}
      </TrainingPopup>
    );
  }

  return (
    <Spotlight key={`${step.index}-${step.mode}-${step.target}`} root={root} target={target}
      interactive={!!step.interactive} header={<>
        {progress}
        {showing && <button type="button" onClick={() => setHint(undefined)} aria-label="Hide hint"
          className="-my-1.5 rounded-md p-1.5 text-story-ink-2 hover:bg-accent"><X className="size-4" aria-hidden /></button>}
      </>}>
      {complete && (
        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-liquid-success">
          <CheckCircle2 aria-hidden className="size-4" /> Exercise complete
        </p>
      )}
      <h3 className="mt-1 text-balance font-story-serif text-[1.3125rem] font-medium leading-tight tracking-tight">{step.title}</h3>
      <div className="my-1.5 text-pretty leading-snug text-story-ink-2">{promptLines(text)}</div>
      {step.extra && <div className="my-2">{step.extra}</div>}
      {complete ? (
        <button type="button" className={primary} onClick={exercises}>
          Finish exercise <ArrowRight aria-hidden className="size-4" />
        </button>
      ) : step.action && (
        <button type="button" className={primary} onClick={step.action.onClick}>
          {step.action.label} <ArrowRight aria-hidden className="size-4" />
        </button>
      )}
      {(!complete || back) && <div className="mt-2 flex flex-wrap items-center justify-between gap-x-2 border-t text-story-accent max-sm:justify-end max-sm:gap-x-4">
        {exits}
      </div>}
    </Spotlight>
  );
}
