# Demo 5: the liquid democracy model (model card)

**Status:** approved by Ben, 2026-12-08 (drafted 2026-12-07), and revised
on 2026-12-08 and 2026-12-09 (see Revisions). The main and sweep runs are
published in `eval/benchmarks/delegation_model_v1`; the personal proxy
(Revision 11) runs in its own ladder run, `eval/benchmarks/delegation_model_proxy_v1`,
and on the record-length and judging points in a second, the record run
(Revision 12), `eval/benchmarks/delegation_model_proxy_record_v1`.
This card is now fixed: the runs below are the only source of numbers for
`/liquid`, and any later change is a dated revision at the end of this file.

## What this is

A fixed, versioned model of a city, used to show what each way of building
liquid democracy does. It is not a hypothesis test: there is no verdict, no
pass/fail margin and no gate. Every claim in the essay is phrased as what
happens *in this model*, and the sweeps show which conclusions depend on which
assumption.

The declared test, v1 (`eval/benchmarks/delegation_frontier_v1`), stays
published on `/liquid/study` as it is. The essay mentions it briefly where it
is relevant. The change of approach comes from what building the demo taught
us about liquid democracy: your own vote should always count when you cast
it, and overhead describes the system rather than harming anyone. It is not a
response to v1's results; v1's liquid democracy did well against its declared
comparator on fidelity.

