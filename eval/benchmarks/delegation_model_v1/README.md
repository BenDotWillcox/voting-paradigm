# The liquid democracy model, v1: main and sweep runs

The runs of the fixed model in
[`prompts/demo-5-model.md`](../../../prompts/demo-5-model.md) (the model
card), built as in
[`prompts/demo-5-model-build.md`](../../../prompts/demo-5-model-build.md).
The model is not a hypothesis test: there is no verdict, no pass/fail margin
and no gate. Every reading below is what happens *in this model*, and the
sweeps show which readings depend on which assumption. The declared test,
v1 ([`delegation_frontier_v1`](../delegation_frontier_v1/README.md)), stays
published as it is.

It is a simulation: no participant data, no model calls, no real voters.
Both runs were made from commit `d823f3b34dfcd0b9f73f4a4cec94b06d4954609a`
on a clean checkout, with v1's beliefs file, and each run's report is its
own analysis on that code. The main run took 6 minutes and the sweeps 56,
on 14 workers.

## What was run

The five arrangements of the card, on the same cities and turnout draws:

| # | Arrangement | Name in the files |
|---|---|---|
| 1 | Direct democracy: your own ballot, when you vote | `direct` |
| 2 | Representative democracy: your representative's ballot, always | `representative` |
| 3 | Representative democracy with direct voting: your ballot when you vote, your representative's otherwise | `representative_with_direct` |
| 4 | Liquid democracy, representative fallback | `liquid_representative_fallback` |
| 5 | Liquid democracy, abstention fallback | `liquid_abstention_fallback` |

Beside them: everyone's own ballot (`full_turnout`, the reference every
outcome is compared with), arrangement 4's delegations with 5's fallback
(`representative_choices_abstention_fallback`, which separates what the
fallback contributes from how skipped votes count when choosing), and the
perfect-information choice under each fallback (`perfect_representative_fallback`,
`perfect_abstention_fallback`; P4 and P5 below).

- **Main run:** v1's 200 primary cities, at every level of the dial (turnout
  10% to 90%, with 45%, and everyone voting).
- **Sweeps:** 20 points in 9 families, each changing one assumption, on the
  primary cities at positions 1 to 48, across the whole dial. Each point is
  compared with its baseline city by city at the same positions: the main
  run's first 48 cities, or for two belief-structure points the one-factor
  point matched to the CES fit (`points.csv`).
- **Every summary** is the mean over cities with the uncertainty of that mean
  (a 95% t-interval, in square brackets below) and the middle 95% of cities
  (2.5th to 97.5th percentile, in braces). Differences between arrangements
  are taken city by city.

Numbers below are in percent or percentage points, rounded to one decimal,
from `main.csv` and `sweeps.csv`. With everyone voting nobody needs a stand-in,
so stand-in readings run from 10% to 90% turnout.

## The main run

**Stand-in fidelity** (the lead measure): on the questions a resident does
not vote on, the share where the ballot counted for them matches what they
would have chosen.

| Turnout | 3 | 4 | 5 | P4 | 4 minus 3 |
|---|---|---|---|---|---|
| 10% | 60.0 | 63.0 | 61.8 | 76.2 | +3.0 [2.9, 3.1] {1.6, 5.0} |
| 50% | 60.2 | 69.0 | 69.1 | 78.9 | +8.8 [8.5, 9.1] {5.7, 12.7} |
| 90% | 60.2 | 73.3 | 73.4 | 79.3 | +13.2 [12.8, 13.5] {9.3, 17.5} |

- **Liquid's stand-ins match residents more often than their
  representatives do, at every level,** and the margin grows with turnout,
  because more delegates are there to vote. The middle 95% of cities is
  above zero at every level.
- **The two fallbacks.** Arrangement 4 leads 5 by 1.2 points at 10% turnout;
  from 40% up the two are within a third of a point. The fallback itself is
  worth 2.9 points at 10% and 0.2 at 90%. Under the abstention fallback,
  counting a candidate's skipped votes as disagreements when choosing, as 5
  does, is worth 1.7 points at 10% and 1.0 at 50%.
- **Finding delegates from records.** The perfect-information choice would
  add 13.3 points at 10% turnout, 9.9 at 50% and 6.0 at 90%. The delegates
  chosen deliver less than their corrected estimate (the card's published
  check): at 50%, an estimate of 75.9% against 72.0% delivered under 4, and
  80.3% against 70.9% under 5.
