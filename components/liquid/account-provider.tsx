"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  getCategoryJudgmentsAction,
  resolveBallotPaperAction,
  validateDelegationAction,
} from "@/actions/delegation-actions";
import type {
  CategoryHistoryRequest,
  CategoryJudgmentsResponse,
  DelegationBallotPaper,
  DelegationQuestion,
  DelegationPreset,
  DelegationScenario,
  QuestionResult,
  ResolveBallotPaperResponse,
  ValidateDelegationResponse,
} from "@/types/delegation";
import { resumeLesson, type LessonId } from "./training-lessons";
import type { Choice } from "./ballots";
import {
  editSession, EXPERIMENT_IDS, newSession, refreshStarterTaxes, restoreBallots, switchExperiment, switchPractice, type ExperimentId, type Saved,
} from "./account-session";
import { buildDirectory, categoryKey, type Directory } from "./people";

/** A delegation the service has accepted, with what it said about it. */
export type HeldDelegation = {
  category: string;
  delegate: string;
  /** Ids of broader categories this one sits inside. */
  inside: string[];
  /** Whether every open question has a recorded judgment for the category. */
  judged: boolean;
  /** Same-category path back to the viewer, even if a direct vote stops it. */
  chain?: string[] | null;
  /** Potential loops during review, unanswered loops once resolved. */
  warnings: ValidateDelegationResponse["warnings"];
};

/** What the service said about a delegation the viewer wants to make. */
export type DelegationCheck =
  | { status: "ok"; held: HeldDelegation; review: CategoryJudgmentsResponse }
  | { status: "rejected"; reason: string }
  | { status: "error"; message: string };

export const JEV_CREDITS_MESSAGE =
  "Sorry, I’ve run out of Jev API credits for this demo, so I can’t score this category right now. You can pick a recorded category or try again later.";

export function scoringError(review: CategoryJudgmentsResponse): string {
  if (review.limited) {
    return "Today’s scoring limit has been reached. Try a recorded category or come back tomorrow.";
  }
  if (!review.live) {
    return review.judgments.missing
      ? "Live scoring is off and this wording has no complete set of scores. Choose a recorded category."
      : "Live scoring is off and this category hasn’t been compared with all your other categories. Try a different wording.";
  }
  if (review.failures.some((failure) => /HTTP 402\b/.test(failure))) {
    return JEV_CREDITS_MESSAGE;
  }
  if (review.failures.some((failure) => /HTTP (401|403|429)\b/.test(failure))) {
    return "Jev declined the scoring request. Try a recorded category or try again later.";
  }
  const scored = review.scores.length - review.judgments.missing;
  return scored === review.scores.length
    ? "The question scores are saved. Try again to finish comparing your categories."
    : `Jev couldn’t finish this review. ${scored} of ${review.scores.length} scores are saved. Try again to check the remaining questions.`;
}

/** One question on an open ballot paper, with how it currently resolves. */
export type OpenVote = {
  paper: DelegationBallotPaper;
  question: DelegationQuestion;
  result: QuestionResult;
  viewerEligible: boolean;
};

type HistoryScope = CategoryHistoryRequest["scope"];

type Account = {
  scenario: DelegationScenario;
  directory: Directory;
  /** False until the browser's saved account has been read. */
  ready: boolean;
  /** Topic choices stay saved while the city tries the proxy arrangement. */
  proxy: string | null;
  setProxy: (person: string | null) => void;
  proxyLinks: Record<string, string> | null;
  delegations: HeldDelegation[];
  votes: Record<string, Choice>;
  /** Questions on which the viewer explicitly declined representation. */
  abstentions: string[];
  /** Every question on an open paper, soonest to close first; null while loading. */
  openVotes: OpenVote[] | null;
  resolving: boolean;
  error: string | null;
  /** Refresh history comparisons without resolving open ballots again. */
  historyRevision: Record<HistoryScope, number>;
  historyUpdated: (scope: HistoryScope) => void;
  /** Run the creation checks. `replacing` is the index of a delegation being edited. */
  check: (category: string, delegate: string, replacing?: number, allowLive?: boolean) => Promise<DelegationCheck>;
  add: (held: HeldDelegation) => void;
  replace: (index: number, held: HeldDelegation) => void;
  remove: (index: number) => void;
  /** What the viewer has done in this browser, most recent first. */
  log: LocalEvent[];
  /** A ballot overrides delegation, "abstain" opts out, and null restores normal routing. */
  vote: (questionId: string, choice: Choice | "abstain" | null) => void;
  /** Go back to the account the scenario starts with. */
  reset: () => void;
  /** The preset starting state in use, if any. */
  preset: DelegationPreset | null;
  practice: LessonId | null;
  setPractice: (lesson: LessonId | null) => void;
  experiment: ExperimentId | null;
  revision: number;
  startExperiment: (id: ExperimentId) => void;
  leaveExperiment: () => void;
  undoDelegation: (() => void) | null;
  /** A closed ballot paper as it was resolved; fetched once. */
  closedPaper: (paperId: string) => Promise<ResolveBallotPaperResponse | null>;
};

