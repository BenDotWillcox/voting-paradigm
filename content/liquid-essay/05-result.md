<!--
Claude's draft, copied from drafts/05-result-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# Choosing your own stand-in is the big win

Start with the city as it is: representative democracy where you may also
vote yourself. At 50% turnout, residents vote on about half the questions.
On the other half their representative's ballot counts for them, and it's
the one they'd have cast 60% of the time. That's the number to beat. Every
arrangement below changes only one thing: who stands in on the questions you
skip.

Take the two costs from section 1 one at a time. First, let each resident
choose one stand-in for everything, by the rule in section 2: the person
whose past votes match theirs best, if they beat the representative. That's
Miller's proposal, and liquid democracy used with one delegate.

It's a big change. Stand-in fidelity rises from 60.2% to 73.1%: on the
questions residents skip, the ballot counted for them matches them 12.9
points more often. That isn't an average propped up by a few cities. Across
the middle 95% of the 200 cities, the gain runs from 9.4 to 16.9 points.

You can watch it happen in the example city. Switch between representatives
and personal proxies and the residents' dots shift colour, district by
district.
The city's total goes from 63% to 73%.

{{figure: city-live}}

The gain grows with turnout: 6.0 points when residents vote on one question
in ten, 12.9 at half, 16.2 at nine in ten. The more people vote, the longer
everyone's record, so the choice is better informed, and fewer residents are
left without one. When residents vote on one question in ten, 30% of them
keep their representative for everything: their record is too short, or
nobody on it does better. At nine in ten, nearly everyone chooses someone.
Even at one question in ten, the middle 95% of cities gain between 3.7
and 9.3 points.

{{figure: across-cities}}

The proxy could do better still. Choosing with perfect information, knowing
everyone's true views, it would match residents 78.1% of the time, 5 points
more than choosing from the record. That gap is the price of learning from
a record, and section 10 asks how to shrink it.

Now the second step: let residents choose a different stand-in for each
topic. That's liquid democracy as it's usually described, and it's still
well ahead of the representative: 69.0%, 8.8 points better, with the middle
95% of cities ahead at every turnout level. But it's 4.1 points behind one
proxy for everything. Splitting by topic, chosen from records, gives back
part of what choosing your own stand-in won. Section 6 is about why.

{{figure: two-steps}}

An average can hide people made worse off, and delegation does make some
ballots worse. Take the questions residents skip and hand to a proxy. On 23%
of them, the proxy's ballot matches where the representative's would have
gone against them. On 12.5%, it goes the other way. Most residents come out
ahead: stand-in fidelity rises for 78% of them and falls for 11%. Losses are
more common where residents have voted little: with one to four past votes
on a topic, 14.1% of handed-over questions turn against them, against 10.5%
with 25 or more. Choosing one per topic, more residents lose: fidelity
rises for 71% and falls for 17%.

{{figure: gains-losses}}

So in this model, Miller's plain version is where the gain comes from: one
stand-in you choose yourself, with your own vote first. Splitting by topic
is what liquid democracy can add on top. The next section asks when it pays.

<!--
NOTES FOR BEN

Things to decide:
1. Figures 6 and 9 now show the personal proxy (2026-12-10). Figure 6's
   switch has it second, after representatives, and opens on it. Figure 9
   switches between the personal proxy (the default) and one per topic,
   with a new first row for topics the resident has never voted on (only
   the proxy stands in there; one per topic shows a dash). One wrinkle:
   Figure 6's switch labels one per topic "Liquid, representative
   fallback", the shared label every figure uses, while Figure 9 says
   "One per topic". Worth making the shared labels match the essay's
   words in one pass.
2. "Liquid democracy as it's usually described" for one delegate per
   topic: the opening frames both as liquid democracy (Miller's one proxy
   and the per-topic version); check it reads as you'd like.
3. The proxy stands in even on topics a resident has never voted on
   (one per topic can't: there's no record to choose from). There it turns
   20.4% of handed-over questions to matching and 16.4% against, the
   highest loss rate of any record length
   (proxy_representative_fallback.versus_*_0 at 50%). Figure 9's first row
   now shows it. A possible sentence after "with 25 or more": "On topics
   they've never voted on, where only a proxy can stand in, 16.4% turn
   against them." Left out of the text for now.
4. The last paragraph hands off to section 6; it overlaps the opening's
   close ("Miller's console is here, and in this model his plain version
   works"). Keep one of them strong.

Where the numbers are bound (2026-12-10). model.json paths are
main.arrangements.<key>.<measure> or main.contrasts.<name>.stand_in_fidelity
at the level named (index 5 for 50%, 0 for 10%, 9 for 90%); essay-numbers
paths are into public/data/liquid-story/essay-numbers.json.
- About half: the turnout dial's setting (each level is the mean voting
  rate over residents).
- 60% and 60.2%: representative_with_direct.stand_in_fidelity (0.602).
- 73.1%: proxy_representative_fallback.stand_in_fidelity.
- 12.9 points, 9.4 to 16.9: contrasts.proxy_minus_3 mean, low, high.
- 63% to 73% (example city): city.stand_in_fidelity.
  representative_with_direct (0.630) and .proxy (0.727) in essay-numbers;
  pooled over residents as Figure 6's running total is. Per topic would be
  .per_topic (0.691).
- 6.0, 12.9, 16.2: contrasts.proxy_minus_3 mean at 10%, 50%, 90%. 3.7
  to 9.3: its low and high at 10%.
- 30%: 1 minus proxy_representative_fallback.reach at 10% (0.697). The
  proxy is all or nothing, so the share of resident-topics delegated is
  the share of residents who choose. Nearly everyone: reach 0.990 at 90%;
  the 1% left is mostly the five representatives, who never delegate.
- 78.1%, 5 points: perfect_proxy_representative_fallback.
  stand_in_fidelity; contrasts.perfect_minus_record_proxy (5.0).
- 69.0%, 8.8 points: liquid_representative_fallback.stand_in_fidelity;
  contrasts.4_minus_3 (its low is above zero at every level, lowest 1.6 at
  10%). 4.1 points behind: contrasts.4_minus_proxy (-4.1).
- 23%, 12.5%: proxy_representative_fallback.versus_against_to_matching
  (0.231), .versus_matching_to_against (0.125). Shares of the questions a
  resident skips on a topic handed to a proxy.
- 78%, 11%: proxy_representative_fallback.versus_residents_rise (0.782),
  .versus_residents_fall (0.107); shares of residents with any question
  they skip.
- 14.1%, 10.5%: proxy_representative_fallback.
  versus_matching_to_against_1-4 (0.141) and _25+ (0.105).
- 71%, 17%: liquid_representative_fallback.versus_residents_rise (0.707),
  .versus_residents_fall (0.173).

Facts and where they come from:
- The comparison changes only who stands in on skipped questions: model
  card, Measures (stand-in fidelity) and "The city" (turnout the same
  under every arrangement).
- The proxy's rule: model card, "The personal proxy (Revision 11)".
- "Liquid democracy used with one delegate": the essay's wording rule
  (outline, "Wording rules").
- Perfect information "knowing everyone's true views": model card,
  Measures; a benchmark, not a ceiling.
- Every number is an average over the 200 cities unless it says the
  example city; "middle 95%" is the 2.5th to 97.5th percentile of
  per-city values (model card, Scenarios).
-->
