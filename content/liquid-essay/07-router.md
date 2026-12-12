<!--
Claude's draft, copied from drafts/07-router-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# Questions in your own words: the decision router

The model's eight topics are a convenience, and a fixed list of topics is
itself a bundle. The person who best matches you on "the environment" may not
be the one you'd trust on tree frogs. If you're going to split your vote by
topic at all, you'd want to split it along the lines you care about, not
along a list someone else drew.

So in the app, you write your own categories, as broad or as narrow as you
like, and name a stand-in for each. A city could file every question under
a fixed list by hand, once. It can't do that for categories each voter
writes for themselves. Something has to decide, for each new question, which
of your categories it belongs to. That's the router.

Section 6 suggests that, in a public like the CES's, most people would do
best with one stand-in for everything, and a personal proxy needs no router
at all. The router is for people who split. I think of it as machinery
per-topic delegation will need once people know enough about their stand-ins
to split well, not as the source of the big win.

## How it decides

The router uses Jev, a decision model from TypeSafe: an AI model that reads
a question and answers a fixed question about it, here yes or no, with a
probability. It
doesn't write anything. For each of your categories it's asked whether the
ballot question is about that category, and the rule is simple:

1. Every category gets a score between 0 and 1.
2. Categories scoring under 0.7 drop out.
3. If a narrower category sits inside a broader one and both are still in,
   set the broader one aside.
4. Of what's left, the highest score wins.
5. If nothing clears the bar, the vote goes to your representative, unless
   you vote yourself.

Step 3 is there because the scores alone get nesting wrong. Take a zoo fund
for Amazon tree frogs. A voter with a category for "the environment and
conservation" and another for "the well-being of tree frogs in the Amazon"
obviously wants the tree-frog stand-in to have this one. But the decision
model scores the environment 0.96 and tree frogs 0.83, so highest-score-wins
sends it to the environment.

I tested 28 questions like this one, each with a broad category and a
narrower one that fit the question precisely. The narrower category scored
higher 17 times, the broader one 10 times, and once they tied. When I
supplied the category relationships, the rule sent 26 of the 28 votes to
the narrower delegate.

You don't have to say which of your categories sits inside which. The
decision model works that out too, asked of every pair whether every
decision about one is also a decision about the other. Of the 14 nested
pairs in the test it found 11, and it didn't invent any. Using just the
relationships the model found, the narrower delegate got 24 of the 28 votes.

{{figure: routing-one}}

## Does it work?

I tested the router on its own. The [router test](#methods)
has 68 ballot questions, 30 voter-style categories and 544 sampled voter
cases, each with one to five categories. I wrote and labeled all of
them, which is the test's biggest limit.

At the 0.7 threshold, the router sent 292 votes to a stand-in. Four of them
went to a category the question wasn't about. In the other direction, of
the 309 cases where one of the voter's categories fit, 21 went to the
voter's representative when they could have been sent. So its usual mistake
is the cautious one: leaving a vote with your representative rather than
sending it to the wrong person. The
scores separate cleanly: fitting pairs average 0.90, the rest 0.04, and all
four wrong sends went to one of two broadly worded categories, "the city
budget and spending" and "housing and land use".

Raising the threshold from 0.70 to 0.85 prevents all four wrong sends.
The cost is that 60 votes stay with a representative even though a
category fits, up from 21.

That trade is why the router asks yes or no for each category, rather than
asking the model to pick one. I tried that too, listing the voter's
categories plus "none of these". It never missed a category that fit, but
it sent 14 votes to the wrong stand-in, against 4 for yes or no at 0.7, and
a single pick has no threshold to turn down.

{{figure: threshold}}

Two practical details. The whole test cost about a cent and a half. And
asking the same question twice can give a slightly different score: over
360 judgments asked four times each, the largest spread was 0.06, but once
that was enough to cross the threshold. So each question is judged once and
the judgment recorded, and every voter's ballot is routed from the same
scores.

## What routing costs, and what the model can't show

Wrong routes cost something. In the model, routing errors at the rates the
test measured cost one per topic 0.6 points of stand-in fidelity at 50%
turnout, and three times those rates cost 1.8. (Section 9 has these with the
other assumptions.) It barely matters where a misdirected vote lands: sent to
a related topic's stand-in or a random one, the cost is the same, because in
the CES fit views on most topics move together.

What the model can't show is the gain. Its views come in eight topics, so it
has no tree-frog voters, and nothing for categories in your own words to
win. It shows what routing costs, not what it's for.

## The open risk

The risk I worry about most is a question worded on purpose to reach a
different set of stand-ins: a budget measure dressed up as an environmental
one, say, so that it lands with people's environment delegates. The test
doesn't cover that; its questions were written plainly. There are defenses.
The router can read a neutral summary rather than the campaign's own title.
Every voter can see why a question went where it did, and take it back at
any point before the vote. And the city can check that several neutral
rewordings route the same way before a vote opens. A small adversarial
router test, with questions written to mislead, would be a natural
extension of this work.

<!--
NOTES FOR BEN

Things to decide:
1. The model is named in the prose (2026-12-11, open question 36): Jev,
   TypeSafe's decision model (delegation/jev.py; Figure 11's method gives the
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
   narrower-category rule. Figure 11 distinguishes those cases from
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
