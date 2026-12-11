<!--
Claude's draft, copied from drafts/12-methods-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# Methods and sources

Everything in this essay can be checked and rerun. The model, its runs, the
router test and the data behind every figure are in the
[repository](https://github.com/BenDotWillcox/voting-paradigm). This section
says where each piece is.

## The model

The model is fixed and versioned, and its [model
card](https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md)
describes every assumption, measure and run. I wrote the card and settled
it before writing any of the essay's numbers; later changes are listed with
dates at its end. It isn't a hypothesis test: there's no verdict and no
pass-or-fail line, only what happens in this model and how that changes
when an assumption does.

In brief:

- **The city.** 500 residents in five districts, with one representative
  each, elected by plurality on honest platforms and voting sincerely.
  Representatives vote on 96% of questions: members of the 118th House
  cast a yea or nay on 96.2% of the roll calls held while they served
  (Voteview).
- **Views.** A multidimensional probit item-response model fitted to the 36
  support-or-oppose policy items in the 2024 Cooperative Election Study,
  using all 60,000 respondents (57,969 of them answered all 36). Each city samples real
  congressional districts, draws each district's center from the fit, and
  draws residents around it. Questions fall under eight topics and are
  drawn from each topic's measured items.
- **Records.** Before the scored questions, the city runs 50 past questions
  per topic as representative democracy with direct voting. The ballots
  residents cast on those questions are the records they choose from. Each
  city then scores 20 new questions per topic, 160 in all.
- **Turnout.** Each resident votes at their own rate, the same under every
  arrangement. The average is set by the dial; how unevenly people vote is
  fitted to Geneva's register of ten federal votes (Sciarini and colleagues,
  2016). Your own vote always overrides your stand-in's.
- **Choosing.** A resident hands a topic to the candidate whose corrected
  record agrees with them most, if that beats their representative's. The
  correction shrinks each estimate toward what's typical, by an amount
  estimated from the city's own records ([empirical Bayes](https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md#arrangements)), so the luckiest
  of hundreds of candidates isn't taken at face value. The personal proxy
  makes one such choice for every topic, on the pooled record.
- **Perfect information.** The same rule, applied to everyone's true views
  and voting rates on a large separate set of questions. A benchmark, not a
  ceiling.

The main run uses 200 cities, at turnout from 10% to 90% and with everyone
voting. Every sweep point changes one assumption and runs on the first 48 of
those cities. Where I give a single number, it's the mean over cities.
Where I give a range, it's the middle 95% of cities: the 2.5th to the 97.5th
percentile. Differences between arrangements are taken city by city.

## The runs

| Run | What it holds | Made from commit |
|---|---|---|
| [`delegation_model_v1`](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_model_v1) | The main run and all 20 sweep points | `d823f3b` |
| [`delegation_model_proxy_v1`](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_model_proxy_v1) | The personal proxy beside the main run's arrangements, and on the belief-structure points | `f528422` |
| [`delegation_model_proxy_record_v1`](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_model_proxy_record_v1) | The personal proxy on the record-length and judging points | `23c098d` |

Each was run from a clean checkout. The main run takes about 6 minutes on
14 workers, the sweeps 56, the two proxy runs 10 and 21. Every run is
deterministic: the same commit and seeds give the same results, byte for
byte. Each run's README gives the commands to rerun it and to verify it.
The proxy runs repeat the main run's shared results city by city and check
that they match exactly.

The per-city records are too large for the repository and stay local; their
hashes are committed, so a rerun can be checked against them.

## The essay's numbers

