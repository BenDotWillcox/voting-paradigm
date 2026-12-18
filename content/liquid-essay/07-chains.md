# What happens if your delegate doesn't vote?

Suppose I skip the vote on the zoo fund and the router sends it
to my friend who studies tree frogs. She skips it too. Following
the rule from section 2, I look up who she picked to vote for her.

What if she picked me?

Residents 204 and 395 in the example city did just that. Each
chose the other to vote on civil rights.

Suppose 204 votes Yes and 395 votes No. Each gets the vote they cast.
If 395 sits this one out, 204 casts two votes for Yes. If 204 sits
it out instead, 395 casts two votes for No.

The interesting case is the one that actually came up in Figure 12.
They both sat it out.

Select **No delegate votes** and follow resident 204's vote. It goes
to 395, who sends it right back to 204. I could keep going around
that loop as long as I like. I'm never going to find a ballot.

{{figure: follow-one-vote}}

The reason I'm comfortable letting two people choose each other
is that **the first person who votes decides**. A loop only
becomes a problem when everyone in it sits out.

In the topic version, I follow each person's choice for the topic
at hand. In the personal proxy version, I follow each person's
proxy. Either chain can end in a loop or reach someone who didn't
vote and never chose a delegate.

In both cases I use the **representative fallback**. The vote
goes to the district representative of the person I started with.
If that representative also skipped the question, no ballot counts
for that resident.

So which votes counted for 204 and 395?

Both would have voted No. But 204 lives in District 3, whose
representative voted Yes. Resident 395 lives in District 4, whose
representative voted No. Two people who agreed with each other and
chose each other ended up on opposite sides of the tally.

## How often does the representative have to step in?

At 50% turnout in the example city, the first topic delegate cast
**78.7%** of the votes residents handed over. Someone farther along
the chain cast another **19.8%**. In eight cases, the fifth delegate
was the first to vote.

That leaves **1.5%** for the fallback. Of those 466 votes, 128 ended
in a loop. The other 338 reached someone who hadn't chosen a delegate
for that topic.

Across all 200 cities, the representative had to step in for 12.0%
of votes handed to topic delegates at 10% turnout. That fell to
1.7% at 50% turnout and 0.3% at 90% turnout. Personal proxies
needed the fallback less often. Even at 10% turnout, only 3.6%
of votes handed to a proxy reached the end of the chain without
a ballot.

## What if we left those votes uncast?

I kept everyone's topic delegates the same and counted the votes
again, this time leaving a vote uncast if nobody in the chain voted.
At 10% turnout, stand-in fidelity fell by **2.9 percentage points**.
At 50% turnout it fell by 0.9 points and at 90% by 0.2.

But if I knew my vote might go uncast, I'd probably pay more
attention to how often my delegate voted.

So I let residents choose again. When a candidate had skipped a
past question, I counted it as a miss instead of giving them credit
for the representative's vote. Residents could still keep a topic
with their representative.

At 10% turnout, residents now delegated 21% of their topics, down
from 44%. Changing whom they chose recovered 1.7 of the 2.9 points
they'd lost. By 30% turnout, the two approaches were within a
fraction of a point of each other.

I kept the representative fallback for a simple reason. If nobody
in the chain votes, I'm in the same position I'd have been in if
I'd never delegated.

Now look at that chain from the other end. Suppose you chose me
as your delegate and ten people chose you. If all eleven of you
sit out, I can cast twelve votes, including my own. Only one
of you ever picked me.

<!--
NOTES FOR BEN

Revised example in Figure 12. In model-city.json, Question 11 (index
10), residents 204 and 395 have views "n". Their district representatives
209 and 310 cast "y" and "n" respectively (by_level["0.5"].representatives,
votes.casts, votes.decider and views). The 8 five-step votes and both counts of chain endings come
from essay-numbers.json, city.chains.

Things to decide:
1. The example-city shares in the Figure 12 paragraph (79% first step, 20%
   further, 1.5% fell back, up to five steps) are whole-city counts over
   all 160 scored questions, now in essay-numbers.json (city.chains, added
   2026-12-10; the figure's own table still counts only its eight featured
   questions). The 200-city failure share at the same level (1.7%) is in
   model.json and agrees.
2. "The one this essay uses" (Ben, 2026-12-10), replacing "the one I think
   liquid democracy should use".
3. Loops now use real residents (2026-12-11, open question 27): 204 and
   395 hand civil rights to each other (votes.delegate, topic 0), and on
   Figure 12's civil-rights question (scored question 11, the one with the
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
