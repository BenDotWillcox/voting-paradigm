# Methods and sources

If you'd like to check a result, the [model card](https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md)
describes how I built the cities and records the changes I made
along the way. The [repository](https://github.com/BenDotWillcox/voting-paradigm)
contains the code, the results of the published runs and the
recorded responses from the router test.

## How I measured representation

For each city I counted every question each resident skipped.
If two residents skipped the same question, that gave me two
votes to check. I counted a match when the ballot cast on a
resident's behalf agreed with their preference. If nobody cast
a ballot for them, I counted a miss.

**Stand-in fidelity** is the number of matches divided by the
number of skipped votes. Someone who skips 100 questions contributes
ten times as many observations as someone who skips ten. In the
run where everyone votes, there's nothing to divide by, so I leave
stand-in fidelity undefined.

Three comparisons in the figures use different sets of questions.

- **Figure 2** compares preferences on 1,000 new questions per topic,
  assuming both people vote.
- **Figure 3** checks predictions on 20 new questions per delegated
  topic. It includes questions the resident answered and uses the
  resident's district representative when the chosen delegate skips.
- **Figures 5 through 9** measure stand-in fidelity on the questions
  residents skipped. Here I follow the full chain of delegates.

When I report the share of residents who gained or lost, I give
each resident who skipped at least one question equal weight.

## How I built the cities

I fitted a multidimensional probit item response model to 36 policy
questions in the 2024 Cooperative Election Study. All 60,000
respondents contributed to the fit. Of those, 57,969 answered all
36 questions. I used the fit to draw five congressional districts
per city and 100 residents per district. I generated questions
from the survey items in each of the eight topics.

I based the variation in individual voting rates on participation
across ten federal ballot days in Geneva. Each resident gets a
separate chance to vote on each question. For district representatives
I used a 96% voting rate. Members of the 118th U.S. House cast a
yea or nay on 96.2% of the roll calls held while they served,
according to my calculation from Voteview's records.

The first 50 questions per topic form the voting record. I held
back 20 more per topic to score the choices. The [empirical Bayes
estimates](https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md#arrangements)
in section 2 use separate beta-binomial models for agreement with
potential delegates and with district representatives. For a
personal proxy I pooled the eight topics before fitting those models.

For **perfect information**, I used the residents' underlying views
and voting rates to estimate agreement on a separate set of questions.
Even then, the rule for choosing a delegate credits the representative
when a candidate skips a vote. On the scored questions, the vote
can pass to the candidate's own delegate. A rule that anticipated
those chains might do better, so the benchmark leaves room for
improvement.

## How I compared the results

The main comparison uses 200 cities at ten turnout levels from
10% to 90%, including 45%, plus a run where everyone votes.
The example city is the first of the 200. For each of the 20
variations in Figure 14, I changed one assumption and used the
first 48 cities. I tested the personal proxy in seven of those
variations.

I calculated differences within each city before averaging them.
A range labeled **middle 95%** runs from the 2.5th to the 97.5th
percentile of the city results. It describes how much cities vary.
I calculated differences before rounding, so the last decimal
can differ from what you get by subtracting two displayed numbers.

The opening includes a separate exploratory check at 50% turnout.
I used the same first 48 cities and the rule that takes votes on
other topics into account. For a topic with no past votes, I used
the resident's personal proxy if they had one, then followed the
chains again. That gave 73.07% stand-in fidelity, compared with
73.06% for a personal proxy alone. This check falls outside the
20 variations in Figure 14.

## Published runs

| Run | Comparisons | Commit |
|---|---|---|
| [`delegation_model_v1`](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_model_v1) | The main comparison and all 20 variations | `d823f3b` |
| [`delegation_model_proxy_v1`](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_model_proxy_v1) | Personal proxies in the main comparison and the three populations with different relationships between topics | `f528422` |
| [`delegation_model_proxy_record_v1`](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_model_proxy_record_v1) | Personal proxies with different record lengths and when other topics inform the choice of delegate | `23c098d` |

Each run's README gives the commands to reproduce it from the
listed commit and verify the output. The full records for individual
cities are large, so I kept them locally and included their hashes
in the repository. The two proxy runs also check that the results
they share with the original run agree city by city.

The [files behind the figures](https://github.com/BenDotWillcox/voting-paradigm/tree/main/public/data/liquid-story)
include the city comparisons (`model.json`), the example city
(`model-city.json`), the router results (`router.json`) and supporting
calculations (`essay-numbers.json` and `shortfall.json`). The
[manifest](https://github.com/BenDotWillcox/voting-paradigm/blob/main/public/data/liquid-story/manifest.json)
records the hashes of the simulation files. The router file includes
hashes of its inputs.

## The router test

I tested Jev version 1.14.0 on November 10, 2026. I wrote and
labeled the 30 categories and 68 ballot questions myself. I set
the cutoff at 0.70 before seeing the scores.

For each question I sampled eight lists of one to five categories.
Where possible, I required four of the eight lists to include a
category that fit. Three questions fit none of the categories.
That design gave me examples of both kinds of error. It also
means the share of cases sent to a delegate in this test tells
us little about how often real voters would delegate.

Figure 10 uses the category relationships I labeled. Figure 11
varies the cutoff and takes the highest qualifying score, leaving
out the rule that favors a narrower category. At 0.70 both rules
gave the same counts of wrong sends and missed matches across
the 544 cases.

I asked Jev to score each of 360 pairs four times. One score crossed
the cutoff, ranging from 0.68 to 0.72. To keep each comparison on the
same set of scores, I recorded the responses. The full collection
took 690 requests and cost about a cent and a half at list price.
The [router test files](https://github.com/BenDotWillcox/voting-paradigm/tree/main/eval/benchmarks/delegation_router_v1)
include the commands to rebuild the results without calling Jev.

## The first study

Before building this version of the model, I ran a study with a
test specified in advance. Its [protocol, results and verdict](/liquid/study)
remain available in their original form. In this essay I compared
how the results change under different assumptions. I set no
pass or fail threshold for those comparisons.

## Data

- Brian Schaffner, Marissa Shih, Stephen Ansolabehere and Jeremy Pope,
  *Cooperative Election Study Common Content, 2024*, Harvard Dataverse,
  version 9, [doi:10.7910/DVN/X11EP6](https://doi.org/10.7910/DVN/X11EP6).
  The raw file stays outside the repository. The repository
  includes the fitted aggregates and a checksum for the original file.
- Pascal Sciarini, Fabio Cappelletti, Andreas C. Goldberg and Simon Lanz,
  "The Underexplored Species: Selective Participation in Direct Democratic
  Votes", *Swiss Political Science Review* 22(1) (2016), 75–94, Table 1,
  [doi:10.1111/spsr.12178](https://doi.org/10.1111/spsr.12178).
- Jeffrey B. Lewis, Keith Poole, Howard Rosenthal, Adam Boche, Aaron
  Rudkin and Luke Sonnet, *Voteview: Congressional Roll-Call Votes
  Database* (2026), [voteview.com](https://voteview.com/). I used the member and roll-call
  files for the 118th House.

## Works cited

- Christine Benesch, Rino Heim, Mark Schelker and Lukas Schmid, "Do Voting
  Advice Applications Change Political Behavior?", *The Journal of
  Politics* 85(2) (2023), 684–700,
  [doi:10.1086/723020](https://doi.org/10.1086/723020).
- Philip E. Converse, "The Nature of Belief Systems in Mass Publics", in
  David E. Apter (ed.), *Ideology and Discontent* (1964). Reprinted in
  *Critical Review* 18(1–3) (2006), 1–74,
  [doi:10.1080/08913810608443650](https://doi.org/10.1080/08913810608443650).
- Andreas C. Goldberg and Pascal Sciarini, "Voter turnout in direct
  democracy: A joint analysis of individual, referendum and community
  factors", *European Journal of Political Research* 62(1) (2023), 25–46,
  [doi:10.1111/1475-6765.12493](https://doi.org/10.1111/1475-6765.12493).
- James Green-Armytage, "Direct voting and proxy voting", *Constitutional
  Political Economy* 26(2) (2015), 190–220,
  [doi:10.1007/s10602-014-9176-9](https://doi.org/10.1007/s10602-014-9176-9).
  I used the account of Miller's proposal on pp. 4–5 of the paper for
  the quotation in the opening.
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
   2023 is read on the publisher's page and cited in section 3. Miller is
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
   for 690 requests and 365,220 input tokens. Section 6's draft uses the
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
