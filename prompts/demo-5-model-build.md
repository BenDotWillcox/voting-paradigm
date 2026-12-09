# Demo 5 model: build plan

**Status:** approved by Ben, 2026-12-08, with changes: the five readings
below were approved, and Ben's further decisions and an outside review he
accepted were added to the model card (`prompts/demo-5-model.md`, Revisions
1-10). Slices 1 to 4 are built, the main and sweep runs were made on
2026-12-08 from commit `d823f3b`, slice 5 publishes them in
`eval/benchmarks/delegation_model_v1/`, slice 6 writes the story's
`public/data/liquid-story/model.json`, and the model's example city is
`public/data/liquid-story/model-city.json`.

This plan builds exactly what the model card describes. Where the card leaves
a detail to the build, the detail is settled below and recorded in the card,
dated. If any item below reads as a change to the card, it goes to the card's
Revisions section first, with Ben's agreement.

## What can be reused from v1

v1's comparison code (`delegation/comparison/`) stays exactly as it ran. The
new code imports these parts of it without changing them:

- **The city.** `beliefs.simulate_belief_city` and the CES fit, and the
  structural one-factor population (`population.simulate_population`) for the
  belief-structure sweep. Run on v1's 200 primary seeds, the cities come out
  byte for byte as v1's: the same residents, views, past questions, scored
  questions and turnout draws. A test checks this.
- **The election.** `arrangements.elect_representatives`, so each district
  elects the same representative as in v1.
- **The tie key.** The seeded order v1 uses to break ties between equally
  ranked candidates.
- **Counting the winner.** The same plurality count through `voting/`, with
  the same tie-break seed per question, so outcome agreement is comparable
  with v1.
- **Loops.** The resolution rule of the account app (`graph.resolve_question`)
  is the reference the new resolution is tested against.

What is new: the start (representatives' records), the choice rule (beat
your representative, corrected for luck), your own vote counting first, the
two fallbacks, the perfect-information choice, the new measures and the five
new sweep families.

## Build slices

Ben reviews text, not numbers. Each slice's code is shown to him before it is
committed; the numbers are checked here and reported to him in plain words.

1. **The model's arrangements.** The start, the choice rule with the
   correction for luck, chains and fallbacks, and the five arrangements. Done
   when the tests below pass, `mypy --strict` is clean, and one development
   city behaves as the card says (checked here, reported in plain words).
2. **The measures.** Every measure in the card: stand-in fidelity and the
   rest, the perfect-information choice, what the fallback contributes,
   bundling, the measures against arrangement 3, and per-city differences.
   Checked on development cities only (never the 200 cities, so nothing is
   seen early).
3. **The sweeps.** Twenty sweep points in nine families: the four carried
   over from v1 (record length, how unevenly people vote, belief structure,
   city size) and five new ones (interest-driven turnout, router error,
   trust margin, how candidates are judged, who is willing to serve). All
   twenty are declared in code before any run.
4. **The runner and the runs.** Resumable, one file per city, bound to one
   commit, as v1's was. A smoke run on development seeds first, checked here
   and summarised for Ben in plain words. Ben gives the go-ahead to start the
   main run (200 cities) and the sweeps (48 cities each), which then run in
   the background from committed code.
5. **Publishing.** `eval/benchmarks/delegation_model_v1/`: summaries, CSVs,
   a README and a hash manifest committed; city records Git-ignored and kept
   local, with their hashes in the manifest. A `verify` command rebuilds the
   summaries from the city records where they are present.
6. **Story data.** `scripts/build_liquid_story.py` writes a new
   `public/data/liquid-story/model.json` from the published summaries. The
   existing story files stay byte for byte the same (only the story's hash
   manifest gains the new entry), and no page reads the new file yet: the
   essay session decides what the page shows.

## Settled details

Items 1 to 5 were the plan's "needs your yes" points; Ben approved all five
on 2026-12-08. Items 6 onwards were in the plan he approved or come from the
card's revisions.