Strict, pre-declared rigor stays where something real is measured: the router
evaluation (a real model's real errors, `eval/benchmarks/delegation_router_v1`)
and demo 2.

## The city

Unchanged from v1 (`prompts/demo-5-liquid-democracy.md`, "Population model"),
and run on v1's 200 primary cities, the same seeds, so the essay's example city
and everything built on it carry over.

- **Residents.** 500 in 5 districts. Their views come from the model fitted to
  the CES 2024 survey (`delegation/comparison/beliefs.py`): 8 topics, with
  dimensionality and correlation taken from the data.
- **Questions.** 50 past questions per topic make the record; 20 per topic (160
  in all) are scored.
- **Turnout.** Each resident votes at their own rate. How unevenly people vote
  is matched to Geneva (Sciarini and colleagues, 2016); the average is set by
  the dial, 10% to 90%, plus everyone voting. Turnout does not depend on
  opinion, and a resident votes at the same rate under every arrangement.
- **Representatives.** One per district, elected by plurality on honest
  platforms, voting sincerely at the office-holder rate. This favours
  representative democracy, which keeps comparisons with it conservative.
- **Filing.** Every question is filed under its own topic exactly: the
  fixed-list design, in which the city files each question once under a
  public list of topics. The essay proposes categories in people's own words,
  filed by a decision model; its routing errors are a sweep (below).
- **Your own ballot always matches you.** A delegate who knows more than you is
  not modelled.
- **Who can be chosen.** Only residents willing to serve publish their voting
  records and can be chosen as delegates. Every resident sees their own record
  and judges candidates against it; the record of anyone not willing to serve
  stays private to them. In the main run every resident is willing to serve;
  a sweep point makes it a fifth of them.

## The start

The city starts as representative democracy with direct voting: on any past
question a resident may vote themself, and their ballot replaces their
representative's for them. Those direct votes are the record. Because turnout
is the same under every arrangement, they are the same ballots as v1's
direct-democracy history. The representatives take part in past questions at
the office-holder rate (0.96), so each resident also has a record of agreement
with their own representative.

## Arrangements

| # | Arrangement | Role |
|---|---|---|
| 1 | Direct democracy: your own ballot, when you vote | Reference corner |
| 2 | Representative democracy: your representative's ballot, always | Reference: the status quo, and v1's comparator |
| 3 | Representative democracy with direct voting: your ballot when you vote, your representative's otherwise | The base every liquid arrangement builds on |
| 4 | Liquid democracy, representative fallback | The design the essay argues for |
| 5 | Liquid democracy, abstention fallback | Differs from 4 in two ways: the fallback, and how a candidate's skipped votes count when choosing |
| Proxy | Personal proxy, representative fallback: one delegate for every topic, chosen on the whole record | Separates the two things 4 changes against 3 (Revision 11) |

Rules shared by 4 and 5:

- **Your vote comes first.** On any question you vote on, your own ballot
  counts, whoever you have delegated to.
- **Delegating.** Per topic, to the candidate whose record agrees with yours
  best. Agreement with a candidate and with your representative is counted on
  the same questions, the ones you voted on, so both estimates rest on the same
  evidence. You delegate only if the best candidate's estimate beats your
  representative's; otherwise the topic stays with your representative. There
  is no acceptance level tuned to an overhead cap. Because the bar is your own
  representative on that topic, it moves with how well they represent you
  there: where they vote badly against you, a moderately aligned candidate
  clears it, and where they represent you well, a candidate must do better
  still.
- **Correcting for luck.** The best of hundreds of candidates looks better
  than they are, partly by luck, while your representative is one fixed
  person; both estimates rest on the same questions, so selection is the
  asymmetry, not certainty. Before comparing, each estimate is shrunk towards
  what is typical: candidates towards how well residents agree with each other
  on that topic, the representative towards how well residents agree with
  their own representative. How strongly to shrink is estimated from the
  city's own records (empirical Bayes). Trust in someone familiar is
  behaviour and goes in the trust-margin sweep.

  *The method (settled 2026-12-08).* For each resident and topic, an estimate
  starts as a share: of the past questions on that topic the resident voted
  on, how many the person's ballot matched theirs (counting a candidate's
  skipped questions as the arrangement says, below). It is then pulled
  towards the typical share: a candidate's towards how often two residents
  agree on that topic, the representative's towards how often residents agree
  with their own representative on that topic. The more residents' agreement
  genuinely varies on a topic, the less it pulls; the fewer of the resident's
  own votes it rests on, the more it pulls. Technically: one beta-binomial
  model per topic for candidate pairs and one for resident-representative
  pairs, fitted separately for arrangements 4 and 5; its mean is the pooled
  match share and its strength maximises the marginal likelihood of every
  pair's counts (a composite likelihood, since pairs share questions). The
  posterior means are compared. A resident delegates to the candidate with
  the highest corrected estimate if it beats their representative's corrected
  estimate (plus the trust margin, 0 in the main run). A resident with no vote
  of their own on a topic keeps it with their representative, since they have
  nothing to rank candidates by. This replaces v1's rule, which ranked
  candidates by the low end of an 80% interval and borrowed strength from a
  pair's other topics (`choice.py`). The results report, for the delegates
  chosen, the corrected estimate beside the agreement they deliver on the
  scored questions, to check that the correction works.

  *Judged per topic only, by choice.* The main run judges a candidate on a
  topic by their record on that topic alone, with no borrowing from other
  topics. This is deliberate, not a limit of records: judging someone on one
  topic by how they vote on others rewards general agreement and nudges people
  towards one all-purpose delegate. That re-bundles issues the way party
  sorting does (Cohen 2003; Lenz 2012; to be verified before citing), and
  unbundling is the point of liquid democracy. A sweep point judges candidates
  by their other topics as well, and a bundling measure shows the trade-off:
  fidelity lost on thin topics under per-topic judging, against re-bundling
  under the other rule.
- **A candidate's skipped votes.** v1 counted a past question the candidate
  skipped as a disagreement, because a delegation would not have represented
  you there. Under 4 your representative votes when your delegate skips, so
  there a skipped question counts as your representative's ballot; under 5 it
  counts as a disagreement. A candidate's estimate is then what delegating to
  them would have delivered under that arrangement, and someone who rarely
  votes is worth little more than your representative.
- **Chains and loops.** Delegation is transitive, and whoever votes keeps the
  decision: a delegated vote passes from your delegate to theirs and stops at
  the first person who votes, whose ballot counts for you. On a loop, each
  member decides directly. (Settled 2026-12-08: this is the account app's
  rule, `graph.resolve_question` with the people who vote keeping the
  decision.)
- **Delegates vote at their own rate.**

