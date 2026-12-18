# Which assumptions matter most?

I started with a city where everyone is willing to serve as a
delegate, every question falls neatly under one topic and a voter
will switch to a stranger for the slightest improvement in their
estimated match.

I wouldn't count on any of those things being true.

I went back to the same 48 cities and changed one assumption at a
time. Some of those comparisons have come up already. Figure 14
puts all 20 variations in one place.

**Topic delegates beat district representatives on average in all
20 variations.** That held at every turnout level I tested from 10%
to 90%. Residents could vote directly in both cases, and their
representatives still covered them if nobody in the chain voted.
The personal proxy also beat the representative in all seven
variations where I tested it.

How much better depended quite a bit on the city.

{{figure: sweeps-explorer}}

## How much of a record does the city need?

The smallest gain came with only ten past questions per topic and
10% turnout. That's about one vote per topic to choose a delegate
with. Even there, stand-in fidelity improved by **1.0 percentage
point** on average. The middle 95% of cities gained between 0.3
and 1.9 points.

At 50% turnout, select **Record length** in Figure 14. With ten
past questions per topic, choosing topic delegates gained 4.1 points
over the district representative. With 50 questions it gained 8.8
points and with 100 it gained 10.8. A personal proxy already gained
9.0 points with the shortest record.

## Does it matter who shows up?

In section 3 I imagined two cities with the same turnout. In one
city, everyone voted half the time. In the other, half the residents
never voted.

I tried a less extreme version of that comparison. At 50% turnout,
making residents' voting rates more similar to each other increased
the advantage of topic delegates by 3.0 points relative to the
Geneva pattern. Spreading the rates farther apart reduced it by 1.1.

One possible explanation is that turnout matters on both sides of
a delegation. Someone who votes on almost everything makes an
attractive delegate. But if total turnout is fixed, the more votes
that person casts, the fewer votes everyone else has to build a
record of their own.

You can have the same problem within a single person's record. Say
I vote on every housing question because I follow local development
closely. I leave taxes to somebody else. Which of those two topics
do I have the better record to choose a delegate on?

When I let residents vote more often on topics they cared about,
keeping their overall voting rates the same, the advantage of topic
delegates fell by 0.8 points. With a stronger preference for voting
on their favorite topics, it fell by 2.3.

## How much better would someone have to look?

Remember resident 283's housing choice? The model estimated a
74.7% match with the delegate and 67.2% with the representative.
That's a 7.5-point difference. Would that be enough to persuade
you to switch?

Select **Trust margin** in Figure 14. If everyone required a
five-point advantage, the gain from topic delegates fell by just
0.4 points at 50% turnout. A ten-point requirement would have kept
resident 283's housing vote with the representative. Across the
48 cities it reduced the gain by 1.7 points.

It also changed how often people had a vote to consider on someone
else's behalf. On the measure from section 8, which also counts
loops, the share fell from 29.0% to 16.8% in those same cities.

## How many people do I need to choose from?

Cutting the list of willing delegates to a fifth of the city cost
just 0.4 points at 50% turnout. Changing the population from 500
to either 200 or 1,000 moved the advantage by about half a point
or less.

City size mattered a good deal more for how many votes one person
could decide. In a city of 200 at 10% turnout, the largest share
averaged 43.5% on the most concentrated question. I kept districts
at 100 residents, so a single representative in that city could
already speak for half the population.

Given the choice between showing a voter hundreds more candidates
and learning a little more about the voter, these results make me
want to try the second one.

<!--
NOTES FOR BEN

At 50%, the 48-city baseline for overhead is 0.167861 + 0.1220,
using trust_margin.10_points own and gap. The 10% turnout interval for
ten questions per topic is 0.003301 to 0.019193 (4_minus_3). City size
200 at 10% gives 0.435 for largest_share_worst, formerly in section 8.

Answered 2026-12-11: the even-turnout explanation is softened to
"probably" (open question 42), since the sweep doesn't report rare voters;
the reason even turnout concentrates votes is left unexplained (43); the
synthetic population needs no note (44); the text now points to Figure 14's
stand-in switch (45).