1. **Correcting for luck (approved; card, Arrangements).** For each resident
   and topic, each estimate starts as a share: of the past questions on that
   topic you voted on, how many the person's ballot matched yours. Under
   arrangement 4 a question the candidate skipped counts as your
   representative's ballot; under 5 it counts as a miss. The share is pulled
   towards what is typical: a candidate's towards how often two residents
   agree on that topic, your representative's towards how often residents
   agree with their own representative on that topic. How far it pulls is
   estimated from the whole city's records: with 40 of your votes on a topic
   it pulls a little, with 3 a lot. A candidate who matched you on 3 of 3
   looks perfect, but after the pull is worth little more than a typical
   resident. You delegate to the candidate with the highest corrected
   estimate if it beats your representative's corrected estimate.
   - *Technically:* a beta-binomial model per topic, one for candidate pairs
     and one for resident-representative pairs, fitted separately for
     arrangements 4 and 5; mean the pooled match share, strength by maximum
     marginal (composite) likelihood; posterior means compared.
   - *Per topic only, by choice.* Judging someone on one topic by their other
     topics rewards general agreement and nudges people towards one
     all-purpose delegate, re-bundling issues the way party sorting does.
     Item 12 adds the comparison point.
   - *Published check:* for the delegates chosen, the corrected estimate
     beside the agreement they deliver on the scored questions.

2. **Interest-driven turnout: two strengths (approved; card, Sweeps).** No
   usable source was found. Swiss registers record whether a citizen voted
   on a ballot day, which carries several measures on different topics
   (Sciarini and colleagues 2016; Dermont 2016); surveys ask how important a
   proposal was, one ballot day at a time (Goldberg and Sciarini 2021;
   Foellmi, Heim and Schmid 2025). So two strengths are swept. Someone who
   votes on half of all questions casts about 37% (moderate) or 44% (strong)
   of their votes on their two favourite topics of eight, against 25% with no
   interest; for someone who votes on a fifth, about 48% or 64%. Each
   resident's interest in each topic is a seeded draw, independent of their
   views; their rate on a topic rises with it on the logit scale (spread 1.0
   or 2.0), their overall rate held exactly. The same turnout draws are
   reused, so only which questions a resident votes on moves.

3. **Where a delegated vote goes (approved; card, Arrangements).** Whoever
   votes keeps the decision, as in the account app. Your vote passes from
   your delegate to their delegate and stops at the first person who votes.
   It fails if it reaches someone who kept the topic and did not vote, or
   goes round a loop of people none of whom voted. Then arrangement 4 counts
   your own representative's ballot (none if they are absent too), and 5
   counts nothing. Example: you delegate housing to Ana, who delegated it to
   Ben; on a housing question you skip, Ana's ballot counts if she votes,
   Ben's if she skips and he votes, and if both skip your representative's
   ballot counts under 4 and none under 5. Tested against the app's own
   `graph.resolve_question`.

4. **The dial (approved; card, Scenarios).** v1's ten levels (10% to 90%,
   with 45% kept so comparisons with v1 there stay paired), plus everyone
   voting, where representatives also vote on every question and stand-in
   fidelity is not applicable.

5. **The 95% intervals (approved; card, Scenarios).** The middle 95% of city
   values, from the 2.5th to the 97.5th percentile, with the uncertainty of
   each average reported beside it, labelled as such. Differences between
   arrangements are also reported city by city: the middle 95% of the
   per-city differences.

6. **Who can be a delegate.** Anyone willing to serve (everyone in the main
   run) except you and your own representative; delegating to your
   representative is the same as keeping the topic with them. A
   representative never delegates: their bar is themself. A resident with no
   vote of their own on a topic keeps it with their representative, because
   they have nothing to rank candidates by.

7. **Representatives' past votes (card, The start and Decided).**
   Representatives take part in past questions at the office-holder rate
   (0.96). Whether a representative attended a past question is read from
   that question's existing seeded draw, as v1 read representatives'
   attendance on scored questions. A representative's record as a possible
   delegate is that office record.

