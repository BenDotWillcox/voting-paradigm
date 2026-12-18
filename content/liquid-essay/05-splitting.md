# When does it help to choose by topic?

Say I'm looking for a housing delegate. I find two people whose
housing records look about the same. One of them agrees with me on
almost everything else. The other disagrees with me on almost
everything else.

Should I care?

There's a reason I left those other votes out of the original
comparison. If I give someone credit for agreeing with me on taxes
every time I go looking for a housing delegate, I'm going to end up
recommending a lot of the same people for housing and taxes.

I wanted to see how much that mattered. I also wanted to know
whether I could get better results just by giving people more
housing votes to look at.

## What if I use the rest of the record?

In the opening I used 97 votes on other topics to help resident
101 choose a delegate for guns and policing. Here's how that same
rule would work for my housing vote.

Normally, when I have very few housing votes to compare, I give
more weight to how often two residents typically agree on housing.
This time I also used what I knew about how often *these two
residents* agreed on the other seven topics. I made the same change
when estimating agreement with the district representative.

Across the 48 cities I tested at 50% turnout, stand-in fidelity
rose from 69.1% to 72.5%. Take a look at what happened to the
number of people residents chose in Figure 9.

{{figure: one-or-many}}

Among residents who delegated, the average number of different
delegates fell from **6.6 to 3.8**. Using the rest of the record
closed most of the gap with a personal proxy. It also led residents
to give several topics to the same person.

That still left a gap of 0.6 percentage points. Figure 9 keeps
the original rule for topics where you have no record. In the
separate check I described in the opening, letting your personal
proxy take those topics brought the two approaches even.

## What if I wait for more housing votes?

I went back to judging housing delegates on housing alone and
gave the city ten past questions per topic, then 100. At 50%
turnout, the advantage of a personal proxy fell from 4.9 points
to 3.6. Even with 800 past questions to draw from, residents were
still better off on average choosing one person.

At 10% turnout, the gap actually grew. With the longer record,
topic delegates improved from 61.1% to 64.2%. Personal proxies
improved from 63.1% to 67.3%.

Each housing vote I cast gives me evidence about both my potential
housing delegate and my potential proxy. While I wait for the next
housing vote, I can keep learning about the proxy from votes on
the other seven topics.

## What if agreement on housing tells us less about other topics?

In section 1 I mentioned how closely people's views on different
topics line up in the survey. I can change that in the simulation.

For this test I built a simpler population. I kept the variation
in people's views within each topic similar to what I found in the
survey, then set the relationships between topics myself. That
changes the starting point, so I'll compare these cities with
each other.

At 50% turnout, with the topics about as closely related as in
the survey, a personal proxy led by 1.9 points. When I made the
topics even more closely related, the lead grew to 2.6.

Then I split the eight topics into two groups of four. Agreement
on one topic still told you quite a bit about the other three in
its group, but very little about the four in the other group.

The proxy's lead fell to **0.9 points**. At 90% turnout the two
approaches were about even. What changed was how well one person
could cover all eight topics. The topic delegates did about as well
as before.

Give those same residents perfect information at 50% turnout and
choosing by topic comes out **1.5 points ahead**. In the original
cities it was 0.8 points.

So if I'm going to go to the trouble of finding a second delegate,
I'd start with a question about the first one. Is there a set of
decisions where we consistently disagree?

And why would I expect that set of decisions to line up with one
of the eight topics I picked for this simulation?

<!--
NOTES FOR BEN

For the short and long records at 10% turnout, see model.json,
sweeps[record_length.10_per_topic, record_length.100_per_topic].own
.arrangements.{liquid_representative_fallback,proxy_representative_fallback}
.stand_in_fidelity, index 0. The estimate using other topics is in
delegation/model/estimates.py, corrected_two_level. The opening's check
on unseen topics is separate from the judging sweep in Figure 9.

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
  Figure 9 shows the same points (per topic alone is own minus gap:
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
