import * as React from "react";

import { CityLive, type CityLiveLevel } from "@/components/liquid/essay/charts/city-live";
import { FollowVote, type FollowQuestion } from "@/components/liquid/essay/charts/follow-vote";
import { OneResidentChart, type ResidentProfile } from "@/components/liquid/essay/charts/one-resident";
import { EssayFigure } from "@/components/liquid/essay/essay-figure";
import { ARRANGEMENTS, formatLevel, formatValue, type ArrangementKey } from "@/lib/liquid/essay/arrangements";
import { cityLevel, topicLabel, type CityData } from "@/lib/liquid/essay/city-data";
import { ESSAY_FIGURES } from "@/lib/liquid/essay/figures";
import type { EssayNumbers } from "@/lib/liquid/essay/numbers-data";
import { deciderOf, followVote, type FollowExample, type FollowOutcome } from "@/lib/liquid/essay/follow-vote";

const DELEGATING = "liquid_representative_fallback";
const PROXY = "proxy_representative_fallback";

/** The median of a non-empty list. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor((sorted.length - 1) / 2)];
}

/** A fixed, seedless order for "another resident" that isn't the residents' numbering. */
function scramble(id: number): number {
  return Math.imul(id + 1, 2654435761) >>> 0;
}

/**
 * Figure 1: one resident and their three possible stand-ins (representative,
 * personal proxy, a delegate per topic), at the quoted level. Agreement is
 * the model's own on new questions (the perfect-information choice's), which
 * carries almost none of the scored questions' sampling noise; the table adds
 * the scored questions, which the choice of stand-in never saw. The pick is
 * checked against scripts/build_liquid_essay_numbers.py, which applies the
 * same rule for the numbers the essay quotes about this resident.
 */
