"use client";

import { createContext, useContext, useLayoutEffect, useState, type ReactNode, type Dispatch, type SetStateAction } from "react";
import { useAccount } from "./account-provider";
import type { ExerciseId, Lesson, LessonId } from "./training-lessons";

export const TrainingContext = createContext<{
  completed: ExerciseId[];
  finish: (id: ExerciseId) => void;
  start: (lesson: Lesson) => void;
  skip: () => void;
} | null>(null);

export type TrainingStep = {
  index: number;
  /** The data-training marker for a real control or region. Empty centers a card. */
  target: string;
  title: string;
  text: ReactNode;
  extra?: ReactNode;
  action?: { label: string; onClick: () => void };
  back?: () => void;
  mode?: "guide" | "hint" | "question" | "complete";
  interactive?: boolean;
};

type Registration = { lesson: LessonId; step: TrainingStep };
const Publish = createContext<Dispatch<SetStateAction<Registration | null>> | null>(null);

/** Keep the coach outside the changing screen and inside the same app frame.
 * Updating the registration only renders the coach, not the publishing screen. */
export function TrainingBridge({ children, active, coach }: {
  children: ReactNode;
  active: LessonId | null;
  coach: (step?: TrainingStep) => ReactNode;
}) {
  const [current, publish] = useState<Registration | null>(null);
  return (
    <Publish.Provider value={publish}>
      {children}
      {active && coach(current?.lesson === active ? current.step : undefined)}
    </Publish.Provider>
  );
}

/** Publish the current screen's actual data and callbacks after each render.
 * Only this instance can clear its registration when a sheet or page closes. */
export function useTrainingStep(lesson: LessonId, step: TrainingStep | null) {
  const publish = useContext(Publish);
  const { practice } = useAccount();
  useLayoutEffect(() => {
    if (!publish || practice !== lesson || !step) return;
    const entry = { lesson, step };
    publish(entry);
    return () => publish((current) => current === entry ? null : current);
  });
}
