# Which delegate gets the tree frog vote?

Suppose I give you my vote on the environment and conservation.
I also happen to know someone who studies tree frogs in the Amazon,
so I give her my vote on anything having to do with their well-being.

The city zoo wants to set up a conservation fund for Amazon tree
frogs. Who gets my vote?

I'd be pretty surprised if it went to you. And yet that's exactly
where the first rule I tried would have sent it.

## Which category fits?

So far I've assumed someone can file each ballot question under
one of eight topics and be done with it. In the app, you can write
your own categories. You could separate guns from policing, put
them together, or give someone just the decisions about civilian
oversight of the police.

Now I have to figure out where each question belongs for each
voter. I call the part of the app that does this the **router**.
If you choose a single personal proxy, you can skip this step.

I used Jev, a decision model from TypeSafe. For each category I
asked a yes or no question. Is this ballot measure about the
category the voter wrote? Jev gives me a score between 0 and 1
for Yes.

For the zoo fund, it gave "the environment and conservation" a
**0.96** and "the well-being of tree frogs in the Amazon" a **0.83**.

I had asked which categories fit the question. Both did. I was
using the higher score to answer a different question. Given that
both fit, which delegate did I want?

{{figure: routing-one}}

I tried 28 examples where one category fit inside another and the
question was specifically about the narrower one. The narrower
category scored higher 17 times. The broader one scored higher
10 times. Once they tied.

So I added a rule. First, keep every category that scores at least
0.70. Then, **if a narrower category qualifies, set aside the broader
one it falls under**. The highest remaining score wins. Ties go to
the first category listed. If nothing qualifies and you skip the
question, your district representative gets the vote.

When I supplied the category relationships in Figure 10, the
narrower delegate got 26 of the 28 votes. The two exceptions
both scored below 0.70. For example, a proposal to make bus fares
free scored just 0.38 for "bus routes and transit service."

I'd prefer to spare voters the trouble of spelling out all those
relationships. So I asked Jev whether every decision about one
category would also be a decision about the other. It identified
11 of the 14 relationships I'd marked and added none. Using just
those relationships, the narrower delegate got **24 of 28** votes.

## How often would I send your vote to the wrong person?

There's a difference between sending the zoo question to your
environment delegate and sending it to your housing delegate.
In the first case, I picked a category that fit when you had a
more specific one. In the second, I picked a category that didn't
fit at all.

To count that second kind of mistake, I wrote 68 ballot questions
and 30 categories. I marked which categories fit each question,
then sampled eight lists of one to five categories for each
question. That gave me **544 cases** to test.

At 0.70, the router sent 292 votes to delegates. **Four** went to
categories I'd marked as a poor fit. All four went to either "the
city budget and spending" or "housing and land use."

How often did it miss a match? In 309 cases, the voter had at
least one category that fit. The router left **21** of those votes
with the representative.

Try raising the cutoff to 0.85 in Figure 11. All four wrong sends
disappear. The number of missed matches goes from 21 to **60**.

{{figure: threshold}}

I also tried giving Jev the whole list and asking it to pick one
category or "none of these." It never missed an opportunity to
delegate, but it sent 14 votes to categories that didn't fit.
Scoring each category separately lets me decide how cautious to be.

There's a judgment call in those counts. Would you consider a
property tax deferral for homeowners a housing and land use issue?
I said No. The router said Yes. If you wrote that category, I'd
want to ask you.

## What does a mistake cost?

I applied the error rates from this test to the simulated cities.
At 50% turnout, stand-in fidelity with topic delegates fell by
**0.6 percentage points**. When I tripled the error rates, it fell
by 1.8 points.

I'd like to compare that cost with what I gained by getting the
tree frog question to the right person. But in the simulation I
only know how the two delegates feel about the environment as a
whole. I have no way of knowing which of them would do a better
job of representing me on tree frogs.

<!--
NOTES FOR BEN