const AccountContext = createContext<Account | null>(null);

export function useAccount(): Account {
  const account = useContext(AccountContext);
  if (!account) throw new Error("useAccount needs an AccountProvider above it");
  return account;
}

/** One thing the viewer did in this browser. */
export type LocalEvent = {
  /** When, as an ISO timestamp. */
  at: string;
  kind: "undo" | "added" | "moved" | "renamed" | "removed" | "voted" | "withdrew" | "abstained" | "resumed" | "proxy";
  category?: string;
  /** The delegate after the change, and before it when it moved. */
  delegate?: string;
  before?: string;
  /** The category's earlier wording, when it was renamed. */
  was?: string;
  question?: string;
  choice?: Choice;
};

function startingDelegations(
  scenario: DelegationScenario,
  from: DelegationScenario["viewer_delegations"] = scenario.viewer_delegations
): HeldDelegation[] {
  const pool = new Map(scenario.categories.map((entry) => [categoryKey(entry.text), entry]));
  return from.map(({ category, delegate }) => ({
    category,
    delegate,
    inside: pool.get(categoryKey(category))?.inside ?? [],
    judged: true,
    warnings: [],
  }));
}

export function initialAccount(scenario: DelegationScenario, id?: ExperimentId): Saved {
  const presetId = id === "silent" ? "delegate-stops-voting"
    : id === "loop" ? "loop-back" : id === "newcomer" ? "never-voted" : null;
  const preset = scenario.presets.find((entry) => entry.id === presetId);
  const delegations = startingDelegations(scenario, preset?.delegations);
  if (id === "silent" && preset?.silent) {
    // On the senior property tax question this resident skips, then their
    // own tax delegate votes. The default housing questions end in fallback.
    const taxes = delegations.find((item) => item.category === "all things taxes");
    if (taxes) taxes.delegate = preset.silent;
  }
  return { delegations, proxy: null, votes: {}, abstentions: [], log: [], preset: preset?.id ?? null };
}

function readSaved(raw: unknown, directory: Directory): Saved | null {
  try {
    if (!raw) return null;
    const saved = raw as Partial<Saved>;
    if (!Array.isArray(saved.delegations) || typeof saved.votes !== "object") return null;
    if (saved.delegations.some((entry) => !entry || typeof entry.category !== "string" ||
      !directory.persons.has(entry.delegate))) return null;
    return {
      proxy: saved.proxy && saved.proxy !== directory.viewer && directory.persons.has(saved.proxy)
        ? saved.proxy : null,
      delegations: saved.delegations,
      votes: saved.votes ?? {},
      abstentions: Array.isArray(saved.abstentions) ? saved.abstentions : [],
      log: Array.isArray(saved.log) ? saved.log : [],
      preset: typeof saved.preset === "string" ? saved.preset : null,
    };
  } catch {
    return null; // storage blocked or the entry is damaged: start from the scenario
  }
}

/**
 * The viewer's account: their delegations and votes, kept in this browser,
 * and how every open question currently resolves. Closed ballot papers are
 * history and do not depend on anything here.
 */
