# The liquid democracy model, v1: the ladder (personal proxy)

A run of the fixed model in
[`prompts/demo-5-model.md`](../../../prompts/demo-5-model.md) (the model
card, Revision 11) that adds the personal proxy, by record and with perfect
information, beside representative democracy with direct voting (3),
liquid democracy (4) and the per-topic perfect-information choice (P4). It is
a model, not a hypothesis test: every reading below is what happens *in this
model*. The model's main and sweep runs stay as published in
[`delegation_model_v1`](../delegation_model_v1/README.md); this run repeats
their 3, 4 and P4 on the same cities, and those results are theirs exactly
(checked city by city, below). The same ladder on the record-length points
and the judging point is a second run,
[`delegation_model_proxy_record_v1`](../delegation_model_proxy_record_v1/README.md).

It is a simulation: no participant data, no model calls, no real voters.
The run was made from commit `f528422` on a clean checkout and took 10.1
minutes on 14 workers (about 24 seconds per city on one worker, for all
eleven levels of the dial). A development run of the same code, made before
it was committed, gave the same city records and summaries byte for byte.

## What was run

Liquid democracy changes two things against arrangement 3, and the
personal proxy separates them:

- **Dilution.** A representative is shared with, and elected by, the whole
  district. Choosing your own stand-in removes that: 3 to the proxy.
- **Bundling.** One stand-in decides every topic. Choosing one per topic
  removes that: the proxy to 4.

| Arrangement | Name in the files |
|---|---|
| 3: your ballot when you vote, your representative's otherwise | `representative_with_direct` |
| Personal proxy by record: one delegate for every topic, chosen on the whole record | `proxy_representative_fallback` |
| 4: liquid democracy, a delegate per topic chosen on that topic's record | `liquid_representative_fallback` |
| Personal proxy with perfect information | `perfect_proxy_representative_fallback` |
| P4: the per-topic choice with perfect information | `perfect_representative_fallback` |

The proxy follows arrangement 4's rules with every topic pooled into one
record: your own vote first; the same luck correction (one beta-binomial
prior over the pooled counts for candidate pairs, one for
resident-representative pairs); a resident hands every topic to the best
candidate only if their corrected estimate beats the representative's on the
same questions; chains followed; the representative fallback. The perfect
proxy makes the same single choice from each candidate's expected delivery
averaged over topics (`delegation/model/proxy.py`).

- **Points:** the main run (v1's 200 primary cities, the fitted CES
  population) and the three belief-structure points (primary positions 1 to
  48): one factor matched to the CES fit (0.87), one strong factor (0.95),
  and two blocks of four topics (0.87 within, 0.2 across). Each is compared
  with its baseline city by city, as in the model's sweeps: the one-factor
  point with the main run's first 48 cities, the other two with the
  one-factor point.
- **Every summary** is the mean over cities with the uncertainty of that
  mean (a 95% t-interval, in square brackets) and the middle 95% of cities
  (2.5th to 97.5th percentile, in braces). Differences are taken city by
  city.

Numbers are stand-in fidelity (on the questions a resident does not vote on,
the share where the ballot counted for them matches what they would have
chosen), in percent or percentage points, rounded to one decimal, from
`main.csv` and `sweeps.csv`.

## The main run

| Turnout | 3 | Proxy | 4 | Perfect proxy | P4 |
|---|---|---|---|---|---|
| 10% | 60.0 | 66.0 | 63.0 | 75.1 | 76.2 |
| 50% | 60.2 | 73.1 | 69.0 | 78.1 | 78.9 |
| 90% | 60.2 | 76.4 | 73.3 | 78.7 | 79.3 |

The two steps, under records and under perfect information:

