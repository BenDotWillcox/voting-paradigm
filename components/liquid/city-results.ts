import type { CityQuestion } from "@/types/delegation";

export const SOURCES = ["direct", "delegate", "representative", "uncast"] as const;
export type Source = typeof SOURCES[number];

export const impactLabels = {
  changed: "Outcome changed vs. direct + rep",
  affected: "Any vote changed",
  switched: "Switched Yes / No",
  covered: "Newly counted",
  close: "Close results (≤5 votes)",
  directOnly: "Outcome changed vs. direct only",
  direct: "Voted directly",
  delegate: "Via delegate",
  representative: "Via district representative",
  uncast: "Uncast",
};
export type Impact = keyof typeof impactLabels;
export type CitySort = "newest" | "title" | "direct" | "baseline" | "liquid" | "margin" | "impact";

export function changedResult(q: CityQuestion) {
  return q.representative_winners.includes("yes") !== q.winners.includes("yes");
}

export function margin(q: CityQuestion) {
  return Math.abs(2 * q.liquid_yes - q.cast_delegated);
}

export function votesFor(q: CityQuestion, filter: Impact | null) {
  switch (filter) {
    case "direct": return q.cast_direct;
    case "delegate": return q.delegated_count;
    case "representative": return q.representative_count;
    case "uncast": return q.voters - q.cast_delegated;
    case "switched": return q.flipped_votes;
    case "covered": return q.newly_cast;
    default: return q.flipped_votes + q.newly_cast;
  }
}

function matches(q: CityQuestion, filter: Impact | null) {
  switch (filter) {
    case null: return true;
    case "changed": return changedResult(q);
    case "directOnly": return q.winner_changed;
    case "close": return margin(q) <= 5;
    default: return votesFor(q, filter) > 0;
  }
}

/** Count the opportunities to vote, including each district measure only
 * for residents to whom it was issued. Never average the rounded percentages. */
export function citySummary(questions: CityQuestion[]) {
  const counts = { direct: 0, delegate: 0, representative: 0, uncast: 0 };
  let issued = 0;
  let switched = 0;
  let newlyCast = 0;
  for (const q of questions) {
    issued += q.voters;
    switched += q.flipped_votes;
    newlyCast += q.newly_cast;
    for (const source of SOURCES) counts[source] += votesFor(q, source);
  }
  return { issued, counts, switched, newlyCast, affected: switched + newlyCast, changed: questions.filter(changedResult) };
}

export type CityQuery = {
  place: string;
  impact: Impact | null;
  search: string;
  sort: CitySort;
  descending: boolean;
};

export function cityMeasures(questions: CityQuestion[], query: CityQuery) {
  const { place, impact, search, sort, descending } = query;
  const term = search.trim().toLowerCase();
  const rows = questions.filter((q) => (!place || q.jurisdiction === place)
    && matches(q, impact) && q.title.toLowerCase().includes(term));
  const value = (q: CityQuestion) => {
    switch (sort) {
      case "newest": return q.closed_days_ago;
      case "margin": return margin(q);
      case "impact": return votesFor(q, impact);
      case "direct": return Number(q.direct_winners.includes("yes"));
      case "baseline": return Number(q.representative_winners.includes("yes"));
      case "liquid": return Number(q.winners.includes("yes"));
      case "title": return 0;
    }
  };
  // Stable ties keep the service's newest-first order.
  return rows.sort((a, b) => (descending ? -1 : 1)
    * (sort === "title" ? a.title.localeCompare(b.title) : value(a) - value(b)));
}

export function isSource(filter: Impact | null): filter is Source {
  return SOURCES.some((key) => key === filter);
}

/** A link can jump straight to a late measure without expanding every prior row. */
export function measurePage(size: number, selected: number, requested: number, batch: number) {
  const pageCount = Math.ceil(size / batch);
  const target = selected >= 0 ? Math.floor(selected / batch) : requested - 1;
  const page = Number.isSafeInteger(target) ? Math.max(0, Math.min(pageCount - 1, target)) : 0;
  return { start: page * batch, end: Math.min(size, (page + 1) * batch), page: page + 1 };
}
