#!/usr/bin/env python3
"""Compute the numbers the liquid democracy essay quotes that no other file holds.

Most of the essay's numbers are read straight from the model's published
files: the 200-city results in public/data/liquid-story/model.json and the
example city in public/data/liquid-story/model-city.json. The rest are
summaries of those files (a median, a count, a share of residents) or come
from the fitted belief model. This computes them, from committed files only,
so the page never carries a hand-typed figure:

- the example city at the quoted level (50%), from model-city.json:
  - how well residents' representatives would vote their way, on the
    model's new questions per topic, and how much that varies by topic;
  - the resident the chart features, the city's median case, by the chart's
    own rule (components/liquid/essay/figures/city-figures.tsx, which checks
    its pick against this file), with their representative, personal proxy
    and delegates per topic;
  - who chooses a personal proxy, and how the proxies compare with the
    representatives they replace and with one delegate per topic;
  - how much residents have voted on (their past records), how often the
    people they choose vote, and how unevenly residents vote (the shares
    voting on under one question in ten and over nine in ten, the
    thresholds Figure 5 uses);
  - who residents choose as delegates per topic, by record and with
    perfect information: how many different people are chosen on a topic,
    and how many of the delegations go to residents who vote on more than
    nine questions in ten (the threshold Figure 5 uses);
  - where every handed-on vote ends under one delegate per topic with the
    representative fallback (arrangement 4): at the first delegate, further
    along a chain, or with nobody who voted, traced the way
    lib/liquid/essay/follow-vote.ts traces it and checked against the
    city file's record of whose ballot counted;
- the winner's curse illustration in section 2: the expected best match
  among the city's other residents, by chance alone, on a record of the
  city's median size, when every candidate truly agrees at a stated,
  imagined rate. Exact binomial arithmetic, not a model result;
- how the model's turnout compares with Geneva's register, which it is
  fitted to: the share of citizens taking part in none, some and all of ten
  successive votes (Sciarini, Cappelletti, Goldberg and Lanz 2016, Table 1,
  typed here as a cited external table), beside the model's at the same
  mean, with each vote an independent draw at the resident's own rate and
  the spread the model's code uses;
- the fitted belief model (delegation/data/beliefs_ces2024_v2.json):
  - how much one axis carries of the eight topic directions' variation
    (the first eigenvalue's share of their correlation matrix);
  - the median absolute correlation between two CES questions on different
    topics, as the fit reproduces them, each pair of topics counted
    equally (the weighting scripts/validate_holdout.py uses). Both on the
    item fit's own scale, positions ~ N(0, I).

Medians of residents, records and rates are the lower median (the middle
value, or the lower of the two), as the essay's figures take it, so every
median is a value someone in the city has. Shares are fractions rounded to
six decimals.

It writes public/data/liquid-story/essay-numbers.json, with the SHA-256 of
its inputs. scripts/build_liquid_story.py pins it in manifest.json.

Usage:
    python scripts/build_liquid_essay_numbers.py          # write essay-numbers.json
    python scripts/build_liquid_essay_numbers.py --check  # recompute; compare with the committed file
"""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import sys
from pathlib import Path
from typing import Any, Final

import numpy as np

ROOT: Final = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from delegation.comparison.irt import implied_correlation  # noqa: E402
from delegation.comparison.population import TURNOUT_LOGIT_SD, turnout_location  # noqa: E402

CITY: Final = ROOT / "public" / "data" / "liquid-story" / "model-city.json"
BELIEFS: Final = ROOT / "delegation" / "data" / "beliefs_ces2024_v2.json"
OUT: Final = ROOT / "public" / "data" / "liquid-story" / "essay-numbers.json"

