<!--
Claude's draft, copied from drafts/04-city-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# A city to try it in

A model only shows what happens in the model, so I've tried to keep its
assumptions few and plain, to take them from data where data exists, and,
in section 9, to vary every one of them and show which results move.

Here's the city. It has 500 residents in five districts of 100. Their views
on eight topics, from taxes and housing to immigration and reproductive
rights, come from a model fitted to the 2024 [Cooperative Election
Study](https://cces.gov.harvard.edu/), a national survey of 60,000
American adults.
Each district is modelled on a real congressional district: what the
survey's respondents there said sets where its residents' views centre. I
ran the model on 200 cities, each drawing its own five districts and its own
residents.

The city votes on questions, each filed under one topic. There are 50 past
questions per topic, which make up everyone's record, and then 20 more per
topic, 160 in all, which are the ones I score. Nobody's choice of stand-in
ever sees those 160.

People vote unevenly, and the city does too. Geneva records whether each
citizen votes. Over ten federal votes in a row, from 2010 to 2013, one
citizen in five took part in none, one in six took part in all ten, and
nearly two-thirds took part in some but not all ([Sciarini, Cappelletti,
Goldberg and Lanz 2016](https://doi.org/10.1111/spsr.12178)). An
[open-access study](https://doi.org/10.1111/1475-6765.12493) of the same
register over 1999 to 2012 sums up the official Swiss data the same way:
occasional voters are most of the electorate. Each resident
in the city votes at their own rate, spread out to match. I fitted that
spread to the two ends only, and it gets the middle right too: in the model,
nearly two-thirds vote some of the time. A dial sets the average from 10% to
90%. Where I name one level, it's 50%. There, almost a
quarter of residents vote on fewer than one question in ten, and almost as
many vote on more than nine in ten.

{{figure: who-votes}}

That unevenness is what delegation works with. The people who vote on
almost everything have long records to be judged by, and the people who
rarely vote have the most questions to hand over. In the model, how often
you vote doesn't depend on what you think, and you vote just as often
whatever the arrangement.

The city starts as representative democracy where you may also vote
yourself. In each district, three residents drawn at random stand for
election. Each voter who turns out picks the one whose views are closest to
their own, and the winner votes their honest views on nearly every
question. Real representatives answer to parties and donors and trade votes;
these don't, which is generous to representative democracy. On any question
you vote on, your ballot replaces your representative's for you. Those
votes are the record that everything later is chosen from.

Against that starting point I compare two other ways to fill in for you
when you don't vote: one personal proxy for everything, and one delegate
per topic. Each is chosen two ways: from the record, by the rule in
section 2, and with perfect information, knowing everyone's true views. The
second is a benchmark, not something a real city could do. The gap between
the two shows how much is lost by learning from a record.

The measure is the one from the opening, stand-in fidelity: on the
questions you don't vote on, how often the ballot counted for you is the one
you'd have cast. On the questions you do vote on, your own ballot counts
under every arrangement, so the arrangements can only differ on the ones you
skip.

The comparison is built to be fair. Under every arrangement, it's the same
cities, the same residents with the same views, the same questions, the same
people turning out for the same questions, and the same representatives.
The only thing that changes is who stands in for you, so every difference is
a difference in stand-ins, measured city by city.

Two simplifications are worth flagging now. In the model, your own ballot
always matches you, so nobody can know more than you do about what you'd
want; a stand-in can only be as good as agreeing with you. And every
question is filed under exactly the right topic; section 7 drops that, with
real questions sorted by an AI model. The rest is in the [model
card](https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md).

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
6. Figure 5 is already built (who-votes). Its caption says "as unevenly as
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
  thresholds Figure 5 uses (under 10%, over 90%).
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
  prompts/demo-5-model.md, "The city" and "The start". Districts modelled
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
