"use client";

import { createContext, useContext, useLayoutEffect, useState, type Dispatch, type ReactNode, type SetStateAction } from "react";
import { useAccount } from "./account-provider";
import type { ExperimentId } from "./account-session";

export type ExerciseStep = {
  current: number;
  total: number;
  evidence?: string;
  instruction: ReactNode;
  pending?: boolean;
  complete?: boolean;
  action?: { label: string; onClick: () => void };
};

type Registration = { exercise: ExperimentId; step: ExerciseStep };
const Publish = createContext<Dispatch<SetStateAction<Registration | null>> | null>(null);
const Current = createContext<Registration | null>(null);

// Screens publish their live state to the guide without subscribing to it.
// The guide can invoke the same controls as the page beneath it.
export function ExerciseProvider({ children }: { children: ReactNode }) {
  const [current, publish] = useState<Registration | null>(null);
  return (
    <Publish.Provider value={publish}>
      <Current.Provider value={current}>{children}</Current.Provider>
    </Publish.Provider>
  );
}

export function useCurrentExercise() {
  const { experiment } = useAccount();
  const current = useContext(Current);
  return current?.exercise === experiment ? current?.step : undefined;
}

export function useExerciseStep(exercise: ExperimentId | null, step: ExerciseStep | null) {
  const publish = useContext(Publish);
  const { experiment } = useAccount();
  useLayoutEffect(() => {
    if (!publish || !exercise || experiment !== exercise || !step) return;
    const entry = { exercise, step };
    publish(entry);
    return () => publish((current) => current === entry ? null : current);
  });
}