ARTIFACT_VERSION: Final = 1
# One delegate per topic with the representative fallback (arrangement 4),
# and the personal proxy with the same fallback
DELEGATING: Final = "liquid_representative_fallback"
PROXY: Final = "proxy_representative_fallback"
PERFECT_DELEGATING: Final = "perfect_representative_fallback"
# The arrangements Figure 6 switches between that section 5 quotes, as the
# essay names them
FIDELITY_OF: Final = {
    "representative_with_direct": "representative_with_direct",
    "proxy": PROXY,
    "per_topic": DELEGATING,
}
# The winner's curse illustration's imagined true agreement: a stated value
# in the text ("imagine every one of them ... agrees with you 65% of the
# time"), not measured
IMAGINED_AGREEMENT: Final = 0.65
KEEP: Final = -1
# Geneva's register: the share of citizens (in percent) taking part in 0, 1,
# ..., 10 of the ten successive federal votes of 2010-2013, and the mean
# number taken part in. Sciarini, Cappelletti, Goldberg and Lanz, "The
# Underexplored Species", Swiss Political Science Review 22(1) (2016),
# Table 1, p. 83, N = 195,936. A cited external table, not model output
GENEVA_TEN_VOTES: Final = (20.2, 8.6, 6.6, 5.9, 5.7, 5.7, 6.0, 6.8, 7.9, 10.8, 15.9)
GENEVA_MEAN_VOTES: Final = 4.93
GENEVA_SOURCE: Final = "Sciarini, Cappelletti, Goldberg and Lanz 2016, Table 1 (doi:10.1111/spsr.12178)"
# Figure 5's rare and frequent voters: under one question in ten, over nine
RARE: Final = 0.1
FREQUENT: Final = 0.9
# The resident chart's median case is typical on these four (_featured)
FEATURED_MEASURES: Final = ("representative", "gain", "split", "record")


def _share(value: float) -> float:
    return round(float(value), 6)


