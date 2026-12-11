<!--
Claude's draft, copied from drafts/08-costs-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# The costs: decisions that come to you, and votes that gather

So far I've measured what each arrangement does for the people it stands in
for. Two things also change for the city as a whole. When few people vote,
the ones who do can end up carrying a lot of ballots. And ordinary residents
now hold other people's votes. Neither is obviously a harm, so I'll describe
them for what they are: features of the system that grow and shrink as
turnout moves.

## Votes that gather

The measure is simple: on each question, the largest share of the votes
decided by any one person. In representative democracy, a district
representative decides for their whole district, 100 of the city's 500
votes: 20% of every question. With direct voting they decide only for the
residents who stay home, which at 50% turnout is 11.2% of the average
question and 12.8% of the city's worst.

Liquid democracy spreads those votes out. Choosing one stand-in per topic,
the largest single decider holds 3.2% of the average question at 50%
turnout, and 4.9% of the worst. A personal proxy is about the same: 4.7% of
the worst.

The votes gather most when turnout is lowest. When residents vote on one
question in ten, the largest decider holds 14.8% of the average question and
19.1% of the worst. That's just under a district representative's 20%, and
about what the representative holds with direct voting at the same turnout.

{{figure: concentration}}

Real delegation shows the same pattern. Andrew Hall and Sho Miyazaki
[studied delegation](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf)
in 18 crypto projects that govern themselves by token-holder vote, with over
250,000 voters and 1,700 proposals. The single largest delegate almost
always cast more than 10% of the votes, and in the most extreme cases 35% to
37%. Their explanation is the one the dial gives: so few other people vote.
It's low turnout, more than delegation itself, that hands a few people a lot
of votes.

Two things push it up in the model. One is a smaller city: with 200
residents, the worst question at 10% turnout averages 43.5%. That sounds
alarming until you notice that in a city of 200, with districts of 100, a
district representative holds half the votes. The other is fewer people
willing to serve. If only a fifth of residents publish their records and can
be chosen, the worst question at 10% turnout averages 26.4%, above a
district representative's share. At 50% turnout it's 8.2%.

## Better information gathers more

One result runs against what you might hope. With perfect information, votes
gather more, not less: the largest decider holds 37.8% of the worst question
at 10% turnout, against 19.1% choosing from records, and 10.2% against 4.9%
at 50%.

The example city shows why. Choosing from records at 50% turnout, the
residents who delegate a typical topic hand it to 208 different people; with
perfect information, to 70. And with perfect information, 95% of delegations go to
residents who vote on more than nine questions in ten, against 57% by
record. Knowing everyone's true views, residents converge on the few people
who both agree with them and almost never miss a vote. Records scatter the
choices across people who only look like a good match.

That matters for section 10. Anything that helps people find better
stand-ins will probably gather votes on fewer of them. At half turnout and
above it stays well under a district representative's share, but it's a
trade, and I'd rather name it than find it later.

## Decisions that come to you

The other change is that residents now hold other people's votes. On a
question where someone has handed you their vote, directly or along a chain,
your ballot counts for them too. Choosing one per topic, that's true of
29.4% of residents' questions at 50% turnout, 18.8% at 10% and 9.3% at 90%.
It peaks in the middle of the dial, where many people hand votes on and many
people are there to receive them. A personal proxy is much the same: 27.1%
at 50%. Loops, where a vote passes through people who didn't vote and comes
back to you, are rare: under 1% of questions.

In the model, holding a vote asks nothing of you, though. If you don't
vote, the votes you hold pass on along the chain or to the representative,
so the question still gets a ballot as long as the representative votes.
Nobody is forced to act. A real system would want to tell you, but probably
not every time someone hands you a vote: at any scale that's a flood of
notifications. It's enough to see, when you open a question, how many
votes you'd be casting.

What the model doesn't measure is the effort that comes first: choosing
stand-ins, watching what they do, and changing them when they stop matching
you. That's the real cost of liquid democracy for a voter, and no model of
mine can price it.

Both costs are worth watching where turnout is low, the city is small or few
people will serve. The next section changes those assumptions, and others,
one at a time.

<!--
NOTES FOR BEN

