<!--
Claude's draft, copied from drafts/03-chains-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# When your stand-in doesn't vote

Choosing someone who votes like you solves half the problem. The other half
is that they won't vote on everything either. The people residents choose
vote a lot, but even they skip some questions: the median per-topic delegate
in the example city skips about one in fourteen. Every question they skip is
a vote of yours with nowhere to go.

Liquid democracy's answer is to let delegation pass along. If your stand-in
skips a question, your vote goes to whoever they chose for that topic, then
to whoever that person chose, and so on, until it reaches someone who votes.
Their ballot counts for you. Your own vote still comes first: if you vote,
nothing gets passed anywhere. The same goes for everyone along the chain.
The first person on it who votes decides, for themselves and for everyone
whose votes reached them.

Chains can loop. People who vote alike often choose each other: in the
example city, residents 204 and 395 each hand their civil-rights vote to the
other. If either of them votes, the other's vote reaches them. A loop only
causes trouble when nobody in it votes, and then it's just one more way for
a chain to come up empty. On the civil-rights question in Figure 4, neither
votes, so each of their votes falls back to their own representative; pick
that question and "No one along the chain votes" to follow them.

When a chain does come up empty, something has to happen. One option is
that your vote isn't counted, as in a direct democracy when you skip a
question. Call that the abstention fallback. The other is that your
representative votes for you, as they would today: the representative
fallback. It's the one this essay uses, because it means a city could add
delegation to the system it already has rather than replace it.
Representative democracy stays underneath, as a floor.

Figure 4 lets you follow single votes through the example city. At the
turnout level I quote, most handed-on votes stop at the first step: of the
votes residents passed to a stand-in, 79% reached someone who voted right
away. Another 20% went further along a chain, up to five steps. Only 1.5%
found nobody and fell back to the resident's representative.

{{figure: follow-one-vote}}

How often a chain comes up empty depends on how many people vote. Across
200 cities, when residents vote on one question in ten themselves, 12% of
the votes handed to a per-topic delegate find nobody who votes. At the
level I quote it's 1.7%, and when residents vote on nine questions in ten,
0.3%. A personal proxy's chains come up empty less often (3.6% at one in
ten), since the person you choose for everything is usually among the most
reliable voters in the city.

So the fallback matters most when few people vote. Hold every resident's
delegates fixed and change only the fallback, and the representative
fallback raises stand-in fidelity by 2.9 points when residents vote on one
question in ten, by 0.9 points at half, and by 0.2 points at nine in ten.

There's a twist. Without a fallback, it pays to be pickier about whom you
choose. In the model's abstention arrangement, a candidate's skipped
questions count against them when residents compare records, so residents
favour people who reliably vote and hand over fewer topics (21% of them
rather than 44% at one question in ten). That recovers more than half of
what dropping the fallback cost: 1.7 of those 2.9 points. Once residents
vote on about a third of questions, the two designs are within a fraction
of a point of each other.

Either way the shape is the same. When few people vote, a delegated vote
often finds no one, and the fallback catches it. When most people vote,
nearly every chain ends in a ballot and the fallback hardly matters. From
here on, the essay uses the representative fallback.

<!--
NOTES FOR BEN

Things to decide:
1. The example-city shares in the Figure 4 paragraph (79% first step, 20%
   further, 1.5% fell back, up to five steps) are whole-city counts over
   all 160 scored questions, now in essay-numbers.json (city.chains, added
   2026-12-10; the figure's own table still counts only its eight featured
   questions). The 200-city failure share at the same level (1.7%) is in
   model.json and agrees.
2. "The one this essay uses" (Ben, 2026-12-10), replacing "the one I think
   liquid democracy should use".
3. Loops now use real residents (2026-12-11, open question 27): 204 and
   395 hand civil rights to each other (votes.delegate, topic 0), and on
   Figure 4's civil-rights question (scored question 11, the one with the
   most chains) neither votes, so both are its only two "No one along the
   chain votes" examples, each falling back to their own representative
   (districts 3 and 4 as the essay numbers them).
4. Open question 28, put more plainly: under the personal proxy, a chain
   follows proxies. If your proxy skips a question, your vote goes to your
   proxy's proxy, and so on, whatever the question's topic. Under one per
   topic it follows each person's choice for that question's topic. The
   section describes only the per-topic chain. A sentence such as "With a
   personal proxy, the chain simply follows each person's proxy" would
   cover the other.

Where the numbers are bound (2026-12-10). Paths into
public/data/liquid-story/essay-numbers.json
(scripts/build_liquid_essay_numbers.py) unless a file is named:
- One in fourteen: city.rates.delegate_skip_median.
- 79%, 20%, five steps, 1.5%: city.chains.first_delegate_share,
  .further_share, .longest, .found_nobody_share.
- Every 200-city number: model.json (main.arrangements and main.contrasts).

Facts and where they come from:
- Chains, loops, the two fallbacks, "your own vote comes first", "whoever
  votes keeps the decision": prompts/demo-5-model.md, "Rules shared by 4
  and 5" (chains and loops; the fallback) and the Arrangements table.
- "Skips about one in fourteen": example city at 0.5, median voting rate of
  the per-topic delegates residents chose (by_level["0.5"].rate over
  votes.delegate.liquid_representative_fallback): 92.7%, so 7.3% skipped.
- Example city at 0.5, liquid with representative fallback, every resident
  and scored question (votes.casts, votes.delegate, traced the way
  lib/liquid/essay/follow-vote.ts does): 31,158 handed-on votes; 24,508
  (78.7%) reached a first delegate who voted; 6,184 (19.8%) went further
  (5,319 two steps, 765 three, 92 four, 8 five); 466 (1.5%) found nobody
  (338 ending at someone who kept the topic with their representative, 128
  on a loop). For the personal proxy: 88.2% first step, 11.6% further,
  0.1% nobody.
- 200 cities (model.json main.arrangements), failed_share (handed votes
  that find nobody who votes): per topic 12.0% at 0.1, 1.7% at 0.5, 0.3%
  at 0.9; personal proxy 3.6% at 0.1. Under the representative fallback the
  share left with no ballot at all (lost_share, the representative absent
  too) is 0.5% at 0.1.
- Fallback's value: contrasts.fallback_contribution (arrangement 4 minus
  arrangement 4's delegates with the abstention fallback), stand-in
  fidelity: +2.9 at 0.1 (middle 95% of cities +1.2 to +5.1), +0.9 at 0.5,
  +0.2 at 0.9.
- The twist: contrasts.choosing_with_skips (4's delegates with the
  abstention fallback minus arrangement 5): -1.7 at 0.1, so 5's choice
  rule recovers 1.7 points; 4_minus_5 is +1.2 at 0.1, +0.2 at 0.3 (middle
  95% -0.5 to +1.0), -0.2 at 0.5 and -0.1 at 0.9, with the middle 95%
  spanning zero from 0.3 up. Reach (share of resident-topics handed over)
  at 0.1: 43.7% under 4, 21.1% under 5.
- Bind every number to the data before publishing.
-->