def _lower_median(values: Any) -> Any:
    """The middle value, or the lower of the two middle values."""
    ordered = sorted(values)
    if not ordered:
        raise ValueError("median of nothing")
    return ordered[(len(ordered) - 1) // 2]


def sha256(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


# ---------------------------------------------------------------------------
# The example city
# ---------------------------------------------------------------------------


def _featured(profiles: list[dict[str, Any]]) -> dict[str, Any]:
    """
    The resident chart's rule (city-figures.tsx): the city's median case. Of the
    residents who choose both a personal proxy and a delegate on at least one
    topic, the one nearest the middle on all four of how well their
    representative fits them, how much their proxy beats their
    representative, how their choice per topic compares with their proxy (a
    topic kept counts the representative), and how many past questions they
    voted on. Each is ranked (ties by resident number) and "nearest" is the
    largest of the four distances from the middle rank, then their sum, then
    the resident number. Agreement is summed in the city file's whole
    thousandths, exactly as the figure sums it, so both pick the same
    resident.
    """
    n = len(profiles)
    if n == 0:
        raise ValueError("no resident fits the chart's selection rule")
    distance: dict[int, list[int]] = {p["id"]: [] for p in profiles}
    for key in FEATURED_MEASURES:
        for rank, p in enumerate(sorted(profiles, key=lambda p: (p[key], p["id"]))):
            distance[p["id"]].append(abs(2 * rank - (n - 1)))
    return min(profiles, key=lambda p: (max(distance[p["id"]]), sum(distance[p["id"]]), p["id"]))


def _trace(
    casts: list[str], delegates: list[list[int]], resident: int, question: int, topic: int
) -> tuple[str, list[int]]:
    """
    Where one resident's vote goes on one question: their own, kept with
    their representative, or handed on along the chain of delegates until
    someone votes ("voted"), someone kept the topic ("kept"), or the chain
    returns to someone already on it ("loop"). As follow-vote.ts.
    """
    if casts[resident][question] == "1":
        return "own", [resident]
    first = delegates[resident][topic]
    if first == KEEP:
        return "kept_topic", [resident]
    chain = [resident]
    current = first
    while True:
        if current in chain:
            return "loop", chain
        chain.append(current)
        if casts[current][question] == "1":
            return "voted", chain
        following = delegates[current][topic]
        if following == KEEP:
            return "kept", chain
        current = following


def _chains(city: dict[str, Any], votes: dict[str, Any]) -> dict[str, Any]:
    casts: list[str] = votes["casts"]
    delegates: list[list[int]] = votes["delegate"][DELEGATING]
    how: list[str] = votes["how"][DELEGATING]
    decider: list[list[int]] = votes["decider"][DELEGATING]
    letter = city["how"]
    question_topic: list[int] = city["question_topic"]
    steps: dict[int, int] = {}
    nobody = {"kept": 0, "loop": 0}
    handed = 0
    for resident in range(len(casts)):
        for question, topic in enumerate(question_topic):
            end, chain = _trace(casts, delegates, resident, question, topic)
            recorded = how[resident][question]
            if end in ("own", "kept_topic"):
                continue
            handed += 1
            if end == "voted":
                hops = len(chain) - 1
                steps[hops] = steps.get(hops, 0) + 1
                if recorded != letter["delegate"] or decider[resident][question] != chain[-1]:
                    raise ValueError(f"resident {resident}, question {question}: the trace disagrees with the city file")
            else:
                nobody[end] += 1
                if recorded not in (letter["fallback"], letter["none"]):
                    raise ValueError(f"resident {resident}, question {question}: the trace disagrees with the city file")
    delegated = sum(row.count(letter["delegate"]) for row in how)
    reached = sum(steps.values())
    if delegated != reached:
        raise ValueError(f"the city file records {delegated} delegated ballots; the trace finds {reached}")
    first = steps.get(1, 0)
    further = reached - first
    found_nobody = nobody["kept"] + nobody["loop"]
    return {
        "arrangement": DELEGATING,
        "questions": len(question_topic),
        "handed": handed,
        "first_delegate": first,
        "further": further,
        "found_nobody": found_nobody,
        "found_nobody_at_kept_topic": nobody["kept"],
        "found_nobody_on_loop": nobody["loop"],
        "first_delegate_share": _share(first / handed),
        "further_share": _share(further / handed),
        "found_nobody_share": _share(found_nobody / handed),
        "longest": max(steps),
        "by_steps": {str(hops): steps[hops] for hops in sorted(steps)},
    }


def city_numbers(city: dict[str, Any]) -> dict[str, Any]:
    quoted = city["quoted_level"]
    level = city["by_level"][quoted]
    votes = level["votes"]
    district: list[int] = city["district"]
    residents = len(district)
    topics = len(city["topics"])
    representatives: list[int] = level["representatives"]
    representative_of = [representatives[d] for d in district]
    is_representative = set(representatives)
    agreement = votes["agreement"]
    proxies: list[int] = votes["proxy"][PROXY]
    delegates: list[list[int]] = votes["delegate"][DELEGATING]

    def fractions(values: list[int | None]) -> list[float]:
        if any(v is None for v in values):
            raise ValueError("missing agreement")
        return [v / 1000 for v in values]  # type: ignore[operator]

    rep_agree = [fractions(agreement["representative"][i]) for i in range(residents)]

    # Representatives, for the residents they represent (not themselves)
    others = [i for i in range(residents) if i not in is_representative]
    overall = np.array([np.mean(rep_agree[i]) for i in others])
    spread = [max(rep_agree[i]) - min(rep_agree[i]) for i in others]
    below = int((overall < 0.5).sum())
    representative = {
        "residents": len(others),
        "mean": _share(overall.mean()),
        "lower_quartile": _share(np.quantile(overall, 0.25, method="lower")),
        "median": _share(_lower_median(overall)),
        "upper_quartile": _share(np.quantile(overall, 0.75, method="lower")),
        "below_half": below,
        "below_half_share": _share(below / len(others)),
        "topic_spread_median": _share(_lower_median(spread)),
    }

    # The personal proxy
    with_proxy = [i for i in range(residents) if proxies[i] != KEEP]
    without = [i for i in range(residents) if proxies[i] == KEEP]
    proxy_agree = {i: fractions(agreement["proxy"][i]) for i in with_proxy}
    proxy_mean = np.array([np.mean(proxy_agree[i]) for i in with_proxy])
    their_rep_mean = np.array([np.mean(rep_agree[i]) for i in with_proxy])
    every_topic = sum(all(p > r for p, r in zip(proxy_agree[i], rep_agree[i])) for i in with_proxy)
    worse = int((proxy_mean < their_rep_mean).sum())
    proxy = {
        "residents": len(with_proxy),
        "without": len(without),
        "without_representatives": sum(i in is_representative for i in without),
        "without_kept": sum(i not in is_representative for i in without),
        "different_people": len({proxies[i] for i in with_proxy}),
        "agreement_mean": _share(proxy_mean.mean()),
        "representative_agreement_mean": _share(their_rep_mean.mean()),
        "better_on_every_topic": every_topic,
        "better_on_every_topic_share": _share(every_topic / len(with_proxy)),
        "worse_overall": worse,
        "worse_overall_share": _share(worse / len(with_proxy)),
    }

    # One delegate per topic, against the proxy; a topic kept with the
    # representative counts the representative, as in the resident chart
    def per_topic(i: int) -> list[float]:
        values = agreement["delegate"][i]
        return [rep_agree[i][t] if values[t] is None else values[t] / 1000 for t in range(topics)]

    # The resident chart's candidates, in the city file's whole thousandths
    profiles = []
    for i in with_proxy:
        if not any(d != KEEP for d in delegates[i]):
            continue
        rep_sum = sum(agreement["representative"][i])
        proxy_sum = sum(agreement["proxy"][i])
        split_sum = sum(
            agreement["representative"][i][t] if v is None else v for t, v in enumerate(agreement["delegate"][i])
        )
        profiles.append(
            {
                "id": i,
                "distinct": len({d for d in delegates[i] if d != KEEP}),
                "representative": rep_sum,
                "gain": proxy_sum - rep_sum,
                "split": split_sum - proxy_sum,
                "record": sum(votes["record"][i]),
            }
        )
    both = [i for i in with_proxy if any(d != KEEP for d in delegates[i])]
    split_better = sum(np.mean(per_topic(i)) > np.mean(proxy_agree[i]) for i in both)
    picked = _featured(profiles)
    # How many different people a resident who delegates hands topics to
    typical = _lower_median([len({d for d in row if d != KEEP}) for row in delegates if any(d != KEEP for d in row)])
    one_or_many = {
        "residents": len(both),
        "per_topic_better": int(split_better),
        "per_topic_better_share": _share(split_better / len(both)),
        "proxy_at_least_as_good_share": _share(1 - split_better / len(both)),
        "different_people_median": typical,
    }

    # The featured resident
    f = picked["id"]
    f_proxy = proxies[f]
    if f_proxy == KEEP:
        raise ValueError(f"the featured resident {f} has no personal proxy")
    f_per_topic = per_topic(f)
    featured = {
        "resident": f,
        "district": district[f] + 1,
        "representative": representative_of[f],
        "representative_agreement": [_share(v) for v in rep_agree[f]],
        "representative_agreement_mean": _share(np.mean(rep_agree[f])),
        "proxy": f_proxy,
        "proxy_agreement": [_share(v) for v in proxy_agree[f]],
        "proxy_agreement_mean": _share(np.mean(proxy_agree[f])),
        "proxy_disagreement": [_share(1 - v) for v in proxy_agree[f]],
        "proxy_disagreement_mean": _share(1 - np.mean(proxy_agree[f])),
        "proxy_better_topics": sum(p > r for p, r in zip(proxy_agree[f], rep_agree[f])),
        "delegates": delegates[f],
        "different_delegates": picked["distinct"],
        "delegate_agreement": [_share(v) for v in f_per_topic],
        "delegate_agreement_mean": _share(np.mean(f_per_topic)),
        "record": votes["record"][f],
        "record_total": sum(votes["record"][f]),
    }

    # Records and voting rates
    record = np.array(votes["record"])
    rate = np.array(level["rate"]) / 1000
    proxy_rates = [rate[proxies[i]] for i in with_proxy]
    delegate_rates = [rate[d] for row in delegates for d in row if d != KEEP]
    whole = record.sum(axis=1)
    records = {
        "past_per_topic": city["past_per_topic"],
        "past_total": city["past_per_topic"] * topics,
        "median_per_topic": int(_lower_median(record.ravel())),
        "empty_topic_share": _share((record == 0).mean()),
        "median_whole": int(_lower_median(whole)),
    }
    rates = {
        "resident_median": _share(_lower_median(rate)),
        "proxy_median": _share(_lower_median(proxy_rates)),
        "delegate_median": _share(_lower_median(delegate_rates)),
        "delegate_skip_median": _share(1 - _lower_median(delegate_rates)),
        "rare_share": _share((rate < RARE).mean()),
        "frequent_share": _share((rate > FREQUENT).mean()),
    }
    scored = len(city["question_topic"])
    if scored % topics:
        raise ValueError("topics have different numbers of scored questions")

    # Who is chosen, one delegate per topic, by record and with perfect
    # information
    def chosen(key: str) -> dict[str, Any]:
        rows = np.array(votes["delegate"][key])
        picked = rows[rows != KEEP]
        per_topic = [len(set(rows[:, k][rows[:, k] != KEEP].tolist())) for k in range(topics)]
        return {
            "delegations": int(picked.size),
            "different_people_per_topic_median": int(_lower_median(per_topic)),
            "different_people": int(np.unique(picked).size),
            "frequent_voter_share": _share((rate[picked] > FREQUENT).mean()),
            "rate_median": _share(_lower_median(rate[picked])),
        }

    who_is_chosen = {"record": chosen(DELEGATING), "perfect": chosen(PERFECT_DELEGATING)}

    # Stand-in fidelity at the quoted level, pooled over residents as Figure
    # 6's running total is: matching ballots over all skipped questions
    stand_in_total = sum(level["stand_in"])
    stand_in_fidelity = {
        name: _share(sum(level["arrangements"][key]["match"]) / stand_in_total)
        for name, key in FIDELITY_OF.items()
    }

    return {
        "level": quoted,
        "residents": residents,
        "topics": topics,
        "representatives": len(representatives),
        "agreement_questions": city["agreement_questions"],
        "scored_questions": scored,
        "scored_per_topic": scored // topics,
        "representative": representative,
        "proxy": proxy,
        "one_or_many": one_or_many,
        "featured": featured,
        "records": records,
        "rates": rates,
        "chains": _chains(city, votes),
        "stand_in_fidelity": stand_in_fidelity,
        "who_is_chosen": who_is_chosen,
    }


# ---------------------------------------------------------------------------
# The winner's curse illustration
# ---------------------------------------------------------------------------


def expected_best(questions: int, candidates: int, agreement: float) -> float:
    """
    The expected largest number of matches among `candidates` independent
    candidates who each match on each of `questions` questions with
    probability `agreement`: the sum over k of P(best >= k).
    """
    cdf = 0.0
    below: list[float] = []
    for k in range(questions + 1):
        cdf += math.comb(questions, k) * agreement**k * (1 - agreement) ** (questions - k)
        below.append(min(cdf, 1.0))
    return sum(1.0 - below[k - 1] ** candidates for k in range(1, questions + 1))


def winners_curse(city_block: dict[str, Any]) -> dict[str, Any]:
    candidates = city_block["residents"] - 1
    out: dict[str, Any] = {"candidates": candidates, "imagined_agreement": IMAGINED_AGREEMENT}
    for name, questions in (
        ("one_topic", city_block["records"]["median_per_topic"]),
        ("whole_record", city_block["records"]["median_whole"]),
    ):
        best = expected_best(questions, candidates, IMAGINED_AGREEMENT)
        out[name] = {
            "questions": questions,
            "expected_best": round(best, 3),
            "expected_best_share": _share(best / questions),
        }
    return out


# ---------------------------------------------------------------------------
# Turnout against Geneva's register
# ---------------------------------------------------------------------------


def participation(votes: int, mean: float, logit_sd: float) -> list[float]:
    """
    The share of residents taking part in 0, 1, ..., `votes` of `votes`
    independent votes, when each votes at their own rate
    logistic(location + logit_sd * z), z ~ N(0, 1), with the location set
    so the mean rate is `mean`: the model's turnout (population.py), by
    Gauss-Hermite quadrature over z.
    """
    nodes, weights = np.polynomial.hermite_e.hermegauss(200)
    weights = weights / weights.sum()
    rate = 1.0 / (1.0 + np.exp(-(turnout_location(mean, logit_sd) + logit_sd * nodes)))
    return [
        float((weights * math.comb(votes, k) * rate**k * (1.0 - rate) ** (votes - k)).sum())
        for k in range(votes + 1)
    ]


def turnout_numbers() -> dict[str, Any]:
    votes = len(GENEVA_TEN_VOTES) - 1
    geneva = [v / 100 for v in GENEVA_TEN_VOTES]
    model = participation(votes, GENEVA_MEAN_VOTES / votes, TURNOUT_LOGIT_SD)

    def ends(shares: list[float]) -> dict[str, float]:
        return {"none": _share(shares[0]), "some": _share(sum(shares[1:-1])), "all": _share(shares[-1])}

    return {
        "votes": votes,
        "mean_rate": _share(GENEVA_MEAN_VOTES / votes),
        "logit_sd": TURNOUT_LOGIT_SD,
        "geneva_source": GENEVA_SOURCE,
        "geneva": ends(geneva),
        "model": ends(model),
        "geneva_by_votes": [_share(v) for v in geneva],
        "model_by_votes": [_share(v) for v in model],
        "largest_gap": _share(max(abs(a - b) for a, b in zip(geneva, model))),
    }


# ---------------------------------------------------------------------------
# The fitted belief model
# ---------------------------------------------------------------------------


def _weighted_median(values: np.ndarray, weights: np.ndarray) -> float:
    """Interpolated weighted median, as scripts/validate_holdout.py takes it."""
    order = np.argsort(values)
    v, w = values[order], weights[order]
    cumulative = (np.cumsum(w) - 0.5 * w) / w.sum()
    return float(np.interp(0.5, cumulative, v))


def belief_numbers(raw: dict[str, Any]) -> dict[str, Any]:
    k = int(raw["dimensions"])
    names = list(raw["topics"])
    # Topic directions: each topic's mean loading, on the fit's scale
    directions = np.array([raw["topics"][t]["mean"][:k] for t in names], dtype=np.float64)
    gram = directions @ directions.T
    scale = np.sqrt(np.diag(gram))
    correlation = gram / np.outer(scale, scale)
    eigen = np.linalg.eigvalsh(correlation)

    items = raw["items"]
    loadings = np.array([item["a"] for item in items], dtype=np.float64)
    topic = np.array([item["topic"] for item in items])
    absolute = np.abs(implied_correlation(loadings))
    upper = np.triu_indices(len(items), 1)
    first, second = topic[upper[0]], topic[upper[1]]
    values = absolute[upper]
    between = first != second
    weights = np.zeros(values.size)
    for x in range(len(names)):
        for z in range(x + 1, len(names)):
            pair = ((first == names[x]) & (second == names[z])) | ((first == names[z]) & (second == names[x]))
            if pair.any():
                weights[pair] = 1.0 / pair.sum()
    return {
        "source": raw["source"]["dataset"],
        "topics": len(names),
        "dimensions": k,
        "items": len(items),
        "topic_direction_first_axis_share": _share(eigen[-1] / eigen.sum()),
        "between_topic_item_correlation_median": _share(_weighted_median(values[between], weights[between])),
        "between_topic_item_pairs": int(between.sum()),
    }


# ---------------------------------------------------------------------------
# Build
# ---------------------------------------------------------------------------


def build() -> dict[str, Any]:
    city = json.loads(CITY.read_text(encoding="utf-8"))
    beliefs = json.loads(BELIEFS.read_text(encoding="utf-8"))
    city_block = city_numbers(city)
    return {
        "artifact_version": ARTIFACT_VERSION,
        "generator": "scripts/build_liquid_essay_numbers.py",
        "inputs": {
            str(CITY.relative_to(ROOT).as_posix()): sha256(CITY),
            str(BELIEFS.relative_to(ROOT).as_posix()): sha256(BELIEFS),
        },
        "city": city_block,
        "winners_curse": winners_curse(city_block),
        "turnout": turnout_numbers(),
        "beliefs": belief_numbers(beliefs),
    }


def dumps(payload: Any) -> str:
    return json.dumps(payload, ensure_ascii=False, indent=1, allow_nan=False) + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--check", action="store_true", help="compare with the committed file instead of writing")
    args = parser.parse_args(argv)
    body = dumps(build()).encode("utf-8")
    if args.check:
        if not OUT.exists() or OUT.read_bytes() != body:
            print(f"{OUT.relative_to(ROOT)} is out of date: run scripts/build_liquid_essay_numbers.py")
            return 1
        print(f"{OUT.relative_to(ROOT)} rebuilds byte for byte")
        return 0
    # Bytes, not text mode: Windows text mode would write CRLF
    OUT.write_bytes(body)
    print(f"{OUT.relative_to(ROOT)}: {len(body) / 1024:.1f} KB")
    return 0


if __name__ == "__main__":
    sys.exit(main())
