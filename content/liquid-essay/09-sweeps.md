<!--
Claude's draft, copied from drafts/09-sweeps-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# What the result depends on

A model is only as good as its assumptions, and every number so far rests on
one set of them. So I changed each assumption, one at a time: how long a
record people have, how unevenly they vote, how their views hang together,
how big the city is, whether they vote mostly on topics they care about, how
often the router errs, how much better a stranger must look before people
leave their representative, how candidates are judged, and who is willing to
serve. That's 20 variations in all, each run on 48 of the cities across the
whole turnout dial. Figure 14 shows every one, including the ones that are
bad for liquid democracy.

The direction never changes. In every variation, at every turnout level,
choosing one stand-in per topic leads representative democracy with direct
voting. The smallest lead anywhere is 1.0 point, with only 10 past questions
per topic and residents voting on one question in ten, and even there the
middle 95% of cities are ahead. Where I also ran the personal proxy, it
leads everywhere too; Figure 14's stand-in switch shows it for those
variations. What changes is the size of the lead.

{{figure: sweeps-explorer}}

## What moves it most: the record

The biggest lever is how much of a record people have to choose with. With
10 past questions per topic, instead of the main run's 50, one per topic
leads by 4.7 points less at 50% turnout; with 100, by 1.9 more. A personal
proxy, which pools the whole record, holds up far better on short records:
with 10 per topic it still leads by 9.0 points, where one per topic leads by
4.1. That's section 6's luck again.

How unevenly people vote matters in a way I didn't expect. The main run is
as uneven as Geneva. In a more even city, the lead grows by 3.0 points at 50%
turnout; in a less even one, it shrinks by 1.1. So liquid democracy
probably doesn't need a class of frequent voters to stand in for rare ones,
and probably does better when everyone has some record to choose with. Rare
voters are the residents
who gain least: in the main run, those who voted on fewer than one past
question in ten get 64.0% from one per topic against 60.2% from their
representative, a gain of 3.8 points against 8.8 across everyone. A more
even city has fewer of them. It also gathers votes more at low turnout: the
worst question at 10% turnout is 12.6 points more concentrated than in the
same cities run as unevenly as Geneva.

If people vote mostly on the topics they care about, they delegate exactly
where their own record is thinnest. That costs 0.8 points with a moderate
pull towards favourite topics and 2.3 with a strong one.

## What it costs to be careful

People may not leave a representative they know for a stranger who looks
only slightly better. If a stand-in must look 10 points better before anyone
switches, the lead falls by 1.7 points, and far fewer people end up holding
others' votes: the share of questions where someone else's vote reaches a
resident falls by 12.2 points, to 16.8%. A 5-point margin, or a margin of
each resident's own anywhere from 0 to 10, costs about half a point.

If only a fifth of residents publish their records and can be chosen, the
lead hardly moves, 0.4 points less, though votes gather more (section 8).
And routing errors at the rates the router test measured cost 0.6 points,
1.8 at three times those rates (section 7).

## What barely moves it

City size moves the lead by half a point or less either way; what it moves
is concentration, as section 8 showed.

How views hang together barely matters either, which may be the most
surprising result. In the synthetic population of section 6, the lead of one
per topic over representatives is the same to within 0.1 points whether
views line up on one axis, line up more tightly, or fall into two blocks.
When views come apart, what changes is the personal proxy, which loses about
a point; that's why splitting looks relatively better in section 6. One per
topic itself stays put, and so do representatives. That fits sections 5 and
6: the gain comes from choosing your own stand-in, not from splitting.

So the result is robust in direction and sensitive in size, and what it's
most sensitive to is information: how much of a record people have to choose
with. Which raises the obvious question.

<!--
NOTES FOR BEN

Answered 2026-12-11: the even-turnout explanation is softened to
"probably" (open question 42), since the sweep doesn't report rare voters;
the reason even turnout concentrates votes is left unexplained (43); the
synthetic population needs no note (44); the text now points to Figure 14's
stand-in switch (45).

Things to decide:
1. Figure 14 now has a stand-in switch: one per topic with either
   fallback, and the personal proxy for record length, how views hang
   together and how candidates are judged, the only families it was run on
   (added 2026-12-10). On the other tabs the switch offers one per topic
   only, and the caption says why. The data table has a column for the
   proxy's lead, with — where it wasn't run. The text says "where I also
   ran the personal proxy, it leads everywhere too"; you could point
   readers to the switch there.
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
   lower than the CES-fitted city's on the same cities, which the text
   doesn't mention. Worth a note if a reader compares Figure 14's lines.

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
- 0.6 and 1.8: router_error points, gap at 50% (section 7's draft).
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
  structural population" (section 6's draft explains it).
- Light record: voted on under 10% of past questions; model card,
  Measures, "The low end".
-->
