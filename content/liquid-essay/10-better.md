<!--
Claude's draft, copied from drafts/10-better-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# Finding better stand-ins

Every section so far has run into the same wall. Choosing from records is
noisy, and the noise costs the per-topic choice most. So how much is it
costing?

The model can answer that, because it can do something no real city can: let
everyone choose knowing exactly how everyone else would vote. I call that the
perfect-information choice. It isn't a ceiling. Its rule for choosing is the
same simple one, and a better rule could do better. But it's a fair
benchmark for what a voting record leaves on the table.

For one stand-in per topic, it leaves a lot. At 50% turnout, perfect
information would lift one per topic from 69.0% to 78.9%, a gain of 9.9
points. A personal proxy would gain 5.0, from 73.1% to 78.1%. Those are
the dashed lines in Figure 7 and the hollow points in Figure 8.
Records cost splitting twice what they cost the proxy, which is the puzzle of
section 6 seen from the other side: with perfect information, splitting
comes out ahead.

The cost is largest where turnout is lowest. When residents vote on one
question in ten, perfect information would add 13.3 points to one per topic;
when they vote on nine in ten, 6.0. Thin records hide good stand-ins, and
often they can't show anyone better than your representative at all. At 10%
turnout, residents hand on fewer than half their topics; with perfect
information, everyone but the five representatives hands on every one.

## Records have two sides

The model chooses by comparing a candidate's ballots with yours, on the past
questions you voted on. So a record has two sides: theirs, and yours. If you
rarely vote, there's little to compare against, however long their record
is.

That's why the residents who rarely vote gain least. Those who voted on
fewer than one past question in ten get 64.0% from one per topic at 50%
turnout. With perfect information they'd get 78.9%, the same as everyone
else. So records leave 14.9 points on the table for them, half as much again
as for the city as a whole. The people records serve worst are the ones
better information would help most.

## Ways to know more

How could people learn more about who agrees with them? Some ways the model
can test, and some it can only point at.

**Wait.** Records grow. Doubling the record, from 50 past questions per
topic to 100, lifts one per topic by 1.9 points at 50% turnout. That's
about a fifth of what perfect information adds, and in a real city it
would likely take years.

**Borrow across topics.** Judge a candidate on housing partly by how they
vote on everything else. In this model it's the cheapest improvement, 3.4
points, but as section 6 showed, it does it by gathering each resident's
topics onto fewer people. It works by bundling again.

**Know yourself better.** If the gap is widest for people who rarely vote,
part of the fix is on the voter's side of the record. A model of your own
preferences, built from a few questions rather than years of ballots, could
predict who agrees with you before you've voted on much. The [preferences
demo](/preferences) on this site builds that kind of model. I haven't
tested whether it would find better stand-ins.

**Ask other people.** Delegates could publish statements of what they'd do.
Friends and colleagues could vouch for them. Organizations could endorse
them. A service could recommend them. None of these is in the model, and
each could be wrong in ways a record isn't: a statement costs nothing to
make, and an endorsement spreads whoever is already popular.

Whatever the source, I'd hold any ranking of delegates to one test: a voter
should be able to check it against their own record. Something like "She
voted with you on 17 of the 20 housing questions you both voted on" can be
checked. A score
from a model nobody can inspect can't, and a ranking that can be steered can
be used to steer people. Even the order of a list nudges.

## The price of knowing more

Better information has a cost, and section 8 measured it. With perfect
information, residents converge on the few people who both agree with them
and almost never miss a vote. Votes gather: the largest single decider holds
10.2% of the worst question at 50% turnout, against 4.9% choosing from
records, and 37.8% at 10% turnout, nearly twice a district representative's
20%. Anything that helps people find better stand-ins will probably also
hand more votes to fewer of them. That's a trade to design for, with limits
or with warnings when one person's share grows, not a reason to keep people
uninformed.

