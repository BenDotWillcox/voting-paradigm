# Demo 5: the liquid democracy model (model card)

**Status:** approved by Ben, 2026-12-08 (drafted 2026-12-07). Nothing has run.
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

## The start

The city starts as representative democracy with direct voting: on any past
question a resident may vote themself, and their ballot replaces their
representative's for them. Those direct votes are the record. Because turnout
is the same under every arrangement, they are the same ballots as v1's
direct-democracy history. The representatives vote on every past question, so
each resident also has a record of agreement with their own representative.

## Arrangements

| # | Arrangement | Role |
|---|---|---|
| 1 | Direct democracy: your own ballot, when you vote | Reference corner |
| 2 | Representative democracy: your representative's ballot, always | Reference: the status quo, and v1's comparator |
| 3 | Representative democracy with direct voting: your ballot when you vote, your representative's otherwise | The base every liquid arrangement builds on |
| 4 | Liquid democracy, representative fallback | The design the essay argues for |
| 5 | Liquid democracy, abstention fallback | Differs from 4 in one rule only |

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
  city's own records (empirical Bayes). v1 already borrowed strength across a
  pair's other topics and ranked candidates by the low end of an 80% interval
  (`choice.py`); this replaces or extends that, settled when it is built and
  recorded here. Trust in someone familiar is behaviour and goes in the
  trust-margin sweep.
- **A candidate's skipped votes.** v1 counted a past question the candidate
  skipped as a disagreement, because a delegation would not have represented
  you there. Under 4 your representative votes when your delegate skips, so
  there a skipped question counts as your representative's ballot; under 5 it
  counts as a disagreement. A candidate's estimate is then what delegating to
  them would have delivered under that arrangement, and someone who rarely
  votes is worth little more than your representative.
- **Chains and loops.** Delegation is transitive. On a loop, each member
  decides directly.
- **Delegates vote at their own rate.**

