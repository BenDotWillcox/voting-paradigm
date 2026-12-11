<!--
Claude's draft of the methods section, written 2026-12-10 on request. The
page doesn't load it. Take, rewrite or throw away anything. Notes are at the
bottom. Links into the repository point at main; check they resolve once
this branch is merged.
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
  Representatives vote on 96% of questions.
- **Views.** A multidimensional probit item-response model fitted to the 36
  support-or-oppose policy items in the 2024 Cooperative Election Study,
  answered in full by 57,969 respondents. Each city samples real
  congressional districts, draws each district's centre from the fit, and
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
  correction shrinks each estimate towards what's typical, by an amount
  estimated from the city's own records (empirical Bayes), so the luckiest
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

## The router test

The router in section 7 is a hosted model, Jev, pinned to version 1.14.0
and tested on 10 November 2026. The test uses 30 categories written the way
a voter might write them (14 of them nested inside a broader one) and 68
ballot questions, three of which belong to no category, and builds 544
voters' category lists from them. I wrote all of them, and real voters'
categories will be messier. It made 690 requests, about a cent and a half at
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

## Works cited

- Delia Baldassarri and Andrew Gelman, "Partisans without Constraint:
  Political Polarization and Trends in American Public Opinion", *American
  Journal of Sociology* 114(2) (2008), 408–446,
  [doi:10.1086/590649](https://doi.org/10.1086/590649).
- Christine Benesch, Rino Heim, Mark Schelker and Lukas Schmid, "Do Voting
  Advice Applications Change Political Behavior?", *The Journal of
  Politics* 85(2) (2023), 684–700,
  [doi:10.1086/723020](https://doi.org/10.1086/723020).
- Philip E. Converse, "The Nature of Belief Systems in Mass Publics", in
  David E. Apter (ed.), *Ideology and Discontent* (1964); reprinted in
  *Critical Review* 18(1–3) (2006), 1–74,
  [doi:10.1080/08913810608443650](https://doi.org/10.1080/08913810608443650).
- James Green-Armytage, "Direct voting and proxy voting", *Constitutional
  Political Economy* 26(2) (2015), 190–220,
  [doi:10.1007/s10602-014-9176-9](https://doi.org/10.1007/s10602-014-9176-9).
- Andrew B. Hall and Sho Miyazaki, "What Happens When Anyone Can Be Your
  Representative? Studying the Use of Liquid Democracy for High-Stakes
  Decisions in Online Platforms", working paper, 30 October 2024,
  [PDF](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf).
- Christoph Carl Kling, Jérôme Kunegis, Heinrich Hartmann, Markus
  Strohmaier and Steffen Staab, "Voting Behaviour and Power in Online
  Democracy: A Study of LiquidFeedback in Germany's Pirate Party",
  *ICWSM* 2015, [arXiv:1503.07723](https://arxiv.org/abs/1503.07723).
- James C. Miller III, "A Program for Direct and Proxy Voting in the
  Legislative Process", *Public Choice* 7(1) (1969), 107–113,
  [doi:10.1007/BF01718736](https://doi.org/10.1007/BF01718736).
- Martin Shubik, "On Homo Politicus and the Instant Referendum", *Public
  Choice* 9(1) (1970), 79–84,
  [doi:10.1007/BF01718192](https://doi.org/10.1007/BF01718192).

<!--
NOTES FOR BEN

Things to decide:
1. Bibliographic details (authors, titles, journals, volumes, pages, DOIs)
   were checked on 2026-12-10 against Crossref, the arXiv record and the
   Harvard Dataverse record. That checks the references, not every claim
   the essay makes from them. Still read only second-hand: Miller and
   Shubik (both via Green-Armytage, pp. 4-5), Converse (not read), and
   Baldassarri and Gelman (abstract and summaries). Kling et al. is cited
   in the opening for the Pirate Party working through "thousands of
   policy issues", which hasn't been checked against the paper.
2. Works cited lists only works the drafts cite in their text. Left out:
   Goldberg and Sciarini (European Journal of Political Research 62(1),
   25-46; online 2021, issue 2023, doi:10.1111/1475-6765.12493), which
   section 4's draft mentions only in its notes; and Kahng et al. 2018,
   Cohen 2003 and Lenz 2012, which the drafts leave out as unverified. The
   preferences demo and the app are linked in the text, not listed here.
3. The Sciarini et al. paper appeared online in September 2015; the issue
   is 2016, which the essay uses.
4. "I wrote the card and settled it before writing any of the essay's
   numbers" is true by the card's dates (approved 2026-12-08, before the
   section drafts); the card was revised twice after that (Revisions 11
   and 12 added the personal proxy runs). Reword if "settled" overstates
   it.
5. The router paragraph doesn't say the test was declared in advance. The
   model card calls it pre-declared ("strict, pre-declared rigor stays
   where something real is measured"), but its README only points at the
   design document, so I left the claim out. Add it back if the design was
   fixed before collection.
6. "About a cent and a half": the README's "about $0.015 at list price"
   for 690 requests and 365,220 input tokens. Section 7's draft uses the
   same phrase.
7. The heading in this draft is "Methods and sources", matching
   12-methods.md.
8. "Representatives vote on 96% of questions": the model card's
   office-holder rate (0.96), which the first study's design calls
   "measured". I didn't find what it was measured on, so the text gives
   the number without a source.

Where the facts come from (2026-12-10):
- The city, views, records, turnout, choosing, perfect information: model
  card, "The city", "The start", "Arrangements", "Measures"; the item
  count and 57,969 respondents: prompts/demo-5-liquid-democracy.md, "The
  file as downloaded"; the belief model: delegation/comparison/beliefs.py.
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
