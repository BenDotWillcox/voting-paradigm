<!--
Claude's draft, copied from drafts/06-splitting-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# Splitting by topic needs better information

Section 5 left a puzzle. Choosing a different stand-in for each topic should
match you at least as well as choosing one for everything: you could always
pick the same person eight times. Yet chosen from records, it does 4.1
points worse. Why?

Start with what splitting could do if residents knew everyone's true views.
With perfect information, one stand-in per topic matches residents 78.9% of
the time at 50% turnout, against 78.1% for one stand-in for everything.
Splitting helps, but by less than a point, and residents spread their topics
across about five people to get it.

That's small for the reason in section 1. In the CES population the model is
fitted to, positions on the eight topics mostly line up on one axis, so the
person closest to you overall is usually close to you on each topic too. A
second person rarely beats them by much on any one topic. There isn't much
for splitting to win.

Choosing from records, what there is gets lost to luck. Section 2 showed how
the best-looking of 499 candidates on one topic's record is often just the
luckiest. A per-topic choice rests on an eighth of the evidence, so it's
fooled more often, and the correction catches some of that but not all. The
delegates residents choose topic by topic fall about 4 points short of what
their records promised; a personal proxy, judged on everything, falls about
2 short. Eight noisy choices lose more than one careful one gains, and the
small prize goes with them.

## Would a longer record fix it?

If luck is the problem, more evidence should help, and it does, slowly. I
reran 48 of the cities with different lengths of past record. With 10 past
questions per topic, splitting trails the proxy by 4.9 points at 50%
turnout. With 100, it still trails by 3.6. Since perfect information puts
splitting ahead, a long enough record would cross over somewhere, but not
within that range. And at the low end of turnout, longer records don't help
at all: when residents vote on one question in ten, the gap widens from 2.0
points to 3.1.

## Would different views fix it?

The other half of the problem is that there's little to win. That depends on
the public. Section 1 noted that a public less sorted than the CES's might
give splitting more to work with, and the model can test that.

To do it I use a simpler, synthetic population, matched to the fitted one on
how views vary within each topic, but with the links between topics set by
hand. In it, splitting by record costs 1.9 points when topics are as tied together as
the CES's, and 2.6 when they're tied more tightly. Now split the eight topics
into two blocks of four, as closely related as the CES's within each block
but only loosely related across them, a public that agrees on, say, the
economy and disagrees on culture. Splitting by record then costs only 0.9
points, and at the top of the dial it breaks even. With perfect information
it would add 1.5.

So views that cut across topics make splitting worth more, just as you'd
expect. In the populations I ran, they don't make it clearly worth more
than a well-chosen proxy, as long as people choose from records.

## Would judging by everything fix it?

There's a third way to cut down the luck: judge a candidate on one topic
partly by how they vote on the others. If someone agrees with you on seven
topics, that's evidence about the eighth.

The model doesn't do this, by choice. Judging someone on housing by how they
vote on guns rewards general agreement, and nudges everyone toward one
all-purpose delegate. That's the bundle again, and unbundling is the point
of splitting by topic. So the main runs judge each topic on its own record,
and accept what that costs.

Here's what it costs. In a test across 48 cities, judging by other topics too lifts one
per topic by 3.4 points at 50% turnout, to 72.5%, within 0.6 of the proxy.
It doesn't overtake it at any turnout level. And it gathers each resident's
topics onto nearly three fewer people: 3.8 on average. The rule that comes
closest to the proxy is the one that most resembles it.

{{figure: one-or-many}}

That's the lesson of all three tests. In a public like the CES's, what you've
voted on elsewhere is the best evidence you have about who agrees with you
on any one topic, and a personal proxy uses all of it. Splitting pays when
you can tell who agrees with you on each topic, and when your views really
do come apart across topics. The first is a problem of information, and
section 10 asks how to get more.

One worry doesn't hold up. You might think one stand-in for everything would
gather votes on a few popular people. In this model it doesn't: the largest
single decider holds 4.7% of the votes on the worst question at 50% turnout
with a personal proxy, against 4.9% one per topic. Section 8 has more.

What the model can't credit is expertise. In it, nobody knows more than
anyone else, and a good stand-in is just someone who votes like you. In
real life, the most common reason to trust one person on housing and
another on guns is that one of them knows housing. That's a real argument
for splitting by topic, and this model can't measure it.

<!--
NOTES FOR BEN

Things to decide:
1. The design decision paragraph ("The model doesn't do this, by choice").
   The model card says the essay states the decision, why it was made and
   what it gives up; this is my wording of all three. The card's own
   reason cites party sorting (Cohen 2003; Lenz 2012), both still to
   verify, so the draft leaves them out. Add them once checked if you want
   the comparison to party sorting.
