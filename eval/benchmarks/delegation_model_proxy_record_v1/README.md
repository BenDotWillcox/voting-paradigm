# The liquid democracy model, v1: the ladder's record run

A second run of the ladder in
[`delegation_model_proxy_v1`](../delegation_model_proxy_v1/README.md): the
personal proxy beside representative democracy with direct voting (3),
liquid democracy (4) and their perfect-information counterparts, read on how
much the record tells about candidates (the model card,
[`prompts/demo-5-model.md`](../../../prompts/demo-5-model.md), Revision 12).
It is a model, not a hypothesis test: every reading below is what happens
*in this model*.

In the main run, choosing by record, the per-topic choice (4) falls short of
the proxy at every level of the dial, while with perfect information it is
slightly ahead. A topic's record is an eighth of the record the proxy pools.
This run asks whether that shortfall closes with a longer record, or when
candidates are judged on a topic by their other topics too.

It is a simulation: no participant data, no model calls, no real voters.
**This is a development run**: it was made from uncommitted code on top of
commit `f528422`, and `metadata.json` records it as such
(`"development": true`). It is to be made again from the commit that holds
the code before it is published; the code is deterministic, so the numbers
will not change. The run took 21.6 minutes on 14 workers: about 23 seconds
per city on one worker for the baseline and the record-length points, and
about 4.7 minutes for a judging city, whose two-level correction is fitted
again at every level of the dial.

## What was run

The ladder's five arrangements (`delegation/model/ladder.py`), as in the
ladder run: 3, the personal proxy by record, 4, the personal proxy with
perfect information, and P4.

- **Record length:** the model's three record-length points, 10, 20 and 100
  past questions per topic, against the main run's 50 (primary positions 1
  to 48). Only the history changes: the cities, their residents and the
  questions measured are the main run's.
- **Judging:** the model's judging point. A candidate's agreement on a topic
  is pulled towards their agreement on the other topics, which is itself
  pulled towards the topic's typical agreement (`corrected_two_level`),
  instead of being judged on that topic's record alone. Only 4's choice
  changes; the proxy, 3 and both perfect-information choices are the main
  run's.
- **Baseline:** the main run's first 48 cities, run again here so each point
  is compared with its baseline city by city, as in the model's sweeps.
  They are the ladder run's cities exactly (checked, below).
- **Every summary** is the mean over cities with the uncertainty of that
  mean (a 95% t-interval, in square brackets) and the middle 95% of cities
  (2.5th to 97.5th percentile, in braces). Differences are taken city by
  city: dilution is the proxy minus 3, bundling is 4 minus the proxy.

Numbers are stand-in fidelity (on the questions a resident does not vote on,
the share where the ballot counted for them matches what they would have
chosen), in percent or percentage points, rounded to one decimal, from
`main.csv` and `sweeps.csv`.

## The ladder by record length

Fidelity in percent, by past questions per topic (the main run has 50),
on the same 48 cities:

| Turnout | Record per topic | 3 | Proxy | 4 |
|---|---|---|---|---|
| 10% | 10 | 60.1 | 63.1 | 61.1 |
| 10% | 20 | 60.1 | 64.3 | 61.7 |
| 10% | 50 (main run) | 60.1 | 65.9 | 63.0 |
| 10% | 100 | 60.1 | 67.3 | 64.2 |
| 50% | 10 | 60.2 | 69.2 | 64.4 |
| 50% | 20 | 60.2 | 71.0 | 66.3 |
| 50% | 50 (main run) | 60.2 | 73.1 | 69.1 |
| 50% | 100 | 60.2 | 74.5 | 71.0 |
| 90% | 10 | 60.4 | 73.5 | 68.3 |
| 90% | 20 | 60.4 | 74.9 | 70.5 |
| 90% | 50 (main run) | 60.4 | 76.4 | 73.3 |
| 90% | 100 | 60.4 | 77.3 | 75.0 |

The two steps by record:

| Turnout | Record per topic | Dilution, record | Bundling, record |
|---|---|---|---|
| 10% | 10 | +3.0 [2.7, 3.4] {1.3, 5.6} | −2.0 [−2.3, −1.8] {−3.6, −0.9} |
| 10% | 20 | +4.2 [3.8, 4.6] {2.6, 6.3} | −2.5 [−2.7, −2.3] {−3.9, −1.6} |
| 10% | 50 (main run) | +5.9 [5.4, 6.3] {3.7, 8.9} | −2.9 [−3.2, −2.7] {−4.3, −1.8} |
| 10% | 100 | +7.2 [6.7, 7.8] {4.3, 10.2} | −3.1 [−3.3, −2.8] {−4.6, −1.8} |
| 50% | 10 | +9.0 [8.3, 9.7] {5.6, 13.5} | −4.9 [−5.1, −4.6] {−6.5, −3.4} |
| 50% | 20 | +10.8 [10.1, 11.5] {7.2, 15.1} | −4.8 [−5.0, −4.5] {−6.2, −3.3} |
| 50% | 50 (main run) | +12.8 [12.1, 13.6] {9.4, 17.0} | −4.0 [−4.2, −3.8] {−5.1, −3.1} |
| 50% | 100 | +14.3 [13.6, 15.1] {10.5, 19.1} | −3.6 [−3.7, −3.4] {−4.7, −2.8} |
| 90% | 10 | +13.1 [12.3, 13.9] {8.4, 18.2} | −5.2 [−5.5, −4.9] {−6.7, −3.2} |
| 90% | 20 | +14.5 [13.7, 15.2] {9.9, 18.4} | −4.4 [−4.6, −4.1] {−5.9, −2.8} |
| 90% | 50 (main run) | +16.0 [15.2, 16.7] {11.8, 20.1} | −3.1 [−3.3, −2.8] {−4.3, −1.7} |
| 90% | 100 | +17.0 [16.2, 17.7] {12.4, 21.3} | −2.3 [−2.5, −2.2] {−3.6, −1.7} |

