import type { ExperimentId } from "./account-session";

export const lessons = [
  { id: "vote", steps: 5, title: "Vote for yourself", teaser: "Cast your own vote on a measure your delegate has already answered.", path: "/liquid/votes" },
  { id: "trace", steps: 7, title: "Trace a vote", teaser: "Follow a vote from a matching topic to the person whose ballot counts.", path: "/liquid/trace" },
  { id: "delegate", steps: 7, title: "Change a delegate", teaser: "Compare voting records and see how a new tax delegate would vote for you.", path: "/liquid/hub" },
  { id: "record", steps: 4, title: "Check your representation", teaser: "Find out who matched you most often on the questions you skipped.", path: "/liquid/representation" },
] as const;

export type Lesson = typeof lessons[number];
export type LessonId = Lesson["id"];

// Legacy tabs can resume override, frogs or compare. The introductions
// now cover them, so these are the only other cards on the training page.
export const additionalExercises = [
  "silent", "loop", "fallback", "newcomer", "popular", "threshold",
] as const satisfies readonly ExperimentId[];

const exerciseIds = [...lessons.map(({ id }) => id), ...additionalExercises];
export type ExerciseId = typeof exerciseIds[number];

export function readProgress(raw: string | null): ExerciseId[] | null {
  try {
    const saved = JSON.parse(raw ?? "null");
    if (Array.isArray(saved)) return exerciseIds.filter((id) => saved.includes(id));
  } catch { /* A damaged entry is treated as a first visit. */ }
  return null;
}

export function nextLesson(completed: ExerciseId[]) {
  return lessons.find(({ id }) => !completed.includes(id));
}

/** A hard navigation can recreate the layout. Resume only on the matching
 * exercise screen, never on a different deep link or filtered ballot. */
export function resumeLesson(id: string | null, path: string, search: string) {
  if (id === "vote" && path === "/liquid/votes/q01" && (!search || search === "?show=all")) return "vote";
  if (search) return undefined;
  return lessons.find((lesson) => lesson.id === id && lesson.path === path)?.id;
}