The one difference: when nobody casts a delegated vote (your delegate, and
anyone they passed it on to, did not vote, or a loop's members did not vote),
under 4 your representative's ballot counts, and under 5 nothing does.

## Measures

- **Stand-in fidelity (lead measure).** On the questions a resident does not
  vote on, the share where the ballot counted for them matches what they would
  have chosen. This is where the arrangements differ, since on every other
  question everyone's own ballot counts. Under direct democracy it is 0.
- **Best possible stand-in.** Stand-in fidelity when residents choose with
  perfect knowledge: per topic, the candidate who would deliver the most
  agreement given everyone's true views and voting rates, under the same rule
  of beating the representative. The choice is made on a large separate set of
  questions, so it is not fitted to the scored ones. Three numbers then split
  the result: the best possible stand-in, the stand-in found by record, and the
  representative. The gap between the first two is the cost of finding
  delegates from records; any better way of finding people can at most close
  it.
- **Fidelity.** The same over all questions.
- **No ballot and against.** Shares of questions with no ballot counted, and
  with a ballot against the resident.
- **Delegation reach.** The share of resident-topics delegated to someone.
- **Overhead, described.** The questions that come to you to decide: a loop
  that comes back to you, and others' votes that reach you. With a
  representative fallback, nothing is left undone if you do nothing, so
  overhead stops being a burden. That is a property of the design, and the
  essay can say so.
- **Concentration.** The largest single decider's share of a question's
  votes, on average and in a city's worst question.
- **Lost delegated votes** (arrangement 5) and **loop share**.
- **Outcome agreement.** How often the winner matches the full-turnout winner.
- **The low end.** Stand-in fidelity for residents with a light record (voted
  on under 10% of past questions) and with none.

## Scenarios

Fixed now, before any run:

- The dial: every level from 10% to 90%, plus everyone voting.
- All 200 cities for averages, with 95% intervals across cities reported as
  the spread of the model's cities, not as a test.
- One example city (city 1) for the figures that follow a resident or a vote.
- Text quotes 50% turnout where it names one level.

## Sweeps

Each changes one assumption, runs on 48 cities across the whole dial, and is
reported as curves. The first four reuse v1's sweep families and values; the
last three are new.

| Sweep | Values (main run in bold) | What it shows |
|---|---|---|
| Record length per topic | 10, 20, **50**, 100 | How long a city should run as representative democracy before delegation pays |
| How unevenly people vote (turnout logit SD) | 1.0, **2.81 (Geneva)**, 3.5 | How much of the gain comes from frequent voters standing in for rare ones |
| Belief structure | **fitted (CES)**, one factor matched to CES (0.87), one strong factor (0.95), two blocks of four | Whether per-topic delegation needs views that are not all on one axis |
| City size (candidates to choose from) | 200, **500**, 1,000 residents | Whether a larger pool of candidates helps, while each representative still serves 100 |
| Interest-driven turnout | **none**, residents vote mostly on the topics they care about | Whether choosing by record still works when you delegate where your own record is thinnest |
| Router error | **exact**, the router test's rates at 70% with misdirected votes going to a related topic, the same with a random topic, three times those rates with a related topic | Whether the routing errors of categories in people's own words erase the gain |
| Trust margin | candidate must beat the representative by **0**, 5 or 10 points, and one point where each resident has their own margin | How much better a stranger must look before people leave someone they know |

**City size.** v1 called this sweep "districts": a city has 2, 5 or 10
districts of 100 residents, each electing one representative. Delegates can be
anyone in the city and every question is city-wide, so what changes is how
many people you can choose a delegate from (199, 499 or 999), not anything
about districts. More candidates make a close match likelier to exist, and also
make the best-looking one likelier to look good by luck; the best-possible
stand-in separates the two.

**Interest-driven turnout.** Each resident gets a level of interest in each
topic and is more likely to vote on the topics they care about, with their
overall rate unchanged. Their record is then long on some topics and thin on
others, and the questions they miss gather in the topics where they know least
about candidates. That is the realistic case for delegation. The sweep cannot
show whether people's views on topics they care little about are less settled;
that would need a further assumption. How strongly interest drives turnout
comes from data if a source is found; otherwise two strengths are swept and
both reported.

**Router error** stands in for categories in people's own words. The model's
views come in eight topics, so it cannot hold the categories people would
write; it borrows the router test's error rates instead, measured on 30
voter-style categories, broad and narrow, at the app's threshold of 0.7. Two
mistakes are drawn: a delegable question kept with the representative (false
keep), and a question sent to your delegate for a different topic (false
delegation).

- **Errors fall on particular questions.** In the router test every error came
  from 15 of its 68 questions; the other 53 were routed correctly for every
  voter. So each model question is confusing or not, in the router test's
  proportion, and errors are drawn only on confusing ones, at rates that keep
  the measured averages. A confusing question then misleads many residents at
  once, which matters for outcomes, rather than spreading errors evenly.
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
- Deliberation and the other work representatives do.

## Follow-up questions

Ideas the model raises but does not test. The essay may pose them as open
questions:

- **Better ways to find a stand-in.** Longer records, delegate statements,
  endorsements, friends and colleagues, recommendations. The best-possible
  stand-in bounds what any of them could add. A ranking by your own visible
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
  sweep points about five hours. The sweeps above have 17 or 18 points,
  depending on whether a source fixes how strongly interest drives turnout,
  and the best-possible stand-in adds a large separate set of questions per
  city.
- `scripts/build_liquid_story.py` reads the new outputs. v1's data stays for
  `/liquid/study`.
- The essay's Part 1 is rebuilt on the model. v1's verdict box and "Why the
  gate was the wrong test" move to the study page.

## Decided

- **Cities (2026-12-07).** v1's 200 primary cities and seeds. With no verdict
  there is no test to have tuned to them, and comparisons with v1 are paired.
  The representatives' votes on past questions are new seeded draws.
- **No backup delegate (2026-12-07).** Ranked delegation stays out, so the
  model changes as few things at once as possible.
- **Best possible stand-in (2026-12-08).** Reported beside the stand-in found
  by record and the representative.
- **New sweep points (2026-12-08).** Interest-driven turnout, and a trust
  margin that differs between residents.
- **District-only questions (2026-12-08).** Left for later; noted under
  follow-up questions.
- **Which sweeps reach the essay (2026-12-08).** Decided after the results,
  for what they show, whether it favours liquid democracy or cuts against it.
  Every sweep is published on the study page.
- **Correcting for luck (2026-12-08).** Empirical-Bayes shrinkage before
  comparing a candidate with the representative (see Arrangements).
- **A candidate's skipped votes (2026-12-08).** Count as the representative's
  ballot under arrangement 4 and as a disagreement under 5 (see Arrangements).
- **Interest strength (2026-12-08).** From data if a source is found;
  otherwise two strengths, both reported.
- **Router errors (2026-12-08).** The router sweep as written under Sweeps. A
  second router collection on the model's eight topics was dropped: eight
  fixed topics are the fixed-list design, where the city can file each
  question once by hand, so it would not measure the essay's proposal.
- **Adversarial router test (2026-12-08).** Planned after the model runs, as
  its own small router test; described under follow-up questions. Like every
  paid run, it needs Ben's approval.

## Open decisions

None.

## Revisions

None yet. Any change after approval is recorded here, dated, with its reason.
