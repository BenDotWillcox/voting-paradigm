import type { HeldDelegation, LocalEvent } from "./account-provider";
import type { LessonId } from "./training-lessons";
import type { Choice } from "./ballots";
import type { DelegationBallotPaper, PresetId } from "@/types/delegation";

/** Guided paths can reuse the same city without adding simulation presets. */
export const EXPERIMENT_IDS = [
  "override", "compare", "silent", "loop", "fallback", "frogs", "newcomer", "popular", "threshold",
] as const;
export type ExperimentId = typeof EXPERIMENT_IDS[number];

export type Saved = {
  proxy: string | null;
  delegations: HeldDelegation[];
  votes: Record<string, Choice>;
  abstentions: string[];
  log: LocalEvent[];
  preset: PresetId | null;
};

const LOG_LIMIT = 100;

/** The old rankings and sets of approved options have no equivalent on
 * the new Yes/No questions. Never infer an answer from a retired choice. */
export function restoreBallots(saved: Saved, papers: DelegationBallotPaper[]): Saved {
  const status = new Map(papers.flatMap((paper) =>
    paper.questions.map((question) => [question.id, paper.status] as const)
  ));
  const valid = (choice?: Choice) => Array.isArray(choice) && choice.length === 1 &&
    (choice[0] === "yes" || choice[0] === "no");
  const votes = Object.fromEntries(Object.entries(saved.votes).filter(([id, choice]) =>
    status.get(id) === "open" && valid(choice)
  ));
  const abstentions = saved.abstentions.filter((id) => status.get(id) === "open" && !votes[id]);
  // Keep activity for questions that have since closed.
  const log = saved.log.filter((event) => event && (!event.question || status.has(event.question)) &&
    (event.kind !== "voted" || valid(event.choice)));
  if (Object.keys(votes).length === Object.keys(saved.votes).length &&
    abstentions.length === saved.abstentions.length && log.length === saved.log.length) return saved;
  return { ...saved, votes, abstentions, log };
}

/** Replace only the former starter choice. A full log may have lost an
 * earlier edit, so leave ambiguous and explicitly chosen delegates alone. */
export function refreshStarterTaxes(saved: Saved, defaults: HeldDelegation[]): Saved {
  const category = "all things taxes";
  const starter = defaults.find((entry) => entry.category === category);
  if (!starter || starter.delegate === "out-16" || saved.preset ||
    saved.log.length >= LOG_LIMIT || saved.log.some((event) => event?.category === category || event?.was === category)) {
    return saved;
  }
  const old = saved.delegations.find((entry) => entry.category === category && entry.delegate === "out-16");
  if (!old) return saved;
  return { ...saved, delegations: saved.delegations.map((entry) => entry === old ? starter : entry) };
}

type Workspace = {
  data: Saved;
  undo: Pick<Saved, "delegations" | "proxy"> | null;
};

export type Session = {
  main: Workspace;
  practice: (Workspace & { id: LessonId }) | null;
  trial: (Workspace & { id: ExperimentId }) | null;
  revision: number;
};

export function newSession(data: Saved): Session {
  return { main: { data, undo: null }, trial: null, practice: null, revision: 0 };
}

export function switchExperiment(session: Session, start?: { id: ExperimentId; data: Saved }): Session {
  return {
    main: session.main,
    practice: null,
    trial: start ? { ...start, undo: null } : null,
    revision: session.revision + 1,
  };
}

/** Practice is never persisted. An experiment can be resumed after a lesson. */
export function switchPractice(session: Session, start?: { id: LessonId; data: Saved }): Session {
  return {
    ...session,
    practice: start ? { ...start, undo: null } : null,
    revision: session.revision + 1,
  };
}

/** Keep the normal account by reference while experimenting. Ignore delayed
 * responses from the previous workspace, including a just-restarted example. */
export function editSession(
  session: Session,
  revision: number,
  edit: (data: Saved) => Partial<Saved>,
  events: LocalEvent[],
  action: "edit" | "undo" | "ballot",
): Session {
  if (revision !== session.revision) return session;
  const { data, undo } = session.practice ?? session.trial ?? session.main;
  if (action === "undo" && !undo) return session;
  const next = {
    data: {
      ...data,
      ...(action === "undo" ? undo : edit(data)),
      log: [...events, ...data.log].slice(0, LOG_LIMIT),
    },
    undo: action === "ballot" ? undo : action === "undo" ? null
      : { delegations: data.delegations, proxy: data.proxy },
  };
  if (session.practice) return { ...session, practice: { id: session.practice.id, ...next } };
  return session.trial
    ? { ...session, trial: { id: session.trial.id, ...next } }
    : { ...session, main: next };
}