8. **Router error: what the measured rates apply to (card, Sweeps).** All 21
   of the router test's false keeps happened when the voter held a category
   the question belonged to (21 of 309 such cases), and all 4 false
   delegations when they held none (4 of 235). So a false keep is drawn only
   on a topic you delegated (the vote stays with your representative), and a
   false delegation only on a topic you kept while delegating some other
   topic (the vote goes to that topic's delegate). 15 of the test's 68
   questions had a misjudged question-category pair, and 12 of them caused
   errors among its sample voters; so each scored question is confusing with
   probability 15/68, and on confusing questions the rates are divided by
   15/68, which keeps the measured averages (31% false keeps and 8% false
   delegations on a confusing question; at three times the averages, 92% and
   23%). Each person's routing applies to every vote passing through them. A
   misdirected vote goes to one of your other delegated topics, in proportion
   to how closely views on the two topics move together in the CES fit (the
   related point) or with equal chance (the random point). Which questions
   are confusing, and every error draw, are seeded per city and the same
   across the dial and the arrangements.

9. **The perfect-information choice (card, Measures; Revision 1).** Everyone,
   delegates further along a chain included, chooses with perfect knowledge
   of views and voting rates: on 1,000 new questions per topic drawn from the
   same model (never the scored ones), the chance that a candidate's ballot
   matches yours, times how often they vote, plus, under arrangement 4, your
   representative's contribution when they skip. Delegate only if that beats
   what your representative delivers. Computed for arrangements 4 and 5,
   under every sweep's conditions, and scored on the same questions with the
   same chains and fallbacks. It is a benchmark, not a ceiling.

10. **What the fallback contributes (card, Measures; Revision 2).**
    Arrangement 4's delegations counted with arrangement 5's fallback: the
    same people chosen, but a vote whose chain finds nobody who voted counts
    for nothing. Against 4 it isolates the fallback; against 5, how skipped
    votes count when choosing.

11. **Measures against arrangement 3 (card, Measures; Revision 5).** On the
    questions a resident does not vote on and whose topic they delegated:
    the full table of what arrangement 3 counted for them (a matching ballot,
    a ballot against them, or none) against what the liquid arrangement
    counts, from which "against turned into matching" and the reverse are
    read; and, per resident and delegated topic, whether stand-in fidelity
    falls. Both are broken down by the resident's own past votes on that
    topic: 1 to 4, 5 to 9, 10 to 24, and 25 or more. The share of residents
    whose stand-in fidelity falls over all their questions is reported too.
    Computed for arrangements 4 and 5 and the perfect-information choice.

12. **How candidates are judged: the comparison point (card, Sweeps;
    Revision 8).** Two levels: a pair's agreement on the other topics is
    pulled towards the topic's typical agreement, and the topic estimate is
    then pulled towards that. Both strengths are estimated from the city's
    records (each by maximum marginal likelihood over every pair, as in item
    1), and the representative's estimate gets the same treatment.

13. **Bundling (card, Measures; Revision 8).** Per resident who delegates:
    how many different people their delegated topics go to, and the share of
    their delegated topics going to their most-used delegate.

14. **Who is willing to serve: the sweep point (card, Sweeps; Revision 4).**
    A fifth of residents, a seeded draw that is the same at every level of
    the dial, publish their records and can be chosen. The draw covers
    representatives too: a representative outside it still serves as
    representative but cannot be chosen as anyone's delegate. Typical
    agreement for the correction is estimated over the willing candidates
    only, and the perfect-information choice also chooses among them.

15. **Overhead (card, Measures; Revision 3).** Two parts per resident and
    question, reported apart and together: your vote, passed on through
    people who did not vote, comes back to you (a loop); and someone else's
    vote reaches you before anyone on its chain has voted, so you could
    decide it. The card now says only that the fallback spares you acting on
    a given question.

16. **Trust margin per resident.** Each resident's margin is a seeded draw,
    even between 0 and 10 points, the same at every level of the dial.

Items 17 to 22 were settled while building slices 2 and 3 (2026-12-08), where
the card leaves the detail to the build:

17. **Everyone voting.** As v1's everyone-votes setting: every resident's
    turnout rate is exactly 1, so the district election is also held with
    everyone voting, and representatives attend every question. Nothing else
    about the city changes.
18. **The perfect-information choice uses the same rule in full:** the same
    trust margin as the choice by record, and only willing candidates. A
    resident with no record of their own on a topic chooses too, since
    perfect knowledge does not need one.
19. **A related topic for a misdirected vote** is drawn in proportion to how
    closely views behind two typical questions of the two topics (each
    topic's average question in the CES fit) move together: the absolute
    correlation of their latent utilities at the fit's scale.
20. **Judging by other topics, in detail.** Level one pulls a pair's
    agreement over all the other topics together towards the topic's typical
    agreement (the same typical agreement the main run pulls towards); level
    two pulls the topic estimate towards that. The rule is otherwise
    unchanged: a resident still needs a vote of their own on the topic to
    rank candidates, and the representative is judged the same way.
21. **A falsely kept question** gets the representative's ballot under both
    arrangements 4 and 5, like a topic the resident kept. A vote passing
    through a delegate follows that delegate's routing, errors included.
22. **Checks before the runs use development cities** (seeds from 3,000,001),
    never the 200 primary cities; the sweeps' 48 positions are primary
    cities 1 to 48.

Items 23 and 24 were settled while building slice 4 (2026-12-08), before any
run:

23. **What the summaries compare.** Every measure of every arrangement at
    every level: the mean over cities, the uncertainty of that mean, and the
    middle 95% of cities. Ten differences, city by city, on stand-in
    fidelity, fidelity, no ballot, against, outcome agreement, overhead and
    concentration: arrangements 4 and 5 each against 3; 4 against 5; what
    the fallback contributes (4 against 4's choices with 5's fallback) and
    how skipped votes count when choosing (those choices against 5); the
    perfect-information choice against the choice by record, under each
    fallback; and 3 against 2, 3 against 1, and 4 against 1. Each sweep
    point against its baseline, city by city at the same positions: every
    arrangement on those measures plus reach, bundling, lost votes, loops,
    the low end and the published check, and the change in each of the ten
    differences.
24. **The smoke run** runs every point on two development cities (seeds
    3,000,001 and 3,000,002), full size and at every level, so it checks
    and times every point.

Item 25 was settled while building slice 5 (2026-12-08), after the runs:

25. **What is published, and what stays local.** Committed: both run
    manifests, the main run's report (0.16 MB gzipped), and three CSVs:
    `points.csv`, `main.csv` (every summary of the main run) and
    `sweeps.csv` (each sweep point's own summaries and its change against
    its baseline, for arrangements 3, 4, 5, P4 and P5 on stand-in fidelity,
    outcome agreement, overhead, worst-question concentration and bundling,
    and every declared difference on stand-in fidelity). Kept local beside
    the city records, with their hashes in `metadata.json`: the sweeps
    report, which is 4.5 MB gzipped because it holds every measure of every
    arrangement at every point. `verify` rebuilds the CSVs from the reports
    and both reports from the city records where they are present. The
    README's numbers are held to the CSVs by tests.

Item 26 was settled while building slice 6 (2026-12-08):

26. **What model.json holds.** Every summary the benchmark committed, and
    nothing else: the main run's `main.csv` and each sweep point's own
    summaries and its change against its baseline from `sweeps.csv`, with
    the points' families, labels and baselines, the dial, the quoted level
    and the declared differences. Each summary keeps all six fields (cities
    it is defined on, mean, the uncertainty of the mean, the middle 95% of
    cities), one array per field across the dial. It is about 1 MB, like
    the larger files under `public/data/`; the page that reads it takes
    only what it draws. A test checks every value against the CSVs.

Item 27 was settled after the PR (2026-12-08), before the essay's Part 1 is
rebuilt:

27. **The model's example city.** `scripts/build_liquid_model_city.py`
    recomputes city 1 of the main run at every level with the model's code,
    checks every measure against the recorded city where the local records
    are present, and writes `public/data/liquid-story/model-city.json`
    (about 1.2 MB; `--check` rebuilds it byte for byte). v1's `city.json`
    stays as it is for `/liquid/study`. Ben does not want the new essay tied
    to the old one, whose flow did not set up each idea and then show it
    with data, so the file holds the city as data rather than as the old
    essay's scenes: every resident, topic and question, organised by the
    model's ideas, with no featured resident, question or scene. The essay
    picks what it shows by a rule it states once its outline exists, and a
    pick can be added to the builder then. It holds:
    - the city: districts, the election's candidates, each question's
      topic, and each resident's choice on every scored question (the same
      at every level);
    - at every level, per resident and per question under every
      arrangement: stand-in matches and ballots against, overhead, the
      winner and the largest number of votes one person decided; and each
      resident's turnout rate and past votes, and the elected
      representatives, which change with the dial because who turns out for
      the election changes;
    - at 50% only, vote by vote: who casts, past votes per topic,
      delegations under both fallbacks and the perfect-information choice,
      the corrected estimates behind the choice by record, and under
      arrangement 4 whose ballot counted and how it arrived (own, through a
      delegate, kept with the representative, the fallback, or none). Under
      1 to 3 whose ballot counted follows from who casts and the
      representatives, and under 4's delegations with the abstention
      fallback exactly the fallback's votes are lost; tests check both.
      Another level can be held vote by vote by adding it to `FULL_LEVELS`.

    A chain can end at the resident's own representative: only your own
    representative is barred as your candidate, so another resident's
    delegate may be them. Such a ballot came through a delegate, not the
    fallback, and the file says so.

## Code layout

- `delegation/model/` (new): `city.py` (the city, the start, interest-driven
  turnout, who is willing to serve), `estimates.py` (delivered agreement, the
  correction in both forms, the choice rule), `perfect.py` (the
  perfect-information choice), `routing.py` (exact routing and router
  errors), `resolve.py` (chains, loops, fallbacks), `arrangements.py`,
  `measures.py`, `scenarios.py` (the dial and the 20 declared sweep points),
  `runner.py`.
- `scripts/run_liquid_model.py`: `smoke`, `main`, `sweeps`, `analyse`.
- `eval/delegation_model.py`: `publish` and `verify`.
- Tests in `delegation/tests/test_model_*.py` and
  `eval/tests/test_delegation_model.py`.

## Tests

- The 200 cities are byte for byte v1's.
- Resolution agrees with `graph.resolve_question` on random networks and
  turnout.
- Your own ballot counts whenever you vote, in arrangements 1, 3, 4 and 5.
- With nobody delegating, 3, 4 and 5 are identical; arrangement 4's
  delegations with 5's fallback differ from 4 only on votes whose chain found
  nobody who voted.
- The correction recovers a known pull on simulated counts, and on a
  development city it removes most of the chosen delegates' head start (how
  far their raw record exceeds what they deliver). It does not remove all of
  it: chosen delegates still look a few points better than they deliver, more
  under arrangement 5 than under 4. That remainder is the card's published
  check, so it is reported, not tested away (found in the slice 1 and 2
  checks, 2026-12-08). The two-level form reduces to the one-level form
  when the other-topic strength is zero.