Perfect information does not read the record, so the perfect-information
steps are the same at every record length:

| Turnout | Perfect proxy | P4 | Dilution, perfect | Bundling, perfect |
|---|---|---|---|---|
| 10% | 75.0 | 76.1 | +15.0 [14.3, 15.7] {10.8, 20.0} | +1.1 [1.0, 1.2] {0.5, 1.6} |
| 50% | 78.2 | 79.0 | +17.9 [17.2, 18.7] {14.1, 22.6} | +0.8 [0.7, 0.9] {0.2, 1.3} |
| 90% | 78.8 | 79.3 | +18.4 [17.6, 19.1] {14.0, 22.2} | +0.6 [0.5, 0.7] {−0.3, 1.3} |

- **Per-topic choice by record never breaks even with the proxy in this
  run.** At every record length from 10 to 100 past questions per topic, and
  at every level of the dial, 4 falls short of the proxy, with the interval
  of the mean below zero.
- **A longer record narrows the shortfall at 50% turnout and above.** At 90%
  it shrinks from 5.2 points with 10 past questions per topic to 2.3 with
  100; at 50%, from 4.9 to 3.6. At 10% turnout it grows instead, from 2.0 to
  3.1, and between 20% and 40% it moves by less than a point.
- **With perfect information the per-topic choice is ahead,** by 0.6 to 1.1
  points, so a long enough record would reverse the sign somewhere above 100
  past questions per topic. This run does not locate that point.
- **A longer record helps the proxy too.** Dilution by record at 50% grows
  from 9.0 points with 10 past questions per topic to 14.3 with 100, against
  17.9 with perfect information.

`sweeps.csv` has every level, and each point's change against the baseline.

## Judging candidates by their other topics too

Fidelity in percent and bundling by record, on the same 48 cities, with
4's candidates judged on each topic's record alone (the main run) and
with that record pulled towards their agreement on the other topics (the
judging point):

| Turnout | Proxy | 4, per topic only | 4, also by other topics | Bundling, per topic only | Bundling, also by other topics |
|---|---|---|---|---|---|
| 10% | 65.9 | 63.0 | 64.7 | −2.9 [−3.2, −2.7] {−4.3, −1.8} | −1.3 [−1.4, −1.1] {−2.2, −0.3} |
| 50% | 73.1 | 69.1 | 72.5 | −4.0 [−4.2, −3.8] {−5.1, −3.1} | −0.6 [−0.7, −0.5] {−1.1, −0.1} |
| 90% | 76.4 | 73.3 | 76.1 | −3.1 [−3.3, −2.8] {−4.3, −1.7} | −0.3 [−0.4, −0.2] {−1.2, 0.6} |

- **Judging by other topics too closes most of bundling's cost.** 4 gains
  1.7 points at 10% turnout, 3.4 at 50% and 2.8 at 90%, and its shortfall
  against the proxy falls to 1.3, 0.6 and 0.3 points.
- **It does not overtake the proxy.** The interval of the mean stays below
  zero at every level of the dial; at 90% the middle 95% of cities spans
  zero.
- **It stays far from perfect information:** at 50%, 4 reaches 72.5% here
  against 79.0% for P4.

The model run reports what this judging gives up: it gathers each
delegator's topics on fewer people
([`delegation_model_v1`](../delegation_model_v1/README.md)).

## Files

| File | What it holds |
|---|---|
| `README.md` | This file |
| `manifest.json` | The run's manifest: commit, uncommitted diff, beliefs file, every declared setting, environment |
| `points.csv` | The five points, their baselines and cities |
| `main.csv` | Every summary of the main run's first 48 cities, the baseline: each measure of each arrangement, and each declared difference |
| `sweeps.csv` | Each record point's own summaries and its change against the baseline: the five arrangements on five measures, and every difference on stand-in fidelity |
| `metadata.json` | Provenance and the hash of every file, local ones included |
| `cities.jsonl.gz` | Local only: every city's record, every measure as whole-number counts |
| `report.json.gz` | Local only: the run's own analysis, every measure of every point |

## Reproduce

```bash
python -m scripts.run_liquid_ladder run --mode ladder_record     # about 20 minutes on 14 workers
python -m eval.delegation_model_proxy publish --mode ladder_record  # --development for uncommitted code
python -m eval.delegation_model_proxy verify --mode ladder_record
```

`verify` checks every hash and the run's provenance; with the local files it
rebuilds the summaries and re-reads the report from the city records; with
the model benchmark's local city records, it checks that every result the
two runs share (full turnout, 3, 4 and P4, at the judging point 4 under that
point's choice) is the same, city by city at every level; and with the
ladder's local city records, that the repeated main cities are the ladder's
exactly, every result included.