export function OneResidentFigure({
  city,
  numbers,
  number,
}: {
  city: CityData;
  numbers: EssayNumbers;
  number: number;
}) {
  const level = cityLevel(city, city.quoted_level);
  const votes = level.votes;
  if (!votes) throw new Error("model-city.json: the quoted level has no vote-by-vote data");
  const delegateOf = votes.delegate[DELEGATING];
  if (!delegateOf) throw new Error(`model-city.json: no delegates for ${DELEGATING}`);
  const proxyOf = votes.proxy[PROXY];
  if (!proxyOf) throw new Error(`model-city.json: no personal proxies for ${PROXY}`);
  const expected = votes.agreement;

  const topics = city.topics.length;
  const questionsOf = Array.from({ length: topics }, (_, topic) =>
    city.question_topic.flatMap((t, question) => (t === topic ? [question] : []))
  );
  const perTopic = questionsOf[0].length;
  if (questionsOf.some((questions) => questions.length !== perTopic)) {
    throw new Error("model-city.json: topics have different numbers of scored questions");
  }
  const scored = (a: number, b: number, topic: number) =>
    questionsOf[topic].filter((question) => city.views[a][question] === city.views[b][question]).length;
  /** A share in thousandths as a fraction; null stays null. */
  const fraction = (value: number | null) => (value === null ? null : value / 1000);
  const required = (values: Array<number | null>, what: string) =>
    values.map((value) => {
      if (value === null) throw new Error(`model-city.json: missing agreement for ${what}`);
      return value / 1000;
    });

  const profiles: ResidentProfile[] = [];
  const scoredOf = new Map<number, { representative: number[]; proxy: number[] | null; delegate: Array<number | null> }>();
  for (let id = 0; id < city.district.length; id += 1) {
    const delegates = delegateOf[id];
    if (!delegates.some((delegate) => delegate >= 0)) continue;
    const representative = level.representatives[city.district[id]];
    const proxy = proxyOf[id] >= 0 ? proxyOf[id] : null;
    profiles.push({
      id,
      // The model's districts carry survey codes; the essay numbers them.
      district: `District ${city.district[id] + 1}`,
      representative,
      representativeAgree: required(expected.representative[id], `resident ${id}'s representative`),
      proxy,
      proxyAgree: proxy === null ? null : required(expected.proxy[id], `resident ${id}'s proxy`),
      delegate: delegates.map((delegate) => (delegate >= 0 ? delegate : null)),
      delegateAgree: expected.delegate[id].map(fraction),
    });
    scoredOf.set(id, {
      representative: Array.from({ length: topics }, (_, topic) => scored(id, representative, topic)),
      proxy: proxy === null ? null : Array.from({ length: topics }, (_, topic) => scored(id, proxy, topic)),
      delegate: delegates.map((delegate, topic) => (delegate >= 0 ? scored(id, delegate, topic) : null)),
    });
  }

  // The rule: the city's median case. Of the residents who choose both a
  // personal proxy and a delegate on at least one topic, the one nearest the
  // middle on all four of how well their representative fits them, how much
  // their proxy beats their representative, how their choice per topic
  // compares with their proxy (a kept topic counts the representative), and
  // how many past questions they voted on. Each is ranked (ties by resident
  // number); "nearest" is the largest distance from the middle rank, then the
  // sum, then the resident number. Sums of whole thousandths, as
  // scripts/build_liquid_essay_numbers.py computes them.
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const measured = profiles
    .filter((profile) => profile.proxy !== null)
    .map((profile) => {
      const id = profile.id;
      const representative = sum(expected.representative[id] as number[]);
      const proxy = sum(expected.proxy[id] as number[]);
      const split = sum(expected.delegate[id].map((value, topic) => value ?? (expected.representative[id][topic] as number)));
      return {
        profile,
        measures: [representative, proxy - representative, split - proxy, sum(votes.record[id])],
      };
    });
  if (measured.length === 0) throw new Error("model-city.json: no resident fits the figure's rule");
  const distances = new Map<number, number[]>(measured.map((m) => [m.profile.id, []]));
  for (let k = 0; k < 4; k += 1) {
    [...measured]
      .sort((a, b) => a.measures[k] - b.measures[k] || a.profile.id - b.profile.id)
      .forEach((m, rank) => distances.get(m.profile.id)?.push(Math.abs(2 * rank - (measured.length - 1))));
  }
  const nearness = (id: number) => {
    const d = distances.get(id) ?? [];
    return [Math.max(...d), sum(d), id];
  };
  const picked = [...measured]
    .map((m) => ({ profile: m.profile, key: nearness(m.profile.id) }))
    .sort((a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2])[0].profile;
  const distinct = (profile: ResidentProfile) => new Set(profile.delegate.filter((d) => d !== null)).size;
  const typical = median(profiles.map(distinct));
  if (picked.id !== numbers.city.featured.resident || typical !== numbers.city.one_or_many.different_people_median) {
    throw new Error(
      `Figure 1 picks resident ${picked.id}; essay-numbers.json features resident ${numbers.city.featured.resident}`
    );
  }
  const rest = profiles.filter((profile) => profile !== picked).sort((a, b) => scramble(a.id) - scramble(b.id));
  const pickedScored = scoredOf.get(picked.id);
  if (!pickedScored) throw new Error("model-city.json: the picked resident has no scored agreement");

  const percent = (value: number | null) => (value === null ? "—" : `${Math.round(value * 100)}%`);
  const total = perTopic * topics;
  const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;
  // A topic kept with the representative counts the representative.
  const perTopicChoice = picked.delegateAgree.map((value, topic) => value ?? picked.representativeAgree[topic]);
  const scoredChoice = pickedScored.delegate.map((count, topic) => count ?? pickedScored.representative[topic]);
  const scoredShare = (counts: number[] | null) => (counts === null ? null : mean(counts) / perTopic);
  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["one-resident"].caption} In the example city at {Math.round(Number(city.quoted_level) * 100)}%
          turnout, each stand-in chosen by record with the representative fallback. Agreement is measured on{" "}
          {city.agreement_questions.toLocaleString("en-US")} new questions per topic drawn from the model, as the
          perfect-information choice is, not on the city&apos;s {perTopic} scored questions per topic: on so few,
          much of the difference between topics is chance. The top row averages the eight topics; the data table
          adds the scored questions, which the choice of stand-in never saw. The first resident shown is the
          city&apos;s median case: of the {measured.length} who choose both a personal proxy and a delegate, the one
          nearest the middle on how well their representative fits them, how much their proxy beats their
          representative, how their delegates per topic compare with their proxy, and how much they have voted.
          &ldquo;Another resident&rdquo; steps through the other {rest.length} who delegate.
        </>
      }
      table={{
        caption: `Resident ${picked.id}: agreement on new questions and on the scored questions`,
        columns: [
          { key: "topic", label: "Topic" },
          { key: "representative", label: `Representative (resident ${picked.representative})`, numeric: true },
          {
            key: "proxy",
            label: picked.proxy === null ? "Personal proxy (none)" : `Personal proxy (resident ${picked.proxy})`,
            numeric: true,
          },
          { key: "delegate", label: "Delegate" },
          { key: "delegate_agree", label: "Delegate's agreement", numeric: true },
          { key: "scored_representative", label: `Scored: representative`, numeric: true },
          { key: "scored_proxy", label: "Scored: personal proxy", numeric: true },
          { key: "scored_delegate", label: "Scored: delegate", numeric: true },
        ],
        rows: [
          {
            topic: "All eight topics",
            representative: percent(mean(picked.representativeAgree)),
            proxy: percent(picked.proxyAgree ? mean(picked.proxyAgree) : null),
            delegate: "per topic",
            delegate_agree: percent(mean(perTopicChoice)),
            scored_representative: `${percent(scoredShare(pickedScored.representative))} of ${total}`,
            scored_proxy: pickedScored.proxy === null ? "—" : `${percent(scoredShare(pickedScored.proxy))} of ${total}`,
            scored_delegate: `${percent(scoredShare(scoredChoice))} of ${total}`,
          },
          ...city.topics.map((topic, index) => ({
            topic: topicLabel(topic),
            representative: percent(picked.representativeAgree[index]),
            proxy: percent(picked.proxyAgree ? picked.proxyAgree[index] : null),
            delegate: picked.delegate[index] === null ? "kept" : `Resident ${picked.delegate[index]}`,
            delegate_agree: percent(picked.delegateAgree[index]),
            scored_representative: `${pickedScored.representative[index]} of ${perTopic}`,
            scored_proxy: pickedScored.proxy === null ? "—" : `${pickedScored.proxy[index]} of ${perTopic}`,
            scored_delegate:
              pickedScored.delegate[index] === null ? "kept" : `${pickedScored.delegate[index]} of ${perTopic}`,
          })),
        ],
      }}
    >
      <OneResidentChart topics={city.topics.map(topicLabel)} questions={city.agreement_questions} residents={[picked, ...rest]} />
    </EssayFigure>
  );
}