The two arrangements differ in two ways. The first is the fallback: when
nobody casts a delegated vote (your delegate, and anyone they passed it on to,
did not vote, or a loop's members did not vote), under 4 your own
representative's ballot counts, or no ballot if your representative is absent
too, and under 5 nothing does. The second is how a candidate's skipped votes
count when choosing (above), so the two arrangements can choose different
delegates.

**The personal proxy (Revision 11).** Liquid democracy changes two things
against arrangement 3. Choosing your own stand-in removes *dilution*: a
representative is shared with, and elected by, the whole district. Choosing
one per topic removes *bundling*: one stand-in decides every topic. The
personal proxy makes only the first change. Each resident hands every topic to
one person, under arrangement 4's rules with every topic pooled into one
record: your own vote first; the same luck correction, with one beta-binomial
prior over the pooled counts for candidate pairs and one for
resident-representative pairs; you delegate only if the best candidate's
corrected estimate beats your representative's, counted on the same
questions (plus the trust margin); a candidate's skipped votes count as your
representative's ballot; chains followed; the representative fallback. A
resident with no vote of their own keeps every topic with their
representative. The proxy sits between 3 and 4, so 3 to the proxy measures
dilution and the proxy to 4 bundling.

## Measures

- **Stand-in fidelity (lead measure).** On the questions a resident does not
  vote on, the share where the ballot counted for them matches what they would
  have chosen. This is where the arrangements differ, since on every other
  question everyone's own ballot counts, except under arrangement 2, where
  the representative's always does. Under direct democracy it is 0. With
  everyone voting there are no such questions, so it is reported as not
  applicable.
- **Perfect-information choice.** Stand-in fidelity when everyone chooses
  with perfect knowledge of everyone's views and voting rates, delegates
  further along a chain included: per topic, the candidate who would deliver
  the most agreement, under the same rule of beating the representative. The
  choice is made on a large separate set of questions, so it is not fitted to
  the scored ones. Three numbers then split the result: the
  perfect-information choice, the choice by record, and the representative.
  The gap between the first two shows what finding delegates from records
  costs. It is a benchmark, not a ceiling: the choice rule credits your
  representative when a delegate skips, though the vote really goes to the
  delegate's own delegate (the history has no chains to learn from), and
  another rule could change everyone's onward choices.
  The personal proxy has its own perfect-information choice: the same single
  choice of one person for every topic, made from each candidate's expected
  delivery averaged over topics, weighted by each topic's share of the scored
  questions, under the same rule of beating the representative's.
- **Dilution and bundling (Revision 11).** Stand-in fidelity read as a ladder:
  3, then the personal proxy by record, then 4, then the personal proxy and
  the per-topic choice with perfect information. Two steps split liquid
  democracy's difference from 3, each by record and with perfect
  information: 3 to the proxy (dilution) and the proxy to the per-topic
  choice (bundling, a step in fidelity, not the bundling measure below). The
  gap between each choice by record and its perfect-information counterpart
  shows what finding a stand-in from records costs each. The record run
  (Revision 12) reads the same ladder at the record-length points and the
  judging point, to show whether a longer record, or judging candidates on a
  topic by their other topics too, closes the per-topic choice's gap to the
  proxy.
- **What the fallback contributes.** Arrangement 4's delegations counted
  with arrangement 5's fallback. Against 4 this isolates the fallback itself;
  against 5, how skipped votes count when choosing.
- **Fidelity.** The same over all questions.
- **No ballot and against.** Shares of questions with no ballot counted, and
  with a ballot against the resident.
- **Delegation reach.** The share of resident-topics delegated to someone.
- **Bundling.** How many different people each resident's delegated topics go
  to, and the share of their delegated topics that go to their most-used
  delegate.
- **Against representative democracy with direct voting (arrangement 3).** On
  the questions a resident does not vote on, how often delegation turns a
  ballot against them into one that matches them, and the reverse; and the
  share of residents whose stand-in fidelity falls. Both are broken down by
  the length of the resident's record on the topic they delegated.
- **Overhead, described.** The questions that come to you to decide: a loop
  that comes back to you, and others' votes that reach you. With a
  representative fallback, a question you do nothing about still gets a
  ballot while your representative attends, so the fallback spares you acting
  on any given question. It does not spare you the effort of choosing,
  watching and keeping delegates, which the model does not measure.
- **Concentration.** The largest single decider's share of a question's
  votes, on average and in a city's worst question.
- **Lost delegated votes** (arrangement 5) and **loop share**.
- **Outcome agreement.** How often the winner matches the full-turnout winner.
- **The low end.** Stand-in fidelity for residents with a light record (voted
  on under 10% of past questions) and with none.

## Scenarios

Fixed now, before any run:

- The dial: every level from 10% to 90%, plus everyone voting. (Settled
  2026-12-08: v1's ten levels, 45% included so comparisons with v1 there stay
  paired; with everyone voting, representatives vote on every question too.)
- All 200 cities for averages, with 95% intervals across cities reported as
  the spread of the model's cities, not as a test. (Settled 2026-12-08: the
  middle 95% of city values, from the 2.5th to the 97.5th percentile; the
  uncertainty of each average is reported beside it, labelled as such.)