Things to decide:
1. Hall and Miyazaki is now checked against the paper (see Facts). Their
   measure is close to Figure 13's average question but not the same: the
   largest delegate's share of tokens voted, averaged over proposals, with
   one token one vote. The text says "the single largest delegate almost
   always cast more than 10% of the votes", which is their wording. The
   methods section now spells out the difference (open question 18).
2. "Better information gathers more" ties to section 10. It's the one place
   the essay says a fix for one problem may worsen another; check that
   section 10's draft carries it through when it's written.
3. "Holding a vote asks nothing of you" is now framed as the model's rule
   (2026-12-11, open question 41), followed by Ben's design point: no
   notification per delegation at scale, just a count of the votes you
   hold when you view the question.
4. Kahng, Mackenzie and Procaccia 2018 (concentration in liquid democracy)
   is left out: it's still to verify, and it's about delegates who know
   more, which this model doesn't have.
5. The even-turnout point (turnout spread 1.0) also concentrates more, 31.8%
   of the worst question at 10%; left for section 9, since the reason
   needs checking before the text gives one.
6. The model card says overhead "describes the system rather than harming
   anyone". The text keeps to that and doesn't mention v1's overhead limit;
   the outline mentions v1 once, at the end.

Where the numbers are bound (2026-12-10). model.json paths at the level
named (index 0 is 10%, 5 is 50%, 9 is 90%): main.arrangements.<key>.<measure>
for the 200-city run, sweeps[point].own.arrangements.<key>.<measure> for a
48-city sweep point. essay-numbers is public/data/liquid-story/
essay-numbers.json.
- 20%: representative.largest_share_worst (0.200 at every level).
- 11.2%, 12.8%: representative_with_direct.largest_share_mean and _worst
  at 50%.
- 3.2%, 4.9%: liquid_representative_fallback.largest_share_mean and _worst
  at 50%. 4.7%: proxy_representative_fallback.largest_share_worst at 50%.
- 14.8%, 19.1%: liquid_representative_fallback.largest_share_mean and
  _worst at 10%. "About what the representative holds": representative_
  with_direct.largest_share_worst at 10% (0.195).
- 43.5%: sweeps[city_size.200_residents] liquid_representative_fallback.
  largest_share_worst at 10%. "Half the votes": two districts of 100 (the
  model card, City size); that point's representative_with_direct worst
  at 10% is 48.2%.
- 26.4% and 8.2%: sweeps[willing.a_fifth_of_residents] liquid_
  representative_fallback.largest_share_worst at 10% and 50%.
- 37.8%, 10.2%: perfect_representative_fallback.largest_share_worst at 10%
  and 50%.
- 208 and 70 different people; 57% and 95%: essay-numbers city.
  who_is_chosen.record and .perfect: different_people_per_topic_median and
  frequent_voter_share (residents voting on more than 90% of questions,
  Figure 5's threshold), at 50%.
- 29.4%, 18.8%, 9.3%: liquid_representative_fallback.overhead at 50%, 10%,
  90% (the share of residents' questions where someone else's vote reaches
  them, or their own would loop back). 27.1%: proxy_representative_
  fallback.overhead at 50%.
- Under 1%: liquid_representative_fallback.overhead_looped (0.009 at 50%,
  0.007 to 0.009 across the dial).

Facts and where they come from:
- Hall and Miyazaki: Andrew B. Hall and Sho Miyazaki, "What Happens When
  Anyone Can Be Your Representative? Studying the Use of Liquid Democracy
  for High-Stakes Decisions in Online Platforms", working paper, October
  30, 2024. Abstract: over 250,000 voters, 1,700 proposals, 18 DAOs.
  Section 3.2 and Table 2 (printed pp. 13-15): the single largest delegate
  almost always casts more than 10% of the votes, 35% to 37% in the most
  extreme cases, because overall participation is low. Read 2026-12-10
  from the PDF on the author's site.
- What overhead counts, and that the fallback spares you acting but not
  the effort of choosing, watching and keeping delegates: model card,
  Measures, "Overhead, described".
- A district representative serves 100 of 500; in the 200-resident city,
  two districts of 100: model card, City size.
- Willing to serve: a fifth of residents chosen at random; model card,
  Sweeps.
-->