Things to decide:
1. Figure 14 opens on the range of leads across all variations. The
   personal proxy is available for the seven tested variations across
   record length, views and judging. The data table shows its lead there.
2. The even-turnout explanation ("it does better when everyone has some
   record to choose with") is an inference from two measured facts: the
   lead grows with more even turnout, and rare voters gain least in the main
   run. The sweep itself doesn't report rare voters separately, so it isn't
   tested directly. Soften to "probably" if you'd rather.
3. Concentration with even turnout is reported without a reason (12.6
   points more at 10%). Section 8's draft left it here; I haven't checked
   why.
4. "Which raises the obvious question" hands off to section 10; rewrite to
   taste.
5. The belief-structure sentence quotes the per-topic lead within the
   synthetic population; the synthetic population's lead is 2.4 points
   lower than the CES-fitted city's on the same cities. Both comparisons
   are now explicit in the text.

Where the numbers are bound (2026-12-10). model.json, sweeps[point]: .own
is the point's own result, .gap the city-by-city change from its baseline
on the same 48 cities (the main run, except the two belief-structure points
compared with the one-factor point). Levels: index 0 is 10%, 5 is 50%.
- 20 variations, 48 cities: len(sweeps), sweeps[*].cities.
- Leads at every level: own.contrasts.4_minus_3.stand_in_fidelity.mean is
  positive at every level of every point; its low (2.5th percentile of
  cities) is too. Smallest: record_length.10_per_topic at 10% (mean 0.010,
  low 0.003).
- The proxy everywhere: own.contrasts.proxy_minus_3 on the seven points
  that carry it (record length, belief structure, judging); smallest low
  0.013 (10 per topic, 10%).
- 4.7 less, 1.9 more: gap.contrasts.4_minus_3 at 50% for record_length.
  10_per_topic and .100_per_topic.
- 9.0 and 4.1: record_length.10_per_topic own.contrasts.proxy_minus_3 and
  4_minus_3 at 50%.
- 3.0 more, 1.1 less: gap.contrasts.4_minus_3 at 50% for turnout_spread.
  logit_sd_1_0 and logit_sd_3_5.
- 64.0%, 60.2%, 3.8 against 8.8: main.arrangements.<liquid_representative_
  fallback or representative_with_direct>.light_record_stand_in_fidelity
  at 50%; 8.8 is main.contrasts.4_minus_3. "Fewer than one past question in
  ten" is the model's light-record definition (21.3% of residents at 50%,
  light_record_share).
- 12.6 points more concentrated: turnout_spread.logit_sd_1_0 gap.
  arrangements.liquid_representative_fallback.largest_share_worst at 10%.
- 0.8 and 2.3: gap.contrasts.4_minus_3 at 50% for interest.moderate_spread_
  1_0 and .strong_spread_2_0.
- 1.7; 12.2 points, to 16.8%: trust_margin.10_points gap.contrasts.
  4_minus_3, gap and own .arrangements.liquid_representative_fallback.
  overhead at 50%. About half a point: trust_margin.5_points (-0.4) and
  .each_resident_s_own_0_to_10_points (-0.5).
- 0.4 less: willing.a_fifth_of_residents gap.contrasts.4_minus_3 at 50%.
- 0.6 and 1.8: router_error points, gap at 50% (section 6's draft).
- Half a point or less: city_size points' gap.contrasts.4_minus_3, between
  -0.6 and +0.4 across the dial.
- Within 0.1: belief_structure points' own.contrasts.4_minus_3 at 50% (6.4,
  6.3, 6.4); the two non-matched points' gaps against the one-factor point
  are -0.1 and -0.0.
- The proxy loses about a point: belief_structure.two_blocks_of_four gap.
  arrangements.proxy_representative_fallback.stand_in_fidelity at 50%
  (-1.2, against the one-factor point); one per topic and representative
  with direct voting change by about 0.1 there (-0.14, -0.12).

Facts and where they come from:
- The nine sweep families and their values: model card, Sweeps.
- The synthetic population: prompts/demo-5-liquid-democracy.md, "The
  structural population" (section 5's draft explains it).
- Light record: voted on under 10% of past questions; model card,
  Measures, "The low end".
-->