- Differences between arrangements city by city: every arrangement runs on
  the same cities, so each difference is also reported as the middle 95% of
  the per-city differences.
- One example city (city 1) for the figures that follow a resident or a vote.
- Text quotes 50% turnout where it names one level.

## Sweeps

Each changes one assumption, runs on 48 cities across the whole dial, and is
reported as curves. The first four reuse v1's sweep families and values; the
last five are new. There are 20 sweep points in all.

| Sweep | Values (main run in bold) | What it shows |
|---|---|---|
| Record length per topic | 10, 20, **50**, 100 | How long a city should run as representative democracy before delegation pays |
| How unevenly people vote (turnout logit SD) | 1.0, **2.81 (Geneva)**, 3.5 | How much of the gain comes from frequent voters standing in for rare ones |
| Belief structure | **fitted (CES)**, one factor matched to CES (0.87), one strong factor (0.95), two blocks of four | Whether per-topic delegation needs views that are not all on one axis |
| City size (candidates to choose from) | 200, **500**, 1,000 residents | Whether a larger pool of candidates helps, while each representative still serves 100 |
| Interest-driven turnout | **none**, residents vote mostly on the topics they care about | Whether choosing by record still works when you delegate where your own record is thinnest |
| Router error | **exact**, the router test's rates at 70% with misdirected votes going to a related topic, the same with a random topic, three times those rates with a related topic | Whether the routing errors of categories in people's own words erase the gain |
| Trust margin | candidate must beat the representative by **0**, 5 or 10 points, and one point where each resident has their own margin | How much better a stranger must look before people leave someone they know |
| How candidates are judged | **on the topic's record only**, also by their record on other topics | What judging by general agreement gains on thin topics, against how much it re-bundles delegations |
| Who is willing to serve | **everyone**, a fifth of residents chosen at random | Whether delegation still works when few residents publish their records, and how concentrated it becomes |

**City size.** v1 called this sweep "districts": a city has 2, 5 or 10
districts of 100 residents, each electing one representative. Delegates can be
anyone in the city and every question is city-wide, so what changes is how
many people you can choose a delegate from (199, 499 or 999), not anything
about districts. More candidates make a close match likelier to exist, and also
make the best-looking one likelier to look good by luck; the
perfect-information choice separates the two.

**Interest-driven turnout.** Each resident gets a level of interest in each
topic and is more likely to vote on the topics they care about, with their
overall rate unchanged. Their record is then long on some topics and thin on
others, and the questions they miss gather in the topics where they know least
about candidates. That is the realistic case for delegation. The sweep cannot
show whether people's views on topics they care little about are less settled;
that would need a further assumption. How strongly interest drives turnout
comes from data if a source is found; otherwise two strengths are swept and
both reported.