Miller's console is here, and his plain version, one stand-in you choose for
everything, works in this model with the records a city already keeps. The
rest of his idea, a different stand-in for each kind of question, needs
something the model can only point at: a better way to tell who agrees with
you on each topic. And then evidence from real people that they would use
it.

<!--
NOTES FOR BEN

Things to decide:
1. The ending reuses the opening's last line ("Miller's console is here,
   and in this model his plain version works"). It's meant as an echo; if
   section 11 or the close also ends on Miller, keep only one.
2. "With limits or with warnings when one person's share grows" is a design
   suggestion the model doesn't test. Cut it if you'd rather the section
   stay descriptive.
3. The "17 of the 20 housing questions" example is invented to show what a
   checkable ranking looks like; it isn't from the data, so it's now
   introduced with "something like" (2026-12-11, open question 47).
4. The preferences demo is described only as building a model of a
   person's preferences from a few questions; nothing is claimed about its
   accuracy. If the demo's page changes name or route, update the link.
5. "In a real city it would likely take years" is a judgment, not a
   number: it depends on how many ballot questions a city has. Softened
   with "likely" (open question 48).
6. No new figure, as the outline says: the text points at Figure 7's dashed
   lines and Figure 8's hollow points. The rare-voter and reach
   numbers aren't in any figure.
7. Section 8's draft promised this section would carry the concentration
   trade through; "The price of knowing more" does.

Where the numbers are bound (2026-12-10). model.json, main run, 200
cities; level index 0 is 10%, 5 is 50%, 9 is 90%.
- 69.0%, 78.9%, 9.9: main.arrangements.liquid_representative_fallback and
  .perfect_representative_fallback .stand_in_fidelity at 50%; main.
  contrasts.perfect_minus_record_4 (0.099; middle 95% of cities 8.5 to
  11.4).
- 73.1%, 78.1%, 5.0: proxy_representative_fallback and perfect_proxy_
  representative_fallback .stand_in_fidelity at 50%; main.contrasts.
  perfect_minus_record_proxy (0.050).
- "With perfect information, splitting comes out ahead": main.contrasts.
  perfect_4_minus_perfect_proxy, positive at every level (0.8 at 50%).
- 13.3 and 6.0: perfect_minus_record_4 at 10% and 90%.
- Fewer than half at 10%: liquid_representative_fallback.reach at 10%
  (0.437). Everyone but the five representatives: perfect_representative_
  fallback.reach is 0.990 at every level; representatives never delegate
  and are 5 of 500 residents (model card, City).
- 64.0%, 78.9%, 14.9: liquid_representative_fallback and perfect_
  representative_fallback .light_record_stand_in_fidelity at 50% (light
  record: voted on under 10% of past questions); "the same as everyone":
  perfect_representative_fallback.stand_in_fidelity at 50% is also 78.9%.
- 1.9: sweeps[record_length.100_per_topic].gap.contrasts.4_minus_3 at 50%
  (48 cities; one per topic's own fidelity rises by the same 1.9 since
  representatives don't change). "About a fifth": 1.9 of 9.9, which mixes
  the 48-city sweep with the 200-city main run.
- 3.4: sweeps[judging.also_by_other_topics].gap.contrasts.4_minus_3 at 50%
  (section 6's draft).
- 10.2% and 4.9%; 37.8%; 20%: perfect_representative_fallback and liquid_
  representative_fallback .largest_share_worst at 50% and 10%;
  representative.largest_share_worst (section 8's draft).
- "Converge on the few people ...": essay-numbers city.who_is_chosen
  (section 8's draft).

Facts and where they come from:
- What the perfect-information choice is, and why it's a benchmark, not a
  ceiling: model card, Measures, "Perfect-information choice".
- How a choice by record compares ballots (on the past questions the
  resident voted on): model card, "Correcting for luck", the method.
- Better ways to find a stand-in, and a ranking checkable against your own
  record versus opaque or steerable rankings: model card, "Ideas the model
  raises but does not test".
-->
