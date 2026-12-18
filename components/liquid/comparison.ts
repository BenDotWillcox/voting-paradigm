import type { DelegateRecommendations, RecordMatch } from "@/types/delegation";

export type Metric = "estimate" | "direct" | "rate";
export type Candidate = { id: string; name: string; match?: RecordMatch | null };
export type CandidateSort = { by: "name" | Metric | "shared"; descending: boolean };
export type Selection = { id: string; slot: number };
export const MAX_ADDITIONS = 3;

/** The chart and table always use the same denominator for a given metric.
 * Zero shared ballots means no direct estimate, but a real 0% voting rate. */
export function metricValue(match: RecordMatch | undefined | null, metric: Metric) {
  if (!match?.votes) return null;
  if (metric === "estimate") return match.estimate;
  if (metric === "direct") return match.cast ? match.agreed / match.cast : null;
  return match.cast / match.votes;
}

/** Compare the records actually in view. A better match on shared questions
 * can still depend on just a few votes. Don't infer agreement from a skip. */
export function trainingComparison(current: Candidate, candidate: Candidate) {
  const { name, match } = candidate;
  const first = name.split(" ")[0];
  const other = current.name.split(" ")[0];
  const [subject, baseline] = first === other ? [name, current.name] : [first, other];
  if (!match?.votes) return `${subject} has no comparable record. You can still try this choice.`;
  if (!match.cast) return `${subject} skipped all ${match.votes} questions you answered. There’s no direct agreement to compare.`;
  const votes = (count: number) => count === 1 ? "1 shared vote" : count + " shared votes";
  const agreement = (record: RecordMatch) => Math.round(100 * record.agreed / record.cast);
  const rate = (record: RecordMatch) => Math.round(100 * record.cast / record.votes);
  const previous = current.match;
  if (!previous?.cast) return `${subject} matched you on ${agreement(match)}% of ${votes(match.cast)} and voted ${rate(match)}% of the time.`;

  const direct = agreement(match) - agreement(previous);
  const turnout = rate(match) - rate(previous);
  if (direct * turnout < 0) {
    return `${subject} agreed with you ${direct > 0 ? "more" : "less"} often than ${baseline} (${agreement(match)}% vs ${agreement(previous)}%) but voted ${turnout > 0 ? "more" : "less"} often (${rate(match)}% vs ${rate(previous)}%).`;
  }
  return `${subject} matched you on ${agreement(match)}% of ${votes(match.cast)}. ${baseline} matched you on ${agreement(previous)}% of ${votes(previous.cast)}.`;
}

/** Stable sort keeps the service's tie order. Missing observations always
 * come last, even in ascending order. Never sort on rounded percentages. */
export function sortCandidates(people: Candidate[], { by, descending }: CandidateSort) {
  const direction = descending ? -1 : 1;
  return [...people].sort((a, b) => {
    if (by === "name") return direction * a.name.localeCompare(b.name);
    const left = by === "shared" ? a.match?.cast : metricValue(a.match, by);
    const right = by === "shared" ? b.match?.cast : metricValue(b.match, by);
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    return direction * (left - right);
  });
}

/** Slot zero is the current choice. Closing one row must leave the other
 * people in their original colors, including after reordering the list. */
export function toggleCandidate(selected: Selection[], id: string): Selection[] {
  if (selected.some((row) => row.id === id)) return selected.filter((row) => row.id !== id);
  if (selected.length >= MAX_ADDITIONS) return selected;
  let slot = 1;
  while (selected.some((row) => row.slot === slot)) slot++;
  return [...selected, { id, slot }];
}

type Ballot = DelegateRecommendations["ballots"][number];

export type ComparisonSide = {
  vote: "yes" | "no" | null;
  source: "direct" | "representative" | "fallback" | "uncast" | "unknown";
};

export type ComparisonRow = Pick<Ballot, "question_id" | "title" | "summary" | "viewer"> & {
  before: ComparisonSide;
  after: ComparisonSide;
  change: "gained" | "lost" | "same" | "different" | "unknown";
};

/** Apply the recommendation rule to a pre-delegation ballot. Only a
 * candidate with a record can have a skipped vote covered by the district. */
function side(
  result: DelegateRecommendations,
  ballot: Ballot,
  key: "comparison" | "chosen",
): ComparisonSide {
  const match = result[key];
  if (!match) return { vote: null, source: "unknown" };
  const isRepresentative = match.person === result.elected;
  const vote = isRepresentative ? ballot.representative : ballot[key];
  if (vote) return { vote, source: isRepresentative ? "representative" : "direct" };
  if (ballot.representative) return { vote: ballot.representative, source: "fallback" };
  return { vote: null, source: "uncast" };
}

function changeInMatch(
  viewer: Ballot["viewer"],
  before: ComparisonSide,
  after: ComparisonSide,
): ComparisonRow["change"] {
  if (before.source === "unknown" || after.source === "unknown") return "unknown";
  if (before.vote === after.vote) return "same";
  if (after.vote === viewer) return "gained";
  if (before.vote === viewer) return "lost";
  // A contrary ballot and an uncast vote are both misses but different outcomes.
  return "different";
}

export function compareBallots(result: DelegateRecommendations): ComparisonRow[] {
  return result.ballots.map((ballot) => {
    const { question_id, title, summary, viewer } = ballot;
    const before = side(result, ballot, "comparison");
    const after = side(result, ballot, "chosen");
    return { question_id, title, summary, viewer, before, after, change: changeInMatch(viewer, before, after) };
  });
}