*Settled 2026-12-08: two strengths.* No usable source was found. Swiss
registers record whether a citizen voted on a ballot day, which carries
several measures on different topics, and surveys ask how important a
proposal was one ballot day at a time; none gives how much one person's
turnout varies between topics. Each resident's interest in each topic is a
seeded draw, independent of their views, and raises their rate on that topic
on the logit scale with a spread of 1.0 (moderate) or 2.0 (strong), their
overall rate held exactly. Someone who votes on half of all questions then
casts about 37% (moderate) or 44% (strong) of their votes on their two
favourite topics of eight, against 25% with no interest.

**Router error** stands in for categories in people's own words. The model's
views come in eight topics, so it cannot hold the categories people would
write; it borrows the router test's error rates instead, measured on 30
voter-style categories, broad and narrow, at the app's threshold of 0.7. Two
mistakes are drawn: a delegable question kept with the representative (false
keep), and a question sent to your delegate for a different topic (false
delegation).

- **Errors fall on particular questions.** In the router test, 15 of its 68
  questions had a misjudged question-category pair, and 12 of them caused
  errors among the test's sample voters; the other 53 had every pair judged
  correctly, so they route correctly for any voter. So each model question is
  confusing or not, in the router test's proportion (15 of 68), and errors are
  drawn only on confusing ones, at rates that keep the measured averages. A
  confusing question then misleads many residents at once, which matters for
  outcomes, rather than spreading errors evenly.
- **Each rate applies where it was measured** (settled 2026-12-08). In the
  router test all 21 false keeps happened when the voter held a category the
  question belonged to (21 of 309 such cases), and all 4 false delegations
  when they held none (4 of 235). So a false keep is drawn only on a topic you
  delegated, and a false delegation only on a topic you kept with your
  representative while delegating some other topic. Each person's routing
  applies to every vote that passes through them, as in the app.
- **Where a misdirected vote goes is bracketed.** It is decided by someone you
  chose for another topic, so it costs less when the two topics are related,
  because views on related topics move together. Too few false delegations
  were seen (four) to say where they go, so two points bracket it: a related
  topic, chosen in proportion to how closely views on the two topics move
  together in the CES fit, and a random one. In the CES fit views on most
  topics move together strongly, so the two may differ little.
- **The threefold point** gives headroom: the router test's questions and
  categories were written by one author, and real ones are messier.

This is a rough guide, not a measurement of real use. Real error rates need
the categories real people write (see follow-up questions).

**Trust margin** is behaviour, not evidence: it applies after the correction
for luck. The per-resident point draws each resident's margin evenly between
0 and 10 points. That spread is not grounded in data, so it is a single point.

**How candidates are judged.** The main run judges a candidate on a topic by
that topic's record alone (see "Judged per topic only, by choice"). This point
judges them by their other topics as well, in two levels: the topic estimate
is pulled towards the pair's agreement on the other topics, which is itself
pulled towards the topic's typical agreement. Both strengths are estimated
from the city's records, and the representative's estimate gets the same
treatment. With the bundling measure it shows the trade-off between fidelity
on thin topics and delegations gathered on one all-purpose delegate.

**Who is willing to serve.** A fifth of residents, chosen at random and the
same at every level of the dial, publish their records and can be chosen; the
rest still judge candidates against their own records and can delegate.
Choice by record and the perfect-information choice both choose among the
willing only. Fidelity and concentration are the measures to read.

## What the model cannot tell

These need real people, and the essay lists them as open:

- Turnout that responds to the system. A later study, built around designing
  a simple app, asks whether complexity makes people stop voting.
- Whom people actually trust and choose, beyond voting records.
- Strategic voting, campaigns and preferences that change.
- Delegates who know more than the people they vote for.
- The benefit of categories in your own words. Views in the model come in
  eight topics, so a narrower category cannot find a better-matched delegate
  than its topic does. The model shows routing's cost, not its benefit.
- Questions worded to mislead the router. The router sweep's errors are
  accidental. A proposer who words a question so that it reaches a different
  set of delegates would aim at close questions and at delegates who vote
  differently, so the effect could be larger than any sweep point.
- Turnout that depends on opinion.
- The effort of choosing, watching and keeping delegates.
- Deliberation and the other work representatives do.

