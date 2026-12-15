import type { DelegateRecommendations } from "@/types/delegation";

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