2. Sub-headings. Three "Would ... fix it?" questions give the section a
   shape; they're easy to drop if you'd rather it run as one piece.
3. The sentence "Eight noisy choices lose more than one careful one gains"
   is my gloss on why splitting falls short by record. It's the outline's
   explanation (noise plus little to gain), not a separate measurement.
4. "A public that agrees on, say, the economy and disagrees on culture" is
   an illustration, not how the sweep labels its blocks (it just puts
   topics 1-4 and 5-8 together). Cut it if it reads as a claim.
5. The concentration paragraph: the outline asked to check it, and it
   holds at 50% and below; above 60% the proxy's worst question is
   slightly more concentrated (2.6% against 2.4% at 70%, 1.3% against
   1.2% at 90%). "Section 8 has more" assumes Figure 13 stays there.
6. Expertise also appears in the opening's limits paragraph. Keep it in
   both, or let one point to the other.

Caveat to keep in mind (not in the text): the belief-structure points use a
synthetic population, not the CES fit. In it, splitting costs 1.9 points
where the main CES-fitted city costs 4.1, so its numbers compare with each
other, not with the main run. The text says "a simpler, synthetic
population" and quotes only within it.

Where the numbers are bound (2026-12-10). model.json paths, at the level
named (index 5 is 50%, 0 is 10%, 9 is 90%): main.* for the 200-city run,
sweeps[point].own.* or .gap.* for a 48-city sweep point.
- 4.1 points worse: main.contrasts.4_minus_proxy.stand_in_fidelity (-4.12).
- 78.9%, 78.1%, less than a point: main.arrangements.
  perfect_representative_fallback and perfect_proxy_representative_
  fallback .stand_in_fidelity; main.contrasts.perfect_4_minus_perfect_
  proxy (0.82; middle 95% of cities 0.35 to 1.38, all above zero).
- About five people: main.arrangements.perfect_representative_fallback.
  bundling_distinct (4.97).
- One axis: beliefs.topic_direction_first_axis_share in essay-numbers
  (section 1 quotes 82%).
- 499 candidates, one topic's record: section 2 (winners_curse in
  essay-numbers).
- About 4 points short and about 2: main.arrangements.<4 or proxy>.
  chosen_estimate minus chosen_delivered (75.9 against 72.0; 76.8 against
  74.5); section 2's draft quotes the same.
- 48 cities: sweeps[*].cities.
- 4.9 and 3.6 (50%), 2.0 to 3.1 (10%): sweeps[record_length.10_per_topic]
  and [record_length.100_per_topic].own.contrasts.4_minus_proxy.
- 1.9, 2.6, 0.9, 1.5: sweeps[belief_structure.one_factor_matched_to_ces_
  0_87], [one_strong_factor_0_95] and [two_blocks_of_four].own.contrasts.
  4_minus_proxy at 50%; 1.5 is two_blocks_of_four's perfect_4_minus_
  perfect_proxy. Breaks even at the top: two_blocks 4_minus_proxy at 90%
  is +0.1 (middle 95% -1.0 to +1.4).
- 3.4 points, 72.5%, 0.6: sweeps[judging.also_by_other_topics].gap.
  arrangements.liquid_representative_fallback.stand_in_fidelity (3.40),
  .own.arrangements.liquid_representative_fallback.stand_in_fidelity
  (72.46), .own.contrasts.4_minus_proxy (-0.60).
- Doesn't overtake at any level: that contrast's mean is below zero at
  every level (largest -0.30 at 90%).
- Nearly three fewer, 3.8: the judging point's .gap and .own
  bundling_distinct for liquid_representative_fallback (-2.82, 3.82).
  Figure 10 shows the same points (per topic alone is own minus gap:
  69.1% and 6.6 people, which the text avoids quoting directly).
- 4.7% and 4.9%: main.arrangements.<proxy or liquid>.largest_share_worst.

Facts and where they come from:
- The record run and judging point: model card (prompts/demo-5-model.md),
  Revision 12, eval/benchmarks/delegation_model_proxy_record_v1.
- The belief-structure population and its values (0.87 matched to the
  CES, 0.95, two blocks with 0.87 within and 0.2 across):
  prompts/demo-5-liquid-democracy.md, "Robustness sweeps" and "The
  structural population".
- The per-topic judging decision and its reason: model card, "Judged per
  topic only, by choice", and the dated decision of 2026-12-08.
- Expertise left out by design: model card, The city.
-->
