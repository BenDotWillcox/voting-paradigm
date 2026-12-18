# What does 50% turnout look like?

The more often I vote, the more evidence I have to go on when I
pick a delegate. Of course, the more often I vote, the less I
need one.

So when I say the city has 50% turnout, who do you picture casting
those votes?

I could have every resident vote on half the questions. I could
also have half the residents vote on every question and the other
half stay home. Either way, I'd get the same turnout.

Now try choosing a personal proxy in that second city. The half of
the city that could use one the most has never cast a vote. How am I
going to tell them who votes like they do?

## How often people vote

I wanted some idea of how often the same people show up to vote.
Geneva keeps a record of who participates on each ballot day.
[Pascal Sciarini and his colleagues](https://doi.org/10.1111/spsr.12178)
looked at ten consecutive federal ballot days from 2010 to 2013.
About one in five citizens missed all ten. One in six showed up
every time. The other **64%** voted some of the time.

A [study covering a longer period](https://doi.org/10.1111/1475-6765.12493)
also describes occasional voters as the majority of the Swiss
electorate.

I gave each resident their own probability of voting. To decide how
much those probabilities should vary, I tried to match the two ends
of the Geneva results, the people who always voted and the people
who never did. At Geneva's average turnout, the model put 63.9% of
residents somewhere in between over ten questions.

There's an assumption in that last sentence. A Swiss voter can face
several questions on one ballot day. In the city, each question is a
separate opportunity to vote. In section 9 I'll try making turnout
both more and less even across residents.

{{figure: who-votes}}

At 50% turnout in the example city, about 23% of residents have
less than a 10% chance of voting on any given question. Just as
many have better than a 90% chance. For now I'm assuming that
chance is the same on housing as it is on taxes, regardless of how
strongly someone feels about either one.

## What stays the same?

Suppose I let you pick a proxy and you decide to vote half as often.
If your representation changes, how much of that do I credit to
your choice of proxy? How much do I attribute to the votes you
stopped casting?

To separate those effects, I ran each city through the same 160
questions several times. At a given turnout level, **the same
residents voted on the same questions** every time. I also kept
their district representatives the same.

Each of the city's five districts has 100 residents. I based each
district on a congressional district drawn from the 2024
[Cooperative Election Study](https://cces.gov.harvard.edu/). The
survey responses from that district determine where its residents'
views tend to fall. Each new city gets its own set of districts
and residents.

I picked three residents at random in each district to run for
office. Everyone who turned out chose the candidate closest to
their own views. Whoever got the most votes won. Candidates told
the truth about their views. Once elected, they voted on about 96%
of questions and always voted according to those views. That's a
fairly generous set of assumptions for the representatives.

Residents had 400 earlier questions to build a voting record. They
made their choices before seeing any of the 160 questions I scored.

That leaves one difference I can measure directly. On a question
you skipped, would you have been better off with your district
representative, a personal proxy or a delegate you chose for that
topic?

<!--
NOTES FOR BEN

Things to decide:
1. The opening already says why a model (records show the delegate's vote,
   never the one the delegator would have cast). This section adds the
   other reason, that you can't run one city both ways, and keeps the
   recap short. Cut the first paragraph further if it still repeats.
2. The example city's districts are left unnamed (Ben, 2026-12-10): no
   states, so readers don't read partisan meaning into them. For the
   record they are in Florida, Arizona, Tennessee, Texas and California.
3. "Real representatives answer to parties and donors and trade votes" is
   a claim about the world, not the model, and has no citation. Kept as is
   for now (Ben, 2026-12-10); the softer option is "Real representatives
   face pressures these don't".
4. The CES's size is now given (2026-12-11, open question 30): the fit
   used all 60,000 respondents (the district counts in
   delegation/data/beliefs_ces2024_v2.json, population.districts, sum to
   60,000; the design doc's fit log says "on all 60,000 respondents"), of
   whom 57,969 answered all 36 items. The methods section gives both.
5. Geneva (checked 2026-12-10, in the paper Ben supplied). Sciarini,
   Cappelletti, Goldberg and Lanz 2016, Table 1 (journal p. 83): the share
   of Geneva citizens taking part in 0 to 10 of the ten successive federal
   votes of 2010-2013, N = 195,936: none 20.2%, all ten 15.9%, mean 4.93
   votes; and in the text, "by far the largest (64%)" for those in between.
   These are exactly the design doc's calibration targets. The model's
   spread (2.81) was fitted to the two ends only; at the same mean it gives
   18.6% none, 17.6% all and 63.9% in between, and no row of the table is
   off by more than 1.7 points. That's the sentence "fitted only to the two
   ends ... nearly two-thirds who vote some of the time". The table counts
   federal votes (ballot days, often several measures each); the model
   gives each question its own draw, so carrying the spread across is an
   assumption (the turnout-spread sweep varies it). Goldberg and Sciarini,
   "Voter turnout in direct democracy: A joint analysis of individual,
   referendum and community factors", European Journal of Political
   Research 62(1) (2023), 25-46, doi:10.1111/1475-6765.12493, open access
   (CC BY-NC), now cited beside it (2026-12-11, open question 17). Read on
   the publisher's page: it uses Geneva's register for 1999-2012 (about
   210,000 citizens per ballot day, 43 referendums), and its summary of the
   official Swiss data says those who always abstain are under 10% and
   occasional voters "between two thirds and four fifths" of the
   electorate. That summary cites other work (Dermont 2016 and the 2016
   paper), so the text says it "sums up" the data rather than that it
   finds these shares.
6. Figure 4 is already built (who-votes). Its caption says "as unevenly as
   voters in Geneva do", which this text now explains.

Where the numbers are bound (2026-12-10). Paths into
public/data/liquid-story/essay-numbers.json
(scripts/build_liquid_essay_numbers.py) unless a file is named:
- 500, five, 100, eight topics: city.residents, city.representatives,
  city.topics (100 = residents / districts).
- (Not in the text.) The example city's districts: model-city.json
  district_names, CES survey codes 12-23, 4-8, 47-8, 48-32, 6-38 (state
  FIPS code, then district).
- 200 cities: model.json cities.
- 50 past questions, 20 scored per topic, 160: city.records.past_per_topic,
  city.scored_per_topic, city.scored_questions.
- Almost a quarter below one in ten, almost a quarter above nine in ten:
  city.rates.rare_share (0.226), city.rates.frequent_share (0.226), at the
  thresholds Figure 4 uses (under 10%, over 90%).
- Three candidates: model-city.json candidates.
- Geneva, one in five, one in six, nearly two-thirds: turnout.geneva.none
  (0.202), .all (0.159), .some (0.640); the table is typed into the build
  as a cited constant (Sciarini, Cappelletti, Goldberg and Lanz, "The
  Underexplored Species: Selective Participation in Direct Democratic
  Votes", Swiss Political Science Review 22(1) (2016), 75-94, Table 1,
  doi:10.1111/spsr.12178).
- The model's middle, nearly two-thirds: turnout.model.some (0.639); its
  ends turnout.model.none (0.186) and .all (0.176); largest row gap
  turnout.largest_gap (0.017); spread turnout.logit_sd (2.81, from
  delegation/comparison/population.py).

Facts and where they come from:
- City, questions, turnout, start, representatives, willingness to serve:
  prompts/demo-5-model.md, "The city" and "The start". Districts modeled
  on real congressional districts, each district's mean drawn from its
  posterior in the hierarchical fit: delegation/comparison/beliefs.py.
- Candidates drawn at random, honest platforms, voters choosing the
  closest, sincere voting: delegation/comparison/arrangements.py,
  elect_representatives and the module docstring. Representatives vote at
  the office-holder rate, 0.96 ("nearly every question").
- Turnout spread: each resident's rate is logistic(location + 2.81 z),
  with 2.81 fitted by least squares to Geneva's 20.2% and 15.9% (the model
  gives 18.6% and 17.6%); the dial sets the location. The register counts
  ballot days and the model counts questions, so carrying the spread across
  is an assumption, which the turnout-spread sweep varies (design doc,
  amendment A6).
- Turnout doesn't depend on opinion, and is the same under every
  arrangement: model card, "The city".
- "Same people turning out for the same questions": the scored questions'
  casts belong to the city's question set, shared by every arrangement at
  a level; the representatives are elected once per level.
- Perfect information "a benchmark, not a ceiling": model card, Measures.
- Your own ballot always matches you; exact filing: model card, "The city".
-->
