# How would you choose a delegate before your first vote?

Suppose you've just moved to the city. You're trying to decide
who to trust with your housing votes. I can show you every vote
each of 499 potential delegates has ever cast.

Which one would you like me to recommend?

So far, the first thing I've done to answer that question is pull
up your voting record. You don't have one.

At 50% turnout, **1.6% of residents** in the simulation got through
all 400 past questions without casting a single vote. The city
had plenty of information about their potential delegates. Neither
of my rules for choosing by record could recommend anyone to them.
Their votes stayed with their district representatives.

For those residents, stand-in fidelity was **59.8%** under all
three systems. When I gave them perfect information about how
often they'd agree with each potential delegate and how often
that person would vote, choosing by topic got them to **79.0%**.

## Who has the most to gain?

Quite a few more residents had a record, but a short one. Just
over one in five voted on fewer than 40 of the 400 questions,
including those who never voted.

For that group, district representatives matched them 60.2% of the
time. Topic delegates got them to 64.0% and a personal proxy got
them to 69.0%. With perfect information, topic delegates reached
78.9%.

That's a **14.9-point gap** between choosing topic delegates by
record and choosing with perfect information. Across the whole
city the gap was 9.9 points. The people who stood to gain the
most from a better recommendation had given me the least to
work with.

How much of that gap could I close by asking a few questions
before you ever voted?

Here's a place I'd borrow from the Swiss voting advice tool in
section 2. I'd start by letting you answer a handful of past
ballot questions. You could see how the people you're considering
voted on those same questions. You could also tell me which of
those votes mattered most to you.

The [preferences demo](/preferences) on this site takes a related
approach. It tries to learn about your views from a small number
of answers. I haven't tested how well it would do at recommending
a delegate. I'd want to judge those recommendations on a different
set of questions from the ones I used to make them.

## What would you want to see?

Suppose the first name on the list comes with a note that says,
"You agreed on 17 of the 20 housing questions you both voted on."

That's helpful. Now suppose you voted on 50 housing questions.
What happened on the other 30?

I'd want to see the **direct agreement** on those 20 shared votes
alongside the delegate's **voting rate**. I'd also want to know
how often I would have gotten the vote I wanted on the other 30
after following the chain. And I'd want to open the three questions
we disagreed on. One of them might be the reason I went looking
for a housing delegate in the first place.

There are other ways to find that first name. A friend could
recommend someone. A neighborhood association could endorse them.
The delegate could write down what they'd like the city to do
about housing. Each gives me a reason to look at a particular
person before I have a record of my own.

Whoever puts the list together has a fair amount of influence
over whom I consider. If I sort by agreement, someone who matched
me twice in two votes can end up ahead of someone who matched me
17 times in 20. If I sort by voting rate, I might get a very
reliable opponent.

That's why I'd want the voter to be able to change the order,
see what went into the estimate and compare the actual votes.
The part I can't settle by running another city is which of those
things people would take the time to do.

<!--
NOTES FOR BEN

All short-record numbers come from public/data/liquid-story/model.json
main.arrangements at level 0.5 (index 5). empty_record_share = 0.0156,
empty_record_stand_in_fidelity = 0.598233 by record or representative,
0.790177 perfect topic. light_record_share = 0.21305; matching results
in light_record_stand_in_fidelity are 0.602136 representative, 0.639808
topic, 0.690237 proxy, 0.789197 perfect topic. The 17 of 20 illustration
is hypothetical. No questionnaire-based recommendation was evaluated.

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
6. No new figure, as the outline says: the text points at Figure 6's dashed
   lines and Figure 7's hollow points. The rare-voter and reach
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
  (section 5's draft).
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
