import * as React from "react";

import { CityLive, type CityLiveLevel } from "@/components/liquid/essay/charts/city-live";
import { FollowVote, type FollowQuestion, type RouteCounts } from "@/components/liquid/essay/charts/follow-vote";
import { OneResidentChart, type Agreement, type ResidentProfile } from "@/components/liquid/essay/charts/one-resident";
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
 * One resident and their three possible stand-ins (representative,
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
  // Store whole thousandths and scored counts, so comparisons and ties
  // use the same integers as the model, even when averaging many residents.
  const required = (values: Array<number | null>, what: string) =>
    values.map((value) => {
      if (value === null) throw new Error(`model-city.json: missing agreement for ${what}`);
      return value;
    });

  const profiles: ResidentProfile[] = [];
  for (let id = 0; id < city.district.length; id += 1) {
    const delegates = delegateOf[id];
    if (!delegates.some((delegate) => delegate >= 0)) continue;
    const representative = level.representatives[city.district[id]];
    const proxy = proxyOf[id] >= 0 ? proxyOf[id] : null;
    const repAgreement = required(expected.representative[id], `resident ${id}'s representative`);
    const repScored = delegates.map((_, topic) => scored(id, representative, topic));

    // A retained topic uses the same person under two arrangements. Apply
    // that rule once, for the dots, the average and both parts of the table.
    profiles.push({
      id,
      district: city.district[id] + 1,
      representative,
      proxy,
      delegate: delegates.map((delegate) => (delegate >= 0 ? delegate : null)),
      agreement: {
        representative: repAgreement,
        proxy: proxy === null ? repAgreement : required(expected.proxy[id], `resident ${id}'s proxy`),
        delegate: required(
          delegates.map((delegate, topic) => delegate < 0 ? repAgreement[topic] : expected.delegate[id][topic]),
          `resident ${id}'s topic choices`
        ),
      },
      scored: {
        representative: repScored,
        proxy: proxy === null ? repScored : delegates.map((_, topic) => scored(id, proxy, topic)),
        delegate: delegates.map((delegate, topic) => delegate < 0 ? repScored[topic] : scored(id, delegate, topic)),
      },
    });
  }

  // Match the four-rank rule in scripts/build_liquid_essay_numbers.py.
  const sum = (values: number[]) => values.reduce((a, b) => a + b, 0);
  const measured = profiles
    .filter((profile) => profile.proxy !== null)
    .map((profile) => {
      const representative = sum(profile.agreement.representative);
      const proxy = sum(profile.agreement.proxy);
      const split = sum(profile.agreement.delegate);
      return {
        profile,
        measures: [representative, proxy - representative, split - proxy, sum(votes.record[profile.id])],
      };
    });
  if (measured.length === 0 || measured.length !== numbers.city.one_or_many.residents) {
    throw new Error(`Figure ${number}: the number of residents who chose both ways disagrees with essay-numbers.json`);
  }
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
      `Figure ${number} picks resident ${picked.id}. essay-numbers.json features resident ${numbers.city.featured.resident}.`
    );
  }
  const rest = profiles.filter((profile) => profile !== picked).sort((a, b) => scramble(a.id) - scramble(b.id));
  // Only compare the same residents in all three columns. Each person
  // contributes one agreement rate per topic, including retained topics.
  function totals(field: "agreement" | "scored"): Agreement {
    const column = (key: keyof Agreement) =>
      city.topics.map((_, topic) => sum(measured.map(({ profile }) => profile[field][key][topic])));
    return { representative: column("representative"), proxy: column("proxy"), delegate: column("delegate") };
  }
  return (
    <OneResidentChart
      number={number}
      topics={city.topics.map(topicLabel)}
      questions={city.agreement_questions}
      scoredPerTopic={perTopic}
      turnout={formatLevel(Number(city.quoted_level))}
      residents={[picked, ...rest]}
      aggregate={{ count: measured.length, agreement: totals("agreement"), scored: totals("scored") }}
    />
  );
}