The 0.38 bus fare example and tax deferral error are in
eval/benchmarks/delegation_router_v1/README.md. Figure 10 uses labeled
relationships. Figure 11 uses the highest qualifying score without
nesting. Both have the same false-send and missed-match counts at 0.70.
Model version, cost and repeated judgments are covered in section 12.

Things to decide:
1. The model is named in the prose (2026-12-11, open question 36): Jev,
   TypeSafe's decision model (delegation/jev.py; Figure 10's method gives the
   pinned version, jev-1.14.0).
2. A vote the router keeps goes to your representative (open question 37:
   the essay describes the model; the app may change later). The opening's
   description of the router says the same.
3. "A cent and a half" is from the router test's README (690 requests,
   365,220 input tokens, about $0.015 at list price), not from summary.json.
   It's the published record of the collection but not a generated number;
   cut it if you'd rather keep every number generated.
4. "Take it back at any point before the vote" (open question 38, Ben).
5. The adversarial router test is posed as an extension (open questions 39
   and 52): it's planned in the model card (2026-12-08) but not built, so
   there was nothing ready to run.
6. The single-choice comparison is now one paragraph (open question 40):
   summary.json single_choice_arm (14 false delegations, 0 false keeps,
   309 of 309 fitting cases sent) against router_at_operating_threshold (4
   false delegations); README, "Single-choice comparison arm".
7. Only 3 of the 544 sampled voter cases change route under the
   narrower-category rule. Figure 10 distinguishes those cases from
   the 28 nested pairs that were built separately.

Where the numbers are bound (2026-12-10).
router.json is public/data/liquid-story/router.json (built by
scripts/build_liquid_router_story.py); summary.json is
eval/benchmarks/delegation_router_v1/summary.json.
- 0.7: router.json threshold.
- Tree frogs, 0.96 and 0.83: router.json questions[q11].scores for
  environment and tree_frogs (question "Zoo conservation fund for Amazon
  tree frogs").
- 28 cases, 17 scoring higher for the narrow category, 10 for the broad
  category, 26 going to the narrow category with the rule:
  summary.json nested_categories.pairs, .narrow_gets_the_vote,
  .parent_gets_the_vote (plus one
  exact tie, settled by list order); nested_categories_with_rule.
  labelled_nesting.narrow_gets_the_vote. With nesting as detected: 24.
- 14 pairs, 11 found, none invented: summary.json nesting_detection.
  labelled_pairs, .labelled_and_detected, .detected_but_not_labelled.
- 68 questions, 30 categories, 544 voters: router.json questions,
  categories, cases (lengths).
- 292 sent, 4 wrong, 309 fitting, 21 kept: router.json grid at 0.7
  (correct_delegations 288 + false_delegations 4; delegable; false_keeps).
- 0.90 and 0.04: summary.json score_separation.acceptable.mean_score and
  .not_acceptable.mean_score.
- Two broad categories: the router test's README, "Routing errors".
- 0.85, none and 60: router.json grid at 0.85.
- 360 judgments, four times, 0.06, once: summary.json repeat_spread.
- 0.6 and 1.8: model.json sweeps[router_error.measured_rates_related_topic]
  and [router_error.three_times_the_rates_related_topic].gap.arrangements.
  liquid_representative_fallback.stand_in_fidelity at 50% (-0.64, -1.80).
- The same for a random topic: sweeps[router_error.measured_rates_random_
  topic], -0.64 at 50%.

Facts and where they come from:
- The routing rule and the narrower-category rule: the router test's
  README, "Rule under test" and "The narrower-category rule"; delegation.route.
- A personal proxy needs no router: it hands every topic to one person
  (delegation/model/proxy.py). The router-error sweep has no proxy result
  for the same reason.
- A fixed list can be filed by hand: model card, dated decision "Router
  errors (2026-12-08)".
- How the model applies router errors (false keeps only on delegated
  topics, false delegations only on kept ones, a related or random topic):
  model card, "Router error".
- The defenses and the planned adversarial test: outline section 7; model
  card, "Adversarial router test (2026-12-08)".
-->
