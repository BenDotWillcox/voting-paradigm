/**
 * The routing rule (delegation/routing.py, `route`) for the essay's router
 * figure, run in the page so readers can choose their own categories:
 *
 *   1. Every category the voter holds is scored for the question.
 *   2. Categories below the threshold drop out; if none are left, the voter
 *      keeps the decision.
 *   3. With the narrower-category rule, a category gives way when a
 *      narrower category inside it also cleared.
 *   4. Of what remains, the highest score wins; an exact tie goes to the
 *      category that comes first in the voter's list.
 *
 * The figure's server side checks this against the evaluation's own routes
 * for all 544 voter cases before the page is built.
 */

export interface RouteResult {
  /** The category the question goes to, or null when the voter keeps it. */
  chosen: string | null;
  /** Held categories at or above the threshold, in list order. */
  cleared: string[];
  /** Cleared categories that gave way to a narrower one, in list order. */
  setAside: string[];
}

export function routeQuestion(
  keys: readonly string[],
  scoreOf: (key: string) => number,
  parentOf: (key: string) => string | null,
  threshold: number,
  narrowerRule: boolean
): RouteResult {
  const cleared = keys.filter((key) => scoreOf(key) >= threshold);
  if (cleared.length === 0) return { chosen: null, cleared, setAside: [] };
  const inside = (narrow: string, broad: string) => {
    for (let parent = parentOf(narrow); parent !== null; parent = parentOf(parent)) {
      if (parent === broad) return true;
    }
    return false;
  };
  const setAside = narrowerRule
    ? cleared.filter((broad) => cleared.some((other) => other !== broad && inside(other, broad)))
    : [];
  const remaining = cleared.filter((key) => !setAside.includes(key));
  let best = remaining[0];
  for (const key of remaining.slice(1)) {
    if (scoreOf(key) > scoreOf(best)) best = key;
  }
  return { chosen: best, cleared, setAside };
}