## Follow-up questions

Ideas the model raises but does not test. The essay may pose them as open
questions:

- **Better ways to find a stand-in.** Longer records, delegate statements,
  endorsements, friends and colleagues, recommendations. The
  perfect-information choice is a benchmark for what they could add, not a
  ceiling. A ranking by your own visible
  record can be checked by anyone; opaque or steerable rankings could nudge
  people, and even the order of a list can.
- **Routing with categories real people write.** Any category list we write
  is one author's guess at how people phrase them. The app study can collect
  the categories people write and ask them whether each question routed to
  one belonged, so voters rather than an author label the router's errors.
- **Questions worded to mislead the router.** A proposal written so that it
  reaches, say, budget delegates instead of policing delegates could sway a
  close outcome. Fixed lists have the same weakness at the filing step, and
  ballot wording is already contested in practice: some US states have an
  official write each ballot title and let anyone challenge it in court (to be
  checked before citing). Possible defences: route on a neutral summary the
  city writes rather than the proposer's text; show every voter why a question
  went where it did, and let anyone contest it; read each question in several
  neutral rewordings and keep the vote with the voter when they route
  differently. A small adversarial router test, planned after the model, will
  measure the risk: reword router-test questions to steer them to a chosen
  wrong category without changing what they do, count how often the router
  follows, then try the defences.
- **District-only questions.** Questions decided by one district's residents,
  where you may still delegate to someone in another district who knows the
  subject. The model's questions are all city-wide.

## Building it

- New code lives outside `delegation/comparison/`, which stays exactly as v1
  ran it. The new arrangements import its population, history and choice
  machinery read-only.
- Outputs go to a new `eval/benchmarks/delegation_model_v1/`: summaries, CSVs
  and hashes are committed; city records stay local.
- Compute: v1's primary run was about an hour for 200 cities, and its 19
  sweep points about five hours. The sweeps above have 20 points, and the
  perfect-information choice adds a large separate set of questions per city.
  Timing one city suggests each level of the dial takes seconds, far less
  than in v1; the smoke run measures it.
- `scripts/build_liquid_story.py` reads the new outputs. v1's data stays for
  `/liquid/study`.
- The personal proxy (Revision 11) runs in its own run, the ladder
  (`delegation/model/ladder.py`, `scripts/run_liquid_ladder.py`): the
  arrangements of the dilution-and-bundling ladder on the main run's 200
  cities and the three belief-structure sweep points, at every level of the
  dial, published in `eval/benchmarks/delegation_model_proxy_v1/`. It repeats
  3, 4 and the per-topic perfect-information choice, and those results are the
  main and sweep runs' exactly, which the benchmark checks city by city. The
  story export adds the two proxy arrangements and their contrasts to
  `model.json` beside the existing results, which it leaves unchanged.
- The record run (Revision 12, `python -m scripts.run_liquid_ladder run
  --mode ladder_record`) runs the same ladder on the three record-length
  points and the judging point, with the main run's positions 1 to 48
  repeated as its baseline, published in
  `eval/benchmarks/delegation_model_proxy_record_v1/`. Its repeat of the main
  cities is checked equal to the ladder's records, and its 3, 4 and per-topic
  perfect-information choice to the sweep run's. The story export adds the
  proxy and the ladder's differences to those points' entries in
  `model.json`.
- The essay's Part 1 is rebuilt on the model. v1's verdict box and "Why the
  gate was the wrong test" move to the study page.

## Decided

- **Cities (2026-12-07).** v1's 200 primary cities and seeds. With no verdict
  there is no test to have tuned to them, and comparisons with v1 are paired.
  The representatives' votes on past questions are new seeded draws. (Settled
  2026-12-08: whether a representative attended a past question is read from
  that question's existing seeded draw at the office-holder rate, as v1 read
  representatives' attendance on scored questions.)
- **No backup delegate (2026-12-07).** Ranked delegation stays out, so the
  model changes as few things at once as possible.