| Turnout | Dilution, record | Bundling, record | Dilution, perfect | Bundling, perfect |
|---|---|---|---|---|
| 10% | +6.0 [5.8, 6.2] {3.7, 9.3} | −3.0 [−3.1, −2.9] {−4.4, −1.8} | +15.1 [14.8, 15.4] {11.0, 19.8} | +1.1 [1.1, 1.2] {0.5, 1.8} |
| 50% | +12.9 [12.6, 13.2] {9.4, 16.9} | −4.1 [−4.2, −4.0] {−5.4, −3.1} | +17.9 [17.6, 18.2] {14.2, 22.1} | +0.8 [0.8, 0.9] {0.3, 1.4} |
| 90% | +16.2 [15.9, 16.5] {12.2, 20.7} | −3.0 [−3.1, −2.9] {−4.5, −1.7} | +18.6 [18.2, 18.9] {14.3, 23.0} | +0.6 [0.6, 0.7] {−0.2, 1.4} |

- **Choosing your own stand-in is the large step.** By record it is worth 6.0
  points at 10% turnout and 16.2 at 90%; with perfect information, 15.1 to
  18.6. The middle 95% of cities is above zero at every level.
- **Splitting by topic costs fidelity when choosing by record.** In this
  model the per-topic choice (4) falls short of the proxy at every level, by
  3.0 to 4.2 points, and the middle 95% of cities is below zero at every
  level. Each topic's record is an eighth of the whole, so a per-topic
  estimate rests on fewer questions.
- **With perfect information, splitting by topic adds a little:** 1.1 points
  at 10% turnout, 0.8 at 50% and 0.6 at 90%.
- **Finding a stand-in from records costs the per-topic choice more:** perfect
  information would add 5.0 points to the proxy at 50% turnout and 9.9 to
  the per-topic choice.

## Belief structure

At 50% turnout:

| Belief structure | Dilution, record | Bundling, record | Dilution, perfect | Bundling, perfect |
|---|---|---|---|---|
| One factor (0.87) | +8.3 [8.0, 8.6] {6.3, 10.0} | −1.9 [−2.1, −1.8] {−2.6, −1.3} | +11.7 [11.4, 12.0] {9.7, 13.7} | +0.9 [0.8, 1.0] {0.2, 1.5} |
| One strong factor (0.95) | +8.9 [8.6, 9.3] {7.0, 11.3} | −2.6 [−2.8, −2.5] {−3.4, −1.9} | +12.1 [11.8, 12.5] {10.1, 14.5} | +0.5 [0.4, 0.5] {−0.1, 1.1} |
| Two blocks of four | +7.3 [7.0, 7.5] {5.4, 8.9} | −0.9 [−1.0, −0.8] {−1.6, −0.2} | +11.2 [10.9, 11.5] {9.2, 12.9} | +1.5 [1.4, 1.5] {0.8, 2.0} |

- **Splitting by topic is worth more when views cut across topics.** With
  perfect information it adds 0.5 points when views lie close to one axis
  (0.95), 0.9 at the CES-matched 0.87, and 1.5 when topics form two blocks.
  By record its cost shrinks from 2.6 points to 0.9 over the same range.
- **Dilution stays the large step** under every belief structure.

`sweeps.csv` has every level, and each point's change against its baseline.

## Files

| File | What it holds |
|---|---|
| `README.md` | This file |
| `manifest.json` | The run's manifest: commit, uncommitted diff, beliefs file, every declared setting, environment |
| `points.csv` | The four points, their baselines and cities |
| `main.csv` | Every summary of the main run: each measure of each arrangement, and each declared difference |
| `sweeps.csv` | Each belief-structure point's own summaries and its change against its baseline: the five arrangements on five measures, and every difference on stand-in fidelity |
| `metadata.json` | Provenance and the hash of every file, local ones included |
| `cities.jsonl.gz` | Local only: every city's record, every measure as whole-number counts |
| `report.json.gz` | Local only: the run's own analysis, every measure of every point |

## Reproduce

```bash
python -m scripts.run_liquid_ladder run            # about 10 minutes on 14 workers
python -m eval.delegation_model_proxy publish      # --development for uncommitted code
python -m eval.delegation_model_proxy verify
```

`verify` checks every hash and the run's provenance; with the local files it
rebuilds the summaries and re-reads the report from the city records; with
the model benchmark's local city records too, it checks that every result
the two runs share (full turnout, 3, 4 and P4) is the same, city by city at
every level. On this run that check covers 15,136 city-level results and
finds no difference.