/** The arrangements the city figure switches between, comparator first. */
const LIVE: ArrangementKey[] = [
  "representative_with_direct",
  PROXY,
  "liquid_representative_fallback",
  "liquid_abstention_fallback",
  "perfect_representative_fallback",
];

/** Figure 6: the example city, resident by resident, across the dial. */
export function CityLiveFigure({ city, number }: { city: CityData; number: number }) {
  const levelKeys = city.levels.filter((level) => level !== "everyone");
  const quoted = cityLevel(city, city.quoted_level);
  // Fixed positions: by district, then by voting rate at the quoted level.
  const order = city.district
    .map((district, id) => ({ id, district, rate: quoted.rate[id] }))
    .sort((a, b) => a.district - b.district || a.rate - b.rate || a.id - b.id);
  const ids = order.map((entry) => entry.id);
  const districts = city.district_names.map((_, district) => {
    const start = order.findIndex((entry) => entry.district === district);
    const count = order.filter((entry) => entry.district === district).length;
    return { name: `District ${district + 1}`, start, count };
  });
  const levels: CityLiveLevel[] = levelKeys.map((key) => {
    const data = cityLevel(city, key);
    const match: Record<string, number[]> = {};
    for (const arrangement of LIVE) {
      const values = data.arrangements[arrangement]?.match;
      if (!values) throw new Error(`model-city.json: level ${key} lacks ${arrangement}`);
      match[arrangement] = ids.map((id) => values[id]);
    }
    return {
      level: Number(key),
      rate: ids.map((id) => data.rate[id]),
      standIn: ids.map((id) => data.stand_in[id]),
      match,
    };
  });
  const fidelity = (level: CityLiveLevel, key: string) =>
    level.match[key].reduce((sum, value) => sum + value, 0) / level.standIn.reduce((sum, value) => sum + value, 0);

  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["city-live"].caption} {districts.length} districts of{" "}
          {Math.round(city.district.length / districts.length)} residents. A dot&apos;s colour is that
          resident&apos;s stand-in fidelity: of the questions they skip, the share where the ballot counted for them
          matches what they would have chosen.
        </>
      }
      table={{
        caption: "The example city's stand-in fidelity by turnout and arrangement",
        columns: [
          { key: "level", label: "Turnout" },
          ...LIVE.map((key) => ({ key, label: ARRANGEMENTS[key].label, numeric: true })),
        ],
        rows: levels.map((level) => {
          const row: Record<string, string> = { level: formatLevel(level.level) };
          for (const key of LIVE) row[key] = formatValue(fidelity(level, key), "percent");
          return row;
        }),
      }}
    >
      <CityLive
        ids={ids}
        districts={districts}
        arrangements={LIVE.map((key) => ({ key, label: ARRANGEMENTS[key].label }))}
        comparator="representative_with_direct"
        levels={levels}
        initialLevel={levelKeys.indexOf(city.quoted_level)}
        initialArrangement={PROXY}
      />
    </EssayFigure>
  );
}

