import type { HeldDelegation, LocalEvent } from "./account-provider";
import type { Choice } from "./ballots";
import type { PresetId } from "@/types/delegation";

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
  trial: (Workspace & { id: ExperimentId }) | null;
  revision: number;
};

export function newSession(data: Saved): Session {
  return { main: { data, undo: null }, trial: null, revision: 0 };
}

export function switchExperiment(session: Session, start?: { id: ExperimentId; data: Saved }): Session {
  return {
    main: session.main,
    trial: start ? { ...start, undo: null } : null,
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
  const { data, undo } = session.trial ?? session.main;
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
  return session.trial
    ? { ...session, trial: { id: session.trial.id, ...next } }
    : { ...session, main: next };
}
