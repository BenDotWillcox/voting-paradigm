import type {
  DelegationQuestion,
  DelegationScenario,
  Scorecard,
  ScorecardRow,
} from "@/types/delegation";

export type Arrangement = ScorecardRow["arrangement"];
export type SetupKey = Arrangement | "preview";
export type Setup = {
  key: SetupKey;
  kind: Arrangement;
  label: string;
  short: string;
  row: ScorecardRow;
  person?: string;
};

export type PreviewChoice =
  | { kind: "proxy"; person: string }
  | { kind: "own"; person: string; category: string };

export const LABELS = {
  representative: "District representative",
  proxy: "Personal proxy",
  own: "Topic delegates",
};
const SHORT = { representative: "Rep", proxy: "Proxy", own: "Topics" };

type Topic = { category: string; delegate: string };

/** Only substitute the requested person. A paused topic stays paused. */
export function replayInputs(topics: Topic[], proxy: string | null, preview?: PreviewChoice | null) {
  return {
    delegations: topics.map(({ category, delegate }) => ({
      category,
      delegate: preview?.kind === "own" && preview.category === category ? preview.person : delegate,
    })),
    viewer_proxy: preview?.kind === "proxy" ? preview.person : proxy,
  };
}

export function canScore(key: Arrangement, data: Scorecard, proxy: string | null) {
  if (key === "own") return !data.unjudged_categories.length;
  // A named proxy can supply ballots even without an earlier voting record.
  if (key === "proxy") return !!proxy || !!data.proxy;
  return true;
}

/** Keep the saved arrangement first. A proxy suggestion is replaceable, but
 * the user's chosen proxy and saved topics must survive every comparison. */
export function comparisonSetups(
  data: Scorecard,
  proxy: string | null,
  preview: PreviewChoice | null,
  proposal: Scorecard | null,
): Setup[] {
  const order: Arrangement[] = proxy ? ["proxy", "own", "representative"] : ["own", "proxy", "representative"];
  const setups: Setup[] = [];
  const candidate = preview && proposal && (preview.kind === "proxy" || !proposal.unjudged_categories.length)
    ? proposal.rows.find((row) => row.arrangement === preview.kind) : undefined;
  for (const key of order) {
    if (candidate?.arrangement === "proxy" && key === "proxy" && !proxy) continue;
    const row = data.rows.find((item) => item.arrangement === key);
    if (!row || !canScore(key, data, proxy)) continue;
    const person = key === "proxy" ? proxy ?? data.proxy?.person
      : key === "representative" ? data.election.elected : undefined;
    setups.push({ key, kind: key, label: LABELS[key], short: SHORT[key], row, person });
  }
  if (candidate && preview) {
    const kind = preview.kind;
    setups.splice(setups[0]?.key === order[0] ? 1 : 0, 0, {
      key: "preview", kind, row: candidate, short: "Preview",
      label: kind === "proxy" ? "New proxy" : "New topic setup",
      person: kind === "proxy" ? preview.person : undefined,
    });
  }
  return setups;
}

export type Outcome = Scorecard["replay"][number]["outcomes"]["own"];
export type VoteGroup = "direct" | "chain" | "representative" | "uncast" | "matched" | "differed";
export type SegmentFilter = `${SetupKey}:${VoteGroup}`;
export type ReplayFilter = "changed" | "same" | "all" | SegmentFilter | `${SetupKey}:all`;
export type ReplayRow = {
  id: string;
  question: DelegationQuestion;
  ownChoice: string[];
  outcomes: Outcome[];
  changed: boolean;
};

export function compareReplay(
  scenario: DelegationScenario,
  saved: Scorecard,
  preview: Scorecard | null,
  setups: Setup[]
): ReplayRow[] {
  const questions = new Map(
    scenario.ballot_papers.flatMap((paper) => paper.questions.map((q) => [q.id, q] as const))
  );
  const proposals = new Map(preview?.replay.map((entry) => [entry.question_id, entry]));
  const rows: ReplayRow[] = [];

  for (const entry of saved.replay) {
    const id = entry.question_id;
    const question = questions.get(id);
    if (!question) continue;

    const outcomes: Outcome[] = [];
    for (const { key, kind } of setups) {
      const source = key === "preview" ? proposals.get(id) : entry;
      const outcome = source?.outcomes[kind];
      if (!outcome) break;
      outcomes.push(outcome);
    }
    // Never shift columns or compare votes on different questions.
    if (outcomes.length !== setups.length) continue;
    rows.push({
      id,
      question,
      ownChoice: entry.own_choice,
      outcomes,
      // Compare Yes, No and uncast across visible setups. Your own vote is a reference.
      changed: outcomes.some(({ choice }) => choice?.[0] !== outcomes[0].choice?.[0]),
    });
  }
  return rows;
}

/** Each cast ballot belongs to one coverage segment and one agreement segment.
 * Uncast is shared by both bars, even if the representative was asked to vote. */
function voteGroups(setup: Setup, outcome: Outcome | undefined): VoteGroup[] {
  if (!outcome) return [];
  if (!outcome.choice?.length) return ["uncast"];
  // The path starts with the viewer, followed by their first choice.
  const source = setup.kind === "representative" || outcome.via_representative
    ? "representative" : (outcome.chain?.length ?? 0) > 2 ? "chain" : "direct";
  return [source, outcome.agrees ? "matched" : "differed"];
}

export function segmentCounts(
  rows: ReplayRow[],
  setups: Setup[],
  key: SetupKey
): Record<VoteGroup, number> {
  const counts = { direct: 0, chain: 0, representative: 0, uncast: 0, matched: 0, differed: 0 };
  const index = setups.findIndex((setup) => setup.key === key);
  if (index < 0) return counts;
  for (const row of rows) {
    for (const group of voteGroups(setups[index], row.outcomes[index])) counts[group]++;
  }
  return counts;
}

/** The selected comparison follows the setup. Coverage belongs to one bar only. */
export function filterForSetup(filter: ReplayFilter, key?: SetupKey): ReplayFilter {
  if (filter === "changed" || filter.endsWith(":differed")) return key ? `${key}:differed` : "changed";
  if (filter === "same" || filter.endsWith(":matched")) return key ? `${key}:matched` : "same";
  return key ? `${key}:all` : "all";
}

export function filterReplay(
  rows: ReplayRow[],
  setups: Setup[],
  filter: ReplayFilter
): ReplayRow[] {
  if (filter === "all") return rows;
  if (filter === "changed") return rows.filter((row) => row.changed);
  if (filter === "same") return rows.filter((row) => !row.changed);
  const [key, group] = filter.split(":");
  const index = setups.findIndex((setup) => setup.key === key);
  if (index < 0) return [];
  if (group === "all") return rows;
  return rows.filter((row) => voteGroups(setups[index], row.outcomes[index]).some((name) => name === group));
}
