import type { MeasureTrace } from "@/types/delegation";

type Route = MeasureTrace["routing"];

/** Votes handed off include chains that never reached a ballot. The only
 * explicit abstention possible here is the viewer's, which bypasses routing. */
export function votesSent(voters: number, route: Route) {
  const retained = route.kept.reduce((total, row) => total + row.votes, 0);
  return voters - retained - (route.viewer?.abstained ? 1 : 0);
}

/** A trial has to exclude the original topic and be compared before resetting
 * can finish the exercise. A new cutoff needs its own comparison. */
export function thresholdStage(normal: number, current: number, score: number, reviewed?: number) {
  if (current === normal && reviewed !== undefined && reviewed > score) return "complete";
  if (current <= score) return "raise";
  return reviewed === current ? "reset" : "compare";
}
