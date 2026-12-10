/**
 * One resident's ballot on one question, traced the way the model resolves
 * it (prompts/demo-5-model.md, "Chains and loops"): their own vote first;
 * otherwise, on a topic they kept, their representative's; on a topic they
 * handed over, the first person along the chain of delegates who votes;
 * and if no one does, their representative's as the fallback. Shared by
 * the figure's server builder and its client stepper.
 */

export type FollowOutcome = "own" | "delegate" | "chain" | "fallback" | "kept" | "none";

export interface FollowExample {
  resident: number;
  /** The resident, then each delegate the vote passed through. */
  chain: number[];
  /** Whether each member of `chain` voted on the question. */
  voted: boolean[];
  /** Why a delegated chain stopped without a vote. */
  end: "voted" | "kept" | "loop" | null;
  /** On a loop, the member the last delegate passed the vote back to. */
  loopsTo: number | null;
  representative: number;
  representativeVoted: boolean;
  outcome: FollowOutcome;
  /** The ballot counted for the resident, or null for none. */
  ballot: "y" | "n" | null;
  /** What the resident would have chosen. */
  wants: "y" | "n";
}

export interface FollowInputs {
  casts: string[];
  /** Per resident, per topic: their delegate, or -1 where kept. */
  delegate: number[][];
  views: string[];
  representativeOf: (resident: number) => number;
}

/** Traces one resident's ballot on one question of the given topic. */
export function followVote(inputs: FollowInputs, resident: number, question: number, topic: number): FollowExample {
  const { casts, delegate, views } = inputs;
  const votes = (id: number) => casts[id][question] === "1";
  const choice = (id: number) => (views[id][question] === "y" ? "y" : "n");
  const representative = inputs.representativeOf(resident);
  const representativeVoted = votes(representative);
  const base = { resident, representative, representativeVoted, wants: choice(resident) } as const;
  const fallbackBallot = representativeVoted ? choice(representative) : null;

  if (votes(resident)) {
    return {
      ...base,
      chain: [resident],
      voted: [true],
      end: null,
      loopsTo: null,
      outcome: "own",
      ballot: choice(resident),
    };
  }
  const first = delegate[resident][topic];
  if (first < 0) {
    return {
      ...base,
      chain: [resident],
      voted: [false],
      end: null,
      loopsTo: null,
      outcome: representativeVoted ? "kept" : "none",
      ballot: fallbackBallot,
    };
  }
  const chain = [resident];
  let current = first;
  let end: FollowExample["end"] = "kept";
  let loopsTo: number | null = null;
  for (;;) {
    if (chain.includes(current)) {
      end = "loop";
      loopsTo = current;
      break;
    }
    chain.push(current);
    if (votes(current)) {
      end = "voted";
      break;
    }
    const next = delegate[current][topic];
    if (next < 0) {
      end = "kept";
      break;
    }
    current = next;
  }
  // The resident is first and, having got here, did not vote.
  const voted = chain.map((id, index) => index > 0 && votes(id));
  if (end === "voted") {
    return {
      ...base,
      chain,
      voted,
      end,
      loopsTo,
      outcome: chain.length > 2 ? "chain" : "delegate",
      ballot: choice(chain[chain.length - 1]),
    };
  }
  return {
    ...base,
    chain,
    voted,
    end,
    loopsTo,
    outcome: representativeVoted ? "fallback" : "none",
    ballot: fallbackBallot,
  };
}

/** Whose ballot counted, or -1, as the model's city file records it. */
export function deciderOf(example: FollowExample): number {
  switch (example.outcome) {
    case "own":
      return example.resident;
    case "delegate":
    case "chain":
      return example.chain[example.chain.length - 1];
    case "kept":
    case "fallback":
      return example.representative;
    case "none":
      return -1;
  }
}