- **Who gains.** At 50%, of the questions a resident skips on a delegated
  topic, delegation turns 22.3% from a ballot against them under 3 into one
  that matches them, and 14.2% the other way. Over all their skipped
  questions, stand-in fidelity rises for 70.7% of residents and falls for
  17.3%. Residents with a light record (voted on under a tenth of past
  questions) reach 64.0%, against 60.2% under 3; residents with no record
  keep every topic with their representative and stay at 59.8%, as under 3.
- **Overhead** (the questions that come to you to decide). Under 4 it is
  18.8% at 10% turnout, 29.4% at 50% and 9.3% at 90%; almost all of it is
  others' votes reaching you, and loops add under a point. Under 5 it is
  4.3%, 20.4% and 9.1%. Representatives deciding for others make it 1.0%
  under 2 and 3.
- **Concentration.** Under 4 the largest single decider holds 14.8% of a
  question's votes on average at 10% turnout and 19.1% in a city's worst
  question, falling to 3.2% and 4.9% at 50%. A district representative
  holds 20% under 2 (19.5% in the worst question under 3 at 10%). The
  perfect-information choice concentrates more: 22.4% on average and 37.8%
  at worst at 10%.
- **Bundling.** At 50%, each resident who delegates hands their topics to
  6.6 different people on average (of 8 topics), and their most-used
  delegate holds 24.9% of their delegated topics. Under the
  perfect-information choice it is 5.0 people and 40.8%.
- **Outcomes.** How often the winner matches the full-turnout winner, at
  10%, 50% and 90% turnout: direct democracy 92.9%, 97.7%, 99.3%; liquid
  (4) 86.6%, 96.6%, 99.1%; representative with direct voting 82.9%, 88.9%,
  97.6%; representative 81.6%, 82.1%, 82.4%. In this model turnout does not
  depend on opinion, so the people who vote are a fair sample of the city
  and a direct vote usually reaches the full-turnout result. Delegation's
  gain is in each person's counted ballot matching them, which is what
  stand-in fidelity measures.

## The sweeps

Each point at 50% turnout: liquid's (4) stand-in fidelity, its change
against the baseline city by city, liquid's lead over arrangement 3 at that
point, and liquid's overhead.

| Point | 4 | Change | 4 minus 3 | Overhead |
|---|---|---|---|---|
| Record: 10 per topic | 64.4 | −4.7 [−4.9, −4.5] | +4.1 | 23.0 |
| Record: 20 per topic | 66.3 | −2.8 [−3.0, −2.7] | +6.0 | 26.6 |
| Record: 100 per topic | 71.0 | +1.9 [1.8, 2.0] | +10.8 | 29.3 |
| Turnout spread: logit SD 1.0 | 72.0 | +2.9 [2.7, 3.1] | +11.8 | 31.1 |
| Turnout spread: logit SD 3.5 | 68.0 | −1.1 [−1.2, −1.0] | +7.7 | 27.1 |
| Beliefs: one factor matched to CES (0.87) | 67.6 | −1.5 [−1.8, −1.1] | +6.4 | 30.6 |
| Beliefs: one strong factor (0.95), against 0.87 | 67.6 | −0.0 [−0.1, 0.1] | +6.3 | 30.7 |
| Beliefs: two blocks of four, against 0.87 | 67.5 | −0.1 [−0.3, −0.0] | +6.4 | 30.7 |
| City: 200 residents | 68.8 | −0.2 [−0.6, 0.1] | +8.3 | 29.2 |
| City: 1,000 residents | 68.9 | −0.1 [−0.3, 0.1] | +8.9 | 29.5 |
| Interest: moderate (spread 1.0) | 68.2 | −0.8 [−0.9, −0.7] | +8.0 | 27.9 |
| Interest: strong (spread 2.0) | 66.8 | −2.3 [−2.4, −2.1] | +6.6 | 24.8 |
| Router: measured rates, related topic | 68.4 | −0.6 [−0.7, −0.6] | +8.2 | 27.6 |
| Router: measured rates, random topic | 68.4 | −0.6 [−0.7, −0.6] | +8.2 | 27.6 |
| Router: three times the rates, related topic | 67.3 | −1.8 [−2.0, −1.6] | +7.0 | 24.0 |
| Trust margin: 5 points | 68.7 | −0.4 [−0.5, −0.3] | +8.4 | 23.7 |
| Trust margin: 10 points | 67.4 | −1.7 [−1.9, −1.5] | +7.1 | 16.8 |
| Trust margin: each resident's own, 0 to 10 | 68.5 | −0.5 [−0.6, −0.5] | +8.3 | 23.6 |
| Judging: also by other topics | 72.5 | +3.4 [3.3, 3.5] | +12.2 | 25.1 |
| Willing to serve: a fifth of residents | 68.6 | −0.4 [−0.6, −0.3] | +8.4 | 14.3 |