- The perfect-information choice delivers what it expects to within a few
  points on a development city.
- Interest-driven turnout keeps every resident's overall rate; at strength 0
  it gives v1's ballots exactly.
- Router error at zero rates is exact routing; over many draws the error
  rates match the targets, and errors fall only on confusing questions.
- With everyone willing to serve, the willing point's code gives the main
  run's choices exactly; with a fifth, nobody outside it is ever chosen.
- The perfect-information choice never uses a scored question.
- The runner resumes, refuses a dirty checkout for main and sweep runs, and
  rebuilds its summaries byte for byte.

## Compute

Timing one city suggests each level of the dial takes seconds, not the tens
of seconds v1 took. With 20 sweep points, the main run should take well
under an hour and the sweeps a few hours at most on 14 workers. The smoke run
will measure it. Runs go in the background and resume if interrupted.

Measured by the smoke run (2026-12-08): a city at all eleven levels takes
about 25 seconds with 14 workers busy (14 alone), 75 seconds at 1,000
residents, and about 6 minutes when candidates are also judged by their other
topics. So the main run takes about 6 minutes and the sweeps about 50, run
one after the other so the sweeps' summaries can read the main run. No
tracked file is edited while a run is going: the summaries that end a run
must come from the code it ran.

## Where Ben's review is needed

1. The code of each slice, before it is committed.
2. The go-ahead to start the main and sweep runs, after a plain-words summary
   of the smoke run.
3. The published outputs and the PR.