export function AccountProvider({
  scenario,
  children,
}: {
  scenario: DelegationScenario;
  children: React.ReactNode;
}) {
  const directory = useMemo(() => buildDirectory(scenario), [scenario]);
  const storageKey = `liquid-account:${scenario.scenario}:${scenario.seed}`;
  const [ready, setReady] = useState(false);
  const [session, setSession] = useState(() => newSession(initialAccount(scenario)));
  const { main, trial, practice, revision } = session;
  const { data, undo } = practice ?? trial ?? main;
  const { delegations, proxy, votes, abstentions, log, preset: presetId } = data;
  const trialKey = storageKey + ":experiment";
  const practiceKey = storageKey + ":lesson";
  const lastSaved = useRef<Saved | null>(null);
  const restoredKey = useRef<string | null>(null);

  const preset = useMemo(
    () => scenario.presets.find((entry) => entry.id === presetId) ?? null,
    [scenario.presets, presetId]
  );

  const proxyLinks = useMemo(() => {
    if (!proxy) return null;
    const links = preset?.id === "never-voted" ? scenario.proxies_without_record : scenario.proxies;
    return { ...links, [scenario.viewer]: proxy };
  }, [proxy, preset, scenario]);

  useEffect(() => {
    // A refreshed layout can send new objects for the same city. Don't
    // replace an in-memory workspace or its undo history on navigation.
    if (restoredKey.current === storageKey) return;
    restoredKey.current = storageKey;
    let restored = newSession(initialAccount(scenario));
    try {
      const saved = readSaved(JSON.parse(window.localStorage.getItem(storageKey) ?? "null"), directory);
      if (saved) {
        lastSaved.current = saved;
        const updated = refreshStarterTaxes(saved, restored.main.data.delegations);
        restored = newSession(restoreBallots(updated, scenario.ballot_papers));
      } else {
        lastSaved.current = restored.main.data;
      }
    } catch { /* Storage may be disabled. */ }
    try {
      const active = JSON.parse(window.sessionStorage.getItem(trialKey) ?? "null");
      if (active && EXPERIMENT_IDS.includes(active.id)) {
        const saved = readSaved(active.data, directory);
        if (saved) restored = switchExperiment(restored, {
          id: active.id, data: restoreBallots(saved, scenario.ballot_papers),
        });
      }
    } catch { /* A damaged example never blocks the saved account. */ }
    try {
      const id = resumeLesson(sessionStorage.getItem(practiceKey), location.pathname, location.search);
      if (id) restored = switchPractice(restored, { id, data: initialAccount(scenario) });
    } catch { /* Practice still works without storage. */ }
    setSession(restored);
    setReady(true);
  }, [storageKey, trialKey, practiceKey, directory, scenario]);

  // Remember only which lesson to reopen on reload, never its practice votes.
  useEffect(() => {
    if (!ready) return;
    try {
      if (practice) sessionStorage.setItem(practiceKey, practice.id);
      else sessionStorage.removeItem(practiceKey);
    } catch { /* This lesson will end on reload. */ }
  }, [ready, practiceKey, practice]);

  // The normal account never changes while a temporary example is active.
  useEffect(() => {
    if (!ready || lastSaved.current === main.data) return;
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(main.data));
      lastSaved.current = main.data;
    } catch { /* Keep the in-memory version for this visit. */ }
  }, [ready, storageKey, main]);

  useEffect(() => {
    if (!ready) return;
    try {
      if (trial) window.sessionStorage.setItem(trialKey, JSON.stringify({ id: trial.id, data: trial.data }));
      else window.sessionStorage.removeItem(trialKey);
    } catch { /* Experiments can still run in memory. */ }
  }, [ready, trialKey, trial]);

  const openPapers = useMemo(
    () =>
      scenario.ballot_papers
        .filter((paper) => paper.status === "open")
        .sort((a, b) => a.closes_in_days - b.closes_in_days),
    [scenario.ballot_papers]
  );

  const [resolved, setResolved] = useState<{
    key: string;
    papers: ResolveBallotPaperResponse[];
  } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [historyRevision, setHistoryRevision] = useState({ record: 0, replay: 0 });
  const historyUpdated = useCallback((scope: HistoryScope) => {
    setHistoryRevision((prev) => ({ ...prev, [scope]: prev[scope] + 1 }));
  }, []);
  const [scoreRevision, setScoreRevision] = useState(0);
  const requestKey = JSON.stringify({ revision, delegations, proxy, votes, abstentions, preset: preset?.id ?? null, scoreRevision });

  // The shared server cache can expire independently of this browser's account.
  const visibleDelegations = useMemo(() => {
    if (proxy || resolved?.key !== requestKey) return delegations;
    const missing = new Set(resolved.papers.flatMap((paper) => paper.unjudged_categories.map(categoryKey)));
    // A vote, a more specific category or a new delegate can break a
    // potential loop. Only flag loops in the current receipts on the Hub.
    const loops = resolved.papers.flatMap((paper) =>
      paper.questions.flatMap(({ receipt, question_id, title }) =>
        receipt?.loop && receipt.category && !receipt.abstained
          ? [{ category: receipt.category, ballot_paper: paper.ballot_paper, question_id, title }]
          : []
      )
    );
    return delegations.map((held) => ({
      ...held,
      judged: !missing.has(categoryKey(held.category)),
      warnings: loops.filter((item) => categoryKey(item.category) === categoryKey(held.category)),
    }));
  }, [delegations, proxy, resolved, requestKey]);

  useEffect(() => {
    if (!ready) return;
    let stale = false;
    setError(null);
    const pairs = delegations.map(({ category, delegate }) => ({ category, delegate }));
    void Promise.all(
      openPapers.map((paper) => {
        const onPaper = new Set(paper.questions.map((question) => question.id));
        return resolveBallotPaperAction({
          ballot_paper: paper.id,
          viewer_delegations: proxy ? [] : pairs,
          viewer_proxy: proxy,
          viewer_votes: Object.fromEntries(
            Object.entries(votes).filter(([id]) => onPaper.has(id))
          ),
          viewer_abstentions: abstentions.filter((id) => onPaper.has(id)),
          threshold: scenario.threshold,
          tiebreak_seed: 0,
          preset: preset?.id ?? null,
        });
      })
    ).then((results) => {
      if (stale) return;
      const papers = results.flatMap((result) => (result.data ? [result.data] : []));
      if (papers.length === results.length) {
        setResolved({ key: requestKey, papers });
      } else {
        setError(results.find((result) => !result.isSuccess)?.message ?? "Could not resolve.");
      }
    }).catch(() => {
      if (!stale) setError("Couldn’t refresh the open votes. Reload the page to try again.");
    });
    return () => {
      stale = true;
    };
    // requestKey stands in for delegations, votes, abstentions and the preset.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, requestKey, openPapers, scenario.threshold]);

  const openVotes = useMemo(() => {
    if (!resolved) return null;
    const byPaper = new Map(resolved.papers.map((paper) => [paper.ballot_paper, paper]));
    return openPapers.flatMap((paper) => {
      const response = byPaper.get(paper.id);
      if (!response) return [];
      const results = new Map(response.questions.map((entry) => [entry.question_id, entry]));
      return paper.questions.flatMap((question) => {
        const result = results.get(question.id);
        return result
          ? [{ paper, question, result, viewerEligible: response.viewer_eligible }]
          : [];
      });
    });
  }, [resolved, openPapers]);

  const change = useCallback((
    edit: (current: Saved) => Partial<Saved>,
    events: Omit<LocalEvent, "at">[],
    action: "edit" | "undo" | "ballot" = "edit",
  ) => {
    const at = new Date().toISOString();
    const entries = events.map((event) => ({ ...event, at }));
    setSession((current) => editSession(current, revision, edit, entries, action));
  }, [revision]);

  const startExperiment = useCallback((id: ExperimentId) => {
    setResolved(null);
    setSession((current) => switchExperiment(current, { id, data: initialAccount(scenario, id) }));
  }, [scenario]);

  const check = useCallback<Account["check"]>(
    async (category, delegate, replacing, allowLive = false) => {
      const others = delegations.filter((_, index) => index !== replacing);
      const proposal = {
        viewer_delegations: others.map((held) => ({
          category: held.category,
          delegate: held.delegate,
        })),
        proposed: { category, delegate },
        threshold: scenario.threshold,
      };
      const checked = await validateDelegationAction(proposal);
      if (!checked.isSuccess || !checked.data) {
        return { status: "error", message: checked.message };
      }
      let result = checked.data;
      if (!result.accepted) {
        return {
          status: "rejected",
          reason: result.reason ?? "The delegation was refused.",
        };
      }
      // Validate before requesting paid work. Recorded categories can use
      // the same preview, even when the server is running offline.
      const judgments = await getCategoryJudgmentsAction({
        category: result.category.text,
        held: others.map((held) => held.category),
        allow_live: allowLive && scenario.live_judgments,
      });
      if (!judgments.isSuccess || !judgments.data) {
        return { status: "error", message: judgments.message };
      }
      const review = judgments.data;
      if (review.judgments.missing || review.nesting.missing) {
        return { status: "error", message: scoringError(review) };
      }
      if (review.judgments.fetched || review.nesting.fetched || !result.judged) {
        // Check for new loops and nesting after the model replies.
        const updated = await validateDelegationAction(proposal);
        if (!updated.isSuccess || !updated.data?.accepted) {
          return { status: "error", message: updated.data?.reason ?? updated.message };
        }
        result = updated.data;
      }
      if (!result.judged) {
        return {
          status: "error",
          message: "This wording has no recorded scores. Choose a recorded category to activate it. Your delegations are unchanged.",
        };
      }
      return {
        status: "ok",
        review,
        held: {
          category: result.category.text,
          delegate,
          inside: result.category.inside,
          judged: result.judged,
          chain: result.chain,
          warnings: result.warnings,
        },
      };
    },
    [delegations, scenario.threshold, scenario.live_judgments]
  );

  const closedCache = useRef(new Map<string, Promise<ResolveBallotPaperResponse | null>>());
  const closedPaper = useCallback<Account["closedPaper"]>(
    (paperId) => {
      const cached = closedCache.current.get(paperId);
      if (cached) return cached;
      const request = resolveBallotPaperAction({
        ballot_paper: paperId,
        viewer_delegations: [],
        viewer_votes: {},
        viewer_abstentions: [],
        threshold: scenario.threshold,
        tiebreak_seed: 0,
        preset: null,
      }).then((result) => result.data ?? null);
      closedCache.current.set(paperId, request);
      return request;
    },
    [scenario.threshold]
  );

  const setPractice = useCallback((id: LessonId | null) => {
    setResolved(null);
    setSession((current) => switchPractice(current, id ? { id, data: initialAccount(scenario) } : undefined));
  }, [scenario]);

  const account = useMemo<Account>(
    () => ({
      scenario,
      directory,
      ready,
      proxy,
      proxyLinks,
      setProxy: (person) => {
        if (person === proxy || person === directory.viewer || (person && !directory.persons.has(person))) return;
        change(() => ({ proxy: person }), [
          { kind: "proxy", before: proxy ?? undefined, delegate: person ?? undefined },
        ]);
      },
      delegations: visibleDelegations,
      votes,
      abstentions,
      openVotes,
      resolving: ready && resolved?.key !== requestKey && error === null,
      error,
      historyRevision,
      historyUpdated,
      check,
      log,
      undoDelegation: undo ? () => change(() => ({}), [{ kind: "undo" }], "undo") : null,
      add: (held) => {
        change(({ delegations }) => ({ delegations: [...delegations, held] }),
          [{ kind: "added", category: held.category, delegate: held.delegate }]);
      },
      replace: (index, held) => {
        const was = delegations[index];
        if (!was) return;
        if (was.category === held.category && was.delegate === held.delegate) {
          setScoreRevision((n) => n + 1);
          return;
        }
        const events: Omit<LocalEvent, "at">[] = [];
        if (was.delegate !== held.delegate) {
          events.push({ kind: "moved", category: held.category, delegate: held.delegate, before: was.delegate });
        }
        if (was.category !== held.category) {
          events.push({ kind: "renamed", category: held.category, was: was.category, delegate: held.delegate });
        }
        change(({ delegations }) => ({
          delegations: delegations.map((entry, pos) => pos === index ? held : entry),
        }), events);
      },
      remove: (index) => {
        const was = delegations[index];
        if (!was) return;
        change(({ delegations }) => ({ delegations: delegations.filter((_, pos) => pos !== index) }),
          [{ kind: "removed", category: was.category, before: was.delegate }]);
      },
      vote: (questionId, choice) => {
        const event: Omit<LocalEvent, "at"> = choice === "abstain"
          ? { kind: "abstained", question: questionId }
          : choice === null
            ? { kind: abstentions.includes(questionId) ? "resumed" : "withdrew", question: questionId }
            : { kind: "voted", question: questionId, choice };
        change((current) => {
          const others = current.abstentions.filter((id) => id !== questionId);
          const next = { ...current.votes };
          if (choice === null || choice === "abstain") delete next[questionId];
          else next[questionId] = choice;
          return { votes: next, abstentions: choice === "abstain" ? [...others, questionId] : others };
        }, [event], "ballot");
      },
      reset: () => {
        if (practice) return setPractice(practice.id);
        if (trial) return startExperiment(trial.id);
        setResolved(null);
        setSession((current) => ({ ...newSession(initialAccount(scenario)), revision: current.revision + 1 }));
      },
      preset,
      practice: practice?.id ?? null,
      setPractice,
      experiment: practice ? null : trial?.id ?? null,
      revision,
      startExperiment,
      leaveExperiment: () => {
        setResolved(null);
        setSession((current) => switchExperiment(current));
      },
      closedPaper,
    }),
    [scenario, directory, ready, delegations, visibleDelegations, proxy, proxyLinks, votes, abstentions, log, change, undo, trial, practice, setPractice, revision, startExperiment, openVotes, resolved, requestKey, error, historyRevision, historyUpdated, check, closedPaper, preset]
  );

  return <AccountContext.Provider value={account}>{children}</AccountContext.Provider>;
}