- **Liquid leads arrangement 3 at every level of every sweep point,** for
  both fallbacks, with the middle 95% of cities above zero throughout. The
  smallest lead is 1.0 point (4) and 0.3 points (5), both with 10 past
  questions per topic at 10% turnout.
- **The length of the record matters most.** Ten past questions per topic
  cost 4.7 points at 50% turnout; a hundred add 1.9.
- **How unevenly people vote.** When turnout is more even across residents
  (logit SD 1.0) liquid gains 2.9 points; when it is less even (3.5) it
  loses 1.1.
- **Belief structure.** A one-factor population matched to the CES fit
  gives 1.5 points less than the fitted population; how strongly the
  factor binds views, or splitting them into two blocks, changes almost
  nothing against it.
- **City size** leaves the averages unchanged. What moves is concentration:
  at 10% turnout the largest decider's share of a city's worst question
  averages 43.5% in a city of 200 (where each representative serves half the
  city, and holds up to 48.2% under 3) and 10.5% in a city of 1,000.
- **Interest-driven turnout.** When residents vote mostly on the topics they
  care about, liquid gives 0.8 (moderate) or 2.3 points (strong) less.
- **Router error** at the measured rates costs 0.6 points, and three times
  those rates 1.8. The related-topic and random-topic points differ by a
  few ballots per city: false delegations are rare (4 in 235 in the router
  test), so where a misdirected vote goes barely matters. Most router
  errors are votes kept back from a delegate (21 in 309 in the test).
- **Trust margin.** Requiring a candidate to beat the representative by 5
  or 10 points costs 0.4 or 1.7 points and cuts overhead to 23.7% or 16.8%.
- **Judging candidates by their other topics too** adds 3.4 points, and each
  delegator's topics then go to 3.8 people instead of 6.6. The main run
  judges per topic by design (card, "Decided"): judging by general agreement
  re-bundles issues, and unbundling is the point of liquid democracy.
- **A fifth of residents willing to serve** costs 0.4 points and cuts
  overhead to 14.3%; at 10% turnout the largest decider's share of a city's
  worst question rises to 26.4% on average.

What the model cannot tell is in the card, "What the model cannot tell".

## Reproduce

From the repository root, with the project's Python 3.11 environment:

```bash
python -m eval.delegation_model verify
```

**The city records and the sweeps report are not in the repository.** They
are listed in this directory's `.gitignore`; `metadata.json` keeps their
hashes.
- **Without them,** `verify` checks every committed file against its hash,
  both run manifests (the run commit, a clean checkout, the declared
  settings) and the main run's report.
- **With them,** it also checks every city and the sweeps report, rebuilds
  `points.csv`, `main.csv`, `sweeps.csv` and `metadata.json` byte for byte,
  and re-reads both reports from the cities with the current runner (about
  a minute).

To regenerate them, check out commit `d823f3b` and run, one after the other:

```bash
python -m scripts.run_liquid_model main
```

```bash
python -m scripts.run_liquid_model sweeps
```

```bash
python -m eval.delegation_model publish
```

## Files

| File | In the repository | What it holds |
|---|---|---|
| `manifest.json` | yes | Both runs' manifests: commit, clean checkout, beliefs hash, every declared setting, Python, NumPy and SciPy versions |
| `main_report.json.gz` | yes | The main run's report as the runner wrote it: every summary of every measure |
| `points.csv` | yes | Every point: family, label, baseline, cities |
| `main.csv` | yes | The main run: every measure of every arrangement, and every declared difference on its eight measures, at every level |
| `sweeps.csv` | yes | Each sweep point's own summaries (`own_*`) and its change against its baseline (`gap_*`): arrangements 3, 4, 5, P4 and P5 on stand-in fidelity, outcome agreement, overhead, worst-question concentration and bundling, and every declared difference on stand-in fidelity |
| `metadata.json` | yes | Provenance and every file's hash, the local files included |
| `main_cities.jsonl.gz` | no (3 MB) | Every main-run city's record, exactly as recorded |
| `sweeps_cities.jsonl.gz` | no (14 MB) | Every sweep city's record |
| `sweeps_report.json.gz` | no (4.5 MB) | The sweeps' report: every measure of every arrangement at every point |

Shares in the CSVs are fractions (0.690 is 69.0%), with six decimals;
bundling's `distinct` is a count of people. An empty cell is not applicable
(stand-in fidelity with everyone voting, for instance).