/** The arrangements the city figure switches between, comparator first. */
const LIVE: ArrangementKey[] = [
  "representative_with_direct",
  PROXY,
  "liquid_representative_fallback",
  "liquid_abstention_fallback",
  "perfect_representative_fallback",
  "perfect_proxy_representative_fallback",
];

/** Figure 5: the example city, resident by resident, across the dial. */
export function CityLiveFigure({ city, number, initialResident }: { city: CityData; number: number; initialResident: number }) {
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
          {ESSAY_FIGURES["city-live"].caption} At {formatLevel(Number(city.quoted_level))} turnout, agreement in
          this city rises from {formatValue(fidelity(levels[levelKeys.indexOf(city.quoted_level)], LIVE[0]), "percent")} with
          a representative to {formatValue(fidelity(levels[levelKeys.indexOf(city.quoted_level)], PROXY), "percent")} with a personal proxy.
        </>
      }
      method={
        <>
          <p>
            Each dot stays in the same district and position. Within each district, residents are ordered by voting
            rate at the starting turnout, from least frequent at the top left to most frequent at the bottom right.
            The chart starts with the resident featured in Figure 2.
          </p>
          <p>
            Darker dots mean a closer match. A resident who votes on every question has no skipped questions to score.
            The city and district rates count every skipped question equally, so residents who skip more questions
            contribute more. These results describe one simulated city. The next figure averages across all 200 cities.
          </p>
          <p>
            Under every rule here, residents can vote directly. If a chain ends without a vote, the representative
            steps in unless the rule specifies abstention. Perfect information uses residents’ true views to choose.
          </p>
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
        initialResident={initialResident}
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
 * Figure 12: one ballot at a time, at the quoted level under liquid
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
    for (const outcome of ["own", "delegate", "chain", "fallback", "kept", "none"] as FollowOutcome[]) {
      const pool = bestTrace
        .filter((example) => example.outcome === outcome)
        .sort(
          (a, b) =>
            (outcome === "chain" ? b.chain.length - a.chain.length : 0) ||
            (outcome === "fallback" ? Number(b.end === "loop") - Number(a.end === "loop") || a.resident - b.resident : 0) ||
            scramble(a.resident) - scramble(b.resident)
        )
        .slice(0, EXAMPLES_PER_OUTCOME);
      if (pool.length) examples[outcome] = pool;
    }
    return { question: best, topic: topicLabel(topic), examples };
  });

  // The shares in the essay are for all delegated votes, not the eight illustrative questions.
  const totals: RouteCounts = { delegate: 0, chain: 0, fallback: 0 };
  for (const examples of traces.values()) {
    for (const example of examples) {
      if (example.chain.length < 2) continue;
      if (example.outcome === "chain" || example.outcome === "delegate") totals[example.outcome]++;
      else totals.fallback++; // Nobody on the chain votes, even if the representative is absent.
    }
  }
  const counts = questions.map((question) => {
    const traced = trace(question.question);
    const count = (outcome: FollowOutcome) => traced.filter((example) => example.outcome === outcome).length;
    return { question, count };
  });

  return (
    <EssayFigure
      number={number}
      caption={ESSAY_FIGURES["follow-one-vote"].caption}
      method={
        <>
          <p>
            The percentages cover all {city.question_topic.length} scored questions at {formatLevel(Number(city.quoted_level))} turnout.
            They exclude votes residents cast themselves and topics kept with a representative. Of the delegated votes,{" "}
            {totals.delegate.toLocaleString("en-US")} reached the first delegate, {totals.chain.toLocaleString("en-US")} reached
            a later voter, and {totals.fallback.toLocaleString("en-US")} reached no voter in the chain.
          </p>
          <p>
            If no delegate votes, the original resident’s representative steps in. If that representative is absent,
            no ballot counts. The three percentages open examples from the same civil rights question.
            “Explore other votes” includes direct votes and topics kept with a representative.
          </p>
          <p>
            For each topic we picked the question with the most votes decided beyond the first delegate.
            The table counts all residents on those eight questions. The model checks every path against the recorded ballot.
          </p>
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
      <FollowVote questions={questions} counts={totals} turnout={Number(city.quoted_level)} />
    </EssayFigure>
  );
}