- **Perfect-information choice (2026-12-08; renamed from "best possible
  stand-in", see Revisions).** Reported beside the choice by record and the
  representative.
- **New sweep points (2026-12-08).** Interest-driven turnout, and a trust
  margin that differs between residents.
- **District-only questions (2026-12-08).** Left for later; noted under
  follow-up questions.
- **Which sweeps reach the essay (2026-12-08).** Decided after the results,
  for what they show, whether it favours liquid democracy or cuts against it.
  Every sweep is published on the study page.
- **Correcting for luck (2026-12-08).** Empirical-Bayes shrinkage before
  comparing a candidate with the representative (see Arrangements). The
  method was settled the same day: a beta-binomial per topic, per topic only
  (see Arrangements).
- **A candidate's skipped votes (2026-12-08).** Count as the representative's
  ballot under arrangement 4 and as a disagreement under 5 (see Arrangements).
- **Interest strength (2026-12-08).** From data if a source is found;
  otherwise two strengths, both reported. No usable source was found, so two
  strengths are swept (see Sweeps).
- **Router errors (2026-12-08).** The router sweep as written under Sweeps. A
  second router collection on the model's eight topics was dropped: eight
  fixed topics are the fixed-list design, where the city can file each
  question once by hand, so it would not measure the essay's proposal.
- **Adversarial router test (2026-12-08).** Planned after the model runs, as
  its own small router test; described under follow-up questions. Like every
  paid run, it needs Ben's approval.
- **Details settled while building (2026-12-08).** Recorded in full in the
  build plan, items 17 to 22: everyone voting is v1's everyone-votes setting;
  the perfect-information choice applies the same trust margin, chooses among
  willing candidates only, and lets residents with no record choose; a
  related topic for a misdirected vote is weighted by how closely views on
  the two topics' typical questions move together in the CES fit; judging by
  other topics pulls a pair's agreement over all other topics towards the
  topic's typical agreement, then the topic estimate towards that; a falsely
  kept question gets the representative's ballot under both 4 and 5.
- **Judging per topic stays, and the essay says what it costs (2026-12-08).**
  The smoke run, on two development cities, suggested that judging
  candidates by their other topics too raises stand-in fidelity and gathers
  each resident's delegations on fewer people. Ben kept the per-topic rule:
  the principle holds even at some lost fidelity. The judging sweep is
  therefore one that reaches the essay, which states the design decision, why
  it was made and what it gives up, with the judging sweep's numbers from the
  runs (fidelity and bundling).

## Open decisions

None.

## Revisions

Any change after approval is recorded here, dated, with its reason, and the
body text above is updated to match.

**2026-12-08, from an outside review Ben accepted:**

1. **"Best possible stand-in" is renamed the perfect-information choice,**
   and everyone, delegates further along a chain included, chooses with
   perfect knowledge of views and voting rates under the same rule. The claim
   that any better way of finding people can at most close the gap is
   dropped: it is a benchmark, not a ceiling. Reason: when a delegate skips,
   the vote really goes to their own delegate, but the choice rule credits
   the representative (the history has no chains to learn from), and another
   rule could change everyone's onward choices.
2. **Arrangements 4 and 5 differ in two ways,** the fallback and how a
   candidate's skipped votes count when choosing, not in one rule only. A
   decomposition is added: arrangement 4's delegations counted with
   arrangement 5's fallback, which isolates what the fallback itself
   contributes. Reason: the two rules move together between 4 and 5, so
   comparing them alone cannot say which one made the difference.
3. **Representatives attend past questions at the office-holder rate
   (0.96),** not on every past question. A failed chain falls back to the
   resident's own representative, and if that representative is absent too
   there is no ballot. The overhead claim is narrowed: the fallback spares
   you acting on a given question. The effort of choosing, watching and
   keeping delegates is added to what the model cannot tell. Reason: the old
   wording contradicted the office-holder rate and claimed more for the
   fallback than the model shows.
4. **Who can be chosen is stated:** only residents willing to serve publish
   their records and can be chosen; a resident's own record is private to
   them. A sweep point has a fifth of residents, chosen at random, willing to
   serve, and reports fidelity and concentration. Reason: the card assumed
   every record public without saying so.
5. **Measures against arrangement 3 are added:** how often delegation turns
   a ballot against a resident into one that matches them, and the reverse,
   and the share of residents whose stand-in fidelity falls, both broken down
   by the length of the resident's record on the topic they delegated.
   Reason: averages can hide residents whom delegation makes worse off.
6. **Small fixes:** stand-in fidelity is not applicable with everyone voting,
   and the statement that everyone's own ballot counts whenever they vote
   excepts arrangement 2. Reason: precision.
7. **The router sentence is tightened:** 15 of the router test's 68 questions
   had a misjudged question-category pair, and 12 of them caused errors among
   its sample voters. Reason: checked against the recorded judgments.

**2026-12-08, Ben's decisions on the build plan
(`prompts/demo-5-model-build.md`):**

8. **Candidates are judged per topic only, by choice,** with the reason
   recorded under Arrangements. A sweep point judges them by their record on
   other topics as well, and a bundling measure is added. Reason: judging
   someone on one topic by their other topics rewards general agreement and
   re-bundles issues, which liquid democracy sets out to undo; the sweep
   point and the measure show what that choice costs and what it prevents.
9. **Differences between arrangements are also reported city by city,** as
   the middle 95% of per-city differences. Reason: every arrangement runs on
   the same cities, so the per-city differences show how consistently one
   arrangement differs from another.
10. **The sweeps grow from 18 to 20 points** (items 4 and 8), and the compute
    note is updated.

**2026-12-09, the personal proxy (Ben's request, for the essay's revised
thesis):**

11. **Two arrangements are added: the personal proxy, by record and with
    perfect information.** Each resident hands every topic to one person,
    chosen by agreement over their whole record (every topic pooled), under
    arrangement 4's rules: your own vote first, the same luck correction
    (one beta-binomial prior over the pooled counts for candidate pairs, one
    for resident-representative pairs), delegating only if the candidate's
    corrected estimate beats the representative's on the same questions,
    chains followed, the representative fallback. The perfect-information
    proxy makes the same single choice from each candidate's expected
    delivery averaged over topics, weighted by each topic's share of the
    scored questions (equal in every point run). Reason: liquid democracy
    changes two things against arrangement 3, and comparing 4 with 3 cannot
    say which one makes the difference. Choosing your own stand-in removes
    dilution (a representative shared with, and elected by, the district);
    choosing one per topic removes bundling (one stand-in for every topic).
    The proxy sits between them, so 3 to the proxy measures dilution and the
    proxy to 4 bundling, under records and under perfect information. v1's
    pre-freeze check on CES respondents suggested most of the gain is the
    first step, and the model had no arm to show it. The two arrangements run
    in their own run, the ladder (`delegation/model/ladder.py`), on the main
    run's 200 cities and the three belief-structure points, at every level of
    the dial, published as `eval/benchmarks/delegation_model_proxy_v1`. The
    main and sweep runs stay as published; the ladder's 3, 4 and per-topic
    perfect-information choice are theirs exactly, which the benchmark checks
    city by city.

**2026-12-09, how much the record tells (Ben's request, after Revision 11's
results):**

12. **The ladder runs on the record-length points and the judging point,**
    in a second run, the record run. Reason: in the main run, choosing by
    record, the per-topic choice fell short of the proxy at every level,
    while with perfect information it was slightly ahead. A topic's record
    is an eighth of the record the proxy pools, so the shortfall may come
    from too little information about candidates rather than from views
    lining up. The record-length points (10, 20 and 100 past questions per
    topic) show whether a longer record closes it, and the judging point
    (candidates judged on a topic by their other topics too) whether
    borrowing strength from other topics does. At the judging point only
    arrangement 4's choice changes; the proxy and both perfect-information
    choices are the main run's. The run repeats the main run's positions 1
    to 48 as its own baseline, checked equal to the ladder's records, and is
    published as `eval/benchmarks/delegation_model_proxy_record_v1`. The
    ladder itself is unchanged, and was made again from the commit that
    holds its code (`f528422`), with the same results.