/** The city file's letter for each outcome (scripts/build_liquid_model_city.py, HOW). */
const HOW_LETTER: Record<FollowOutcome, string> = {
  own: "o",
  delegate: "d",
  chain: "d",
  kept: "r",
  fallback: "f",
  none: "n",
};

const EXAMPLES_PER_OUTCOME = 12;

/**
 * Figure 4: one ballot at a time, at the quoted level under liquid
 * democracy with the representative fallback. Every traced ballot is
 * checked against the decider the model recorded.
 */
export function FollowVoteFigure({ city, number }: { city: CityData; number: number }) {
  const level = cityLevel(city, city.quoted_level);
  const votes = level.votes;
  if (!votes) throw new Error("model-city.json: the quoted level has no vote-by-vote data");
  const delegate = votes.delegate[DELEGATING];
  const decider = votes.decider[DELEGATING];
  const how = votes.how[DELEGATING];
  if (!delegate || !decider || !how) throw new Error(`model-city.json: no vote-by-vote data for ${DELEGATING}`);
  const inputs = {
    casts: votes.casts,
    delegate,
    views: city.views,
    representativeOf: (resident: number) => level.representatives[city.district[resident]],
  };
  const residents = city.district.length;

  const traces = new Map<number, FollowExample[]>();
  const trace = (question: number): FollowExample[] => {
    const cached = traces.get(question);
    if (cached) return cached;
    const topic = city.question_topic[question];
    const traced = Array.from({ length: residents }, (_, resident) => {
      const example = followVote(inputs, resident, question, topic);
      if (deciderOf(example) !== decider[resident][question] || HOW_LETTER[example.outcome] !== how[resident][question]) {
        throw new Error(`follow-vote: resident ${resident}, question ${question} disagrees with the model's record`);
      }
      return example;
    });
    traces.set(question, traced);
    return traced;
  };

  // For each topic, the scored question on which the most residents' votes
  // pass along a chain of two or more delegates; ties go to the first.
  const questions: FollowQuestion[] = city.topics.map((topic, topicIndex) => {
    let best = -1;
    let bestChains = -1;
    let bestTrace: FollowExample[] = [];
    city.question_topic.forEach((t, question) => {
      if (t !== topicIndex) return;
      const traced = trace(question);
      const chains = traced.filter((example) => example.outcome === "chain").length;
      if (chains > bestChains) {
        best = question;
        bestChains = chains;
        bestTrace = traced;
      }
    });
    const examples: FollowQuestion["examples"] = {};
    for (const outcome of ["own", "delegate", "chain", "fallback", "kept"] as FollowOutcome[]) {
      const pool = bestTrace
        .filter((example) => example.outcome === outcome)
        .sort(
          (a, b) =>
            (outcome === "chain" ? b.chain.length - a.chain.length : 0) || scramble(a.resident) - scramble(b.resident)
        )
        .slice(0, EXAMPLES_PER_OUTCOME);
      if (pool.length) examples[outcome] = pool;
    }
    return { question: best, topic: topicLabel(topic), examples };
  });

  const counts = questions.map((question) => {
    const traced = trace(question.question);
    const count = (outcome: FollowOutcome) => traced.filter((example) => example.outcome === outcome).length;
    return { question, count };
  });

  return (
    <EssayFigure
      number={number}
      caption={
        <>
          {ESSAY_FIGURES["follow-one-vote"].caption} The example city at{" "}
          {Math.round(Number(city.quoted_level) * 100)}% turnout under liquid democracy with the representative
          fallback. For each topic the figure uses the scored question on which the most residents&apos; votes pass
          along a chain of two or more delegates; every traced ballot agrees with the one the model recorded.
        </>
      }
      table={{
        caption: "How each resident's ballot arrived on the figure's questions",
        columns: [
          { key: "question", label: "Question" },
          { key: "own", label: "Own vote", numeric: true },
          { key: "delegate", label: "Delegate votes", numeric: true },
          { key: "chain", label: "Along a chain", numeric: true },
          { key: "fallback", label: "Fallback", numeric: true },
          { key: "kept", label: "Kept with representative", numeric: true },
          { key: "none", label: "No ballot", numeric: true },
        ],
        rows: counts.map(({ question, count }) => ({
          question: `${question.question + 1} (${question.topic})`,
          own: count("own"),
          delegate: count("delegate"),
          chain: count("chain"),
          fallback: count("fallback"),
          kept: count("kept"),
          none: count("none"),
        })),
      }}
    >
      <FollowVote questions={questions} />
    </EssayFigure>
  );
}