No number on the page is typed by hand. The figures and the text read three
generated files: the model's summaries (`model.json`), one example city in
full (`model-city.json`, city 1 of the main run, recomputed with the
model's own code), and a small set of derived numbers (`essay-numbers.json`).
They're built by `scripts/build_liquid_story.py`,
`scripts/build_liquid_model_city.py` and
`scripts/build_liquid_essay_numbers.py`, and a manifest records a hash of
every input and output. Every figure has a data table one click away.

One comparison needs a caveat. Section 8 sets Figure 13 beside Hall and
Miyazaki's study of crypto delegation, but the two measure different
things. Theirs is the largest delegate's share of the tokens voted on a
proposal, averaged over proposals, with one token one vote. Figure 13's is
the largest single decider's share of the residents' votes on a question,
one vote per resident.

## The router test

The router in section 7 is a hosted model, Jev, pinned to version 1.14.0
and tested on November 10, 2026. The test uses 30 categories written the way
a voter might write them (14 of them nested inside a broader one) and 68
ballot questions, three of which belong to no category, and builds 544
voters' category lists from them. I wrote all of them, and real voters'
categories will be messier. The 0.7 threshold was set before the data was
seen. It made 690 requests, about a cent and a half at
list price. The recorded answers, every reported number and the command
that rebuilds them without calling the model are in
[`delegation_router_v1`](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_router_v1).
Unlike the city, the router test measures a real model's real errors.

## The first study

Before this model, I ran a study of liquid democracy with its test declared
before it ran. Its protocol, results and verdict are published unchanged on
[their own page](/liquid/study).

## Data

- Brian Schaffner, Marissa Shih, Stephen Ansolabehere and Jeremy Pope,
  *Cooperative Election Study Common Content, 2024*, Harvard Dataverse,
  version 9, [doi:10.7910/DVN/X11EP6](https://doi.org/10.7910/DVN/X11EP6).
  The raw file stays outside the repository; only the fitted model's
  aggregates are committed, with the file's checksum.
- Pascal Sciarini, Fabio Cappelletti, Andreas C. Goldberg and Simon Lanz,
  "The Underexplored Species: Selective Participation in Direct Democratic
  Votes", *Swiss Political Science Review* 22(1) (2016), 75–94, Table 1,
  [doi:10.1111/spsr.12178](https://doi.org/10.1111/spsr.12178).
- Jeffrey B. Lewis, Keith Poole, Howard Rosenthal, Adam Boche, Aaron
  Rudkin and Luke Sonnet, *Voteview: Congressional Roll-Call Votes
  Database* (2026), [voteview.com](https://voteview.com/): the 118th
  House's member and roll-call files.

## Works cited

- Christine Benesch, Rino Heim, Mark Schelker and Lukas Schmid, "Do Voting
  Advice Applications Change Political Behavior?", *The Journal of
  Politics* 85(2) (2023), 684–700,
  [doi:10.1086/723020](https://doi.org/10.1086/723020).
- Philip E. Converse, "The Nature of Belief Systems in Mass Publics", in
  David E. Apter (ed.), *Ideology and Discontent* (1964); reprinted in
  *Critical Review* 18(1–3) (2006), 1–74,
  [doi:10.1080/08913810608443650](https://doi.org/10.1080/08913810608443650).
- Andreas C. Goldberg and Pascal Sciarini, "Voter turnout in direct
  democracy: A joint analysis of individual, referendum and community
  factors", *European Journal of Political Research* 62(1) (2023), 25–46,
  [doi:10.1111/1475-6765.12493](https://doi.org/10.1111/1475-6765.12493).
- James Green-Armytage, "Direct voting and proxy voting", *Constitutional
  Political Economy* 26(2) (2015), 190–220,
  [doi:10.1007/s10602-014-9176-9](https://doi.org/10.1007/s10602-014-9176-9).
- Andrew B. Hall and Sho Miyazaki, "What Happens When Anyone Can Be Your
  Representative? Studying the Use of Liquid Democracy for High-Stakes
  Decisions in Online Platforms", working paper, October 30, 2024,
  [PDF](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf).
- Christoph Carl Kling, Jérôme Kunegis, Heinrich Hartmann, Markus
  Strohmaier and Steffen Staab, "Voting Behaviour and Power in Online
  Democracy: A Study of LiquidFeedback in Germany's Pirate Party",
  *ICWSM* 2015, [arXiv:1503.07723](https://arxiv.org/abs/1503.07723).
- James C. Miller III, "A Program for Direct and Proxy Voting in the
  Legislative Process", *Public Choice* 7(1) (1969), 107–113,
  [doi:10.1007/BF01718736](https://doi.org/10.1007/BF01718736).

<!--
NOTES FOR BEN

Things to decide:
1. Bibliographic details (authors, titles, journals, volumes, pages, DOIs)
   were checked on 2026-12-10 against Crossref, the arXiv record and the
   Harvard Dataverse record. That checks the references, not every claim
   the essay makes from them. Updated 2026-12-11: Baldassarri and Gelman
   and Shubik are no longer cited (open questions 11 and 16). Converse is
   now read in the 2006 reprint (Tables 7-8; section 1 cites both the
   original and the reprint). Kling et al. is checked against its Table 1
   (the opening's 3,565 issues over three years). Goldberg and Sciarini
   2023 is read on the publisher's page and cited in section 4. Miller is
   still read only via Green-Armytage, pp. 4-5.
2. Works cited lists only works the essay cites in its text. Left out:
   Kahng et al. 2018, Cohen 2003 and Lenz 2012, unverified. The
   preferences demo and the app are linked in the text, not listed here.
   The Voteview citation follows the "Please cite the dataset as" text on
   voteview.com/data (read 2026-12-11), which dates it by year of access.
3. The Sciarini et al. paper appeared online in September 2015; the issue
   is 2016, which the essay uses.
4. "I wrote the card and settled it before writing any of the essay's
   numbers" is true by the card's dates (approved 2026-12-08, before the
   section drafts); the card was revised twice after that (Revisions 11
   and 12 added the personal proxy runs). Reword if "settled" overstates
   it.
5. The router paragraph claims only what the README documents (open
   question 15): "The 0.7 used here was set before the data was seen." It
   doesn't call the whole test pre-declared.
6. "About a cent and a half": the README's "about $0.015 at list price"
   for 690 requests and 365,220 input tokens. Section 7's draft uses the
   same phrase.
7. The heading in this draft is "Methods and sources", matching
   12-methods.md.
8. "Representatives vote on 96% of questions" now has its source (open
   question 14). It isn't the USAFacts article: its 3.8% is how often
   House members crossed party lines, not how often they missed votes. The
   design doc gives the real one (prompts/demo-5-liquid-democracy.md,
   amendment A1, checked 2026-11-16): on Voteview, members of the 118th
   House cast a yea or nay on 96.2% of the roll calls held while they
   served (median member 97.5%, 10th percentile 91.1%), computed by
   scripts/voteview_house_rates.py from hash-checked cached files. The
   117th House (98.0%) isn't the anchor because its pandemic proxy-voting
   rule was itself a form of delegation.
9. The Hall and Miyazaki caveat is spelled out (open question 18).
10. "Empirical Bayes" links to the model card (open question 26).

Where the facts come from (2026-12-10):
- The city, views, records, turnout, choosing, perfect information: model
  card, "The city", "The start", "Arrangements", "Measures"; the item
  count and 57,969 respondents: prompts/demo-5-liquid-democracy.md, "The
  file as downloaded"; all 60,000 in the fit: the district counts in
  delegation/data/beliefs_ces2024_v2.json sum to 60,000; the belief model:
  delegation/comparison/beliefs.py.
- Hall and Miyazaki's measure: their paper (largest delegate's share of
  tokens voted, averaged over proposals); Figure 13's: model card,
  "Measures", "Concentration".
- Runs, commits, timings, determinism, verification, local city records:
  each run's README (eval/benchmarks/delegation_model_v1,
  delegation_model_proxy_v1, delegation_model_proxy_record_v1).
- Summaries (mean over cities, middle 95% of cities, city-by-city
  differences): delegation_model_v1 README, "What was run".
- The three data files and their builders: scripts/build_liquid_story.py,
  scripts/build_liquid_model_city.py (city 1 of the main run),
  scripts/build_liquid_essay_numbers.py; manifest.json.
- The router test: eval/benchmarks/delegation_router_v1/README.md.
- The first study: /liquid/study and eval/benchmarks/delegation_frontier_v1.
- CES citation: Harvard Dataverse dataset record (authors, title, version
  9; first published 2025-04-02).
-->
