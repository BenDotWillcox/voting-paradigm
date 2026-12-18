---
title: Liquid Democracy: Simulating a City and Analyzing Practical Design Decisions
subtitle: In this essay I compare versions of liquid democracy with representative democracy in a city modeled from survey data. I then explore what the model implies, and how design decisions may shape whether a liquid system succeeds.
byline: Ben Willcox
---

<!--
The earlier opening is in drafts/opening-claude.md. The original source
notes and model figures are preserved at the bottom of this file.
-->

Before we get to liquid democracy, I think it's worth going through the
thought process that might get us there.

So your nation has decided it would like to be a democracy. (Great choice.)

That means the people of your nation get to make the decisions. So how
do you actually go about making those decisions?

Well, you could start with an idea that goes back at least as far as
classical Athens. Take each decision you need to make and put it to
a vote. Everyone eligible to vote gets to weigh in on the decision
themselves. Tally up the votes and go with whatever wins. This is
**direct democracy**.

Say four of my friends and I are deciding where to go for dinner. Two
of us vote for pizza and three vote for Thai food. I voted for pizza.

How well was I represented in that vote?

Perfectly. I wanted to put in one vote for pizza and one of those two
votes for pizza was mine. I'm still going to be eating Thai food.

I'll call this **fidelity**. How often does the vote counted on my
behalf match the vote I wanted to cast? If we make a hundred decisions
and I vote my preference on every one, I have 100% fidelity. I could
lose every single one of those votes.

So what's the problem?

Well, how long did it take me to make those hundred decisions? What if
there were a thousand? Even if I could cast each vote in a couple of
seconds on my phone, how much of my day would I spend figuring out how
I wanted to vote?

I'll call that time and effort **overhead**. Of course I can always
skip a vote. But now, even if I have a preference, it doesn't show up
in the tally. Keeping up with every decision my government makes could
easily become a full-time job.

So what if we made it somebody's full-time job and voted on who gets it?

That gets us to **representative democracy**. Typically we'd group
people by where they live and have each group elect someone to make
those decisions on their behalf. Every so often we'd vote again in case
we changed our minds. For most of us, we've reduced the overhead
considerably.

How much fidelity did we give up in the process?

I see two ways we can lose fidelity. The first I'll call **dilution**.
I have to share my representative with everyone else in my district.

Imagine the five of us are meeting up with several other groups for
dinner. Each group sends one person to cast its votes. Our representative
polls us, finds out the majority wants Thai food and casts all five of
our votes for Thai food. They've done a perfect job of representing the
majority of our group. Where did my vote for pizza go?

The second I'll call **bundling**. Even if I get to pick my favorite
candidate, I have to pick one person to represent me on *every* issue.
How much disagreement on taxes am I willing to live with to get the
person I want on housing?

So let's try to solve the first problem. What if we each got to pick
our own representative?

You and I may very well pick the same person. That's fine. When they vote,
they'll carry their own vote, yours and mine. But if I find someone I'd
rather have represent me, I can take my vote elsewhere without having to
convince you to come with me.

That person is my **personal proxy**.

In 1969, James C. Miller III [proposed a system](https://doi.org/10.1007/BF01718736)
where you could name a proxy, change your proxy whenever you wanted and
still vote on any bill yourself. At the time he was passing along a
prediction that one day "every home will have a console tied into a
computer." Most of us now carry that console in our pockets.

We still have the problem of bundling.

Say I'm flying back to my hometown to visit those four friends. I know
exactly who I'd give my dinner vote to. He knows all the new restaurants,
we have pretty similar taste in food and I'm happy to spend my layover
doing something other than reading menus. Unfortunately, I also know
that if I give him my vote on what we're doing after dinner, I'm going
to end up singing karaoke.

Can I give that vote to somebody else and still let him pick dinner?

This is how you get to **liquid democracy**. I can choose one person to
vote for me on housing and another to vote for me on taxes. I can leave
everything else with my personal proxy. And on any question I want to
vote on myself, my own vote takes precedence.

What I like about the dinner example is that I can see myself making
each of these choices. If we're all standing outside two restaurants,
it would take us as long to vote on who gets to pick as it would to
vote on where to eat. Put me on a plane and I'm happy to delegate.
Tell me karaoke is on the table and suddenly it's worth my time to get
involved again.

There are really two decisions we're making here. Who gets to choose
your representative? And can different people represent you on
different topics?

{{figure: two-costs}}

Every time I go looking for a better delegate on a particular topic,
I'm adding back some of the overhead I was trying to get rid of.
Presumably I'm doing that because I think the additional fidelity will
be worth the effort.

So do I actually get the additional fidelity?

At first glance this seems like something we could look up. We have
voting records from groups that have used delegation, including
[Germany's Pirate Party](https://arxiv.org/abs/1503.07723) and a number
of [crypto organizations](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf).

Suppose I voted on five of the last ten questions and my proxy voted on
all ten. I can look up how often we agreed on the five I voted on.

I'm interested in the other five.

Would my proxy have done a better job of representing me than my district
representative? Would I have done better still by choosing someone for
each topic? The five votes I need to answer those questions are exactly
the ones I never cast.

So I built a simulated city where I could test both ideas.

I ran 200 versions of the city, each with 500 residents in five
districts. I modeled their views on eight topics using the 2024
[Cooperative Election Study](https://cces.gov.harvard.edu/). Each
resident has a preference on every question, including the ones they
skip. On those questions alone, I measure how often the ballot counted
for them matches their preference. I'll call that **stand-in fidelity**.

I compared three ways of representing people on the questions they
skipped. I also varied turnout from 10% to 90% to see how much of a
difference it made. At each turnout level, I kept the votes residents
cast themselves the same across all three systems.

I'll get into the methodology and results in more detail below, but
here's the short version. At 50% turnout, district representatives
matched their voters on **60%** of the questions those voters skipped.
Choosing a personal proxy based on past voting records raised that to
**73%**. Choosing a delegate for each topic using those same records
brought it back down to **69%**.

That last result struck me as odd. If you let me pick a delegate for
each of eight topics, I can always pick my personal proxy eight times.
How did I manage to lose four percentage points of fidelity by giving
myself more options?

My hypothesis was that the way I was picking a delegate for each
topic was costing me a lot of useful information.

Take resident 101 in the example city. They'd voted on 112 questions.
I used all 112 to pick their personal proxy. When I went to pick their
delegate for guns and policing, I threw out 97 of those votes.

Three people tied for first. Each had agreed with resident 101 on 14
of the 15 remaining votes. One of the three was their personal proxy.

So who do you pick? With only 15 votes to go on, how much of that
agreement came down to luck?

My model breaks the tie at random. To see how good a match each of
the three actually was, I compared their views with resident 101's
on a separate set of 1,000 new questions about guns and policing.
One agreed on 819, one on 826 and one on 857.

The tiebreaker picked the one who agreed on 819. Their personal proxy
was the one who agreed on 857.

That's one unlucky draw. But people's views on different topics are
correlated in this model. If you and I agree on a whole range of other
issues, that tells me something about how likely we are to agree on
guns and policing too. So what happens if I use those other 97 votes?

I reran 48 of the cities, this time letting agreement on the other
seven topics count for something when choosing a delegate for each
topic. For resident 101, that was enough to pick their personal proxy
for guns and policing.

Across those same 48 cities at 50% turnout, stand-in fidelity rose
from **69.1% to 72.5%**, just 0.6 percentage points behind the
personal proxy.

So why am I still behind?

Say I've voted on 100 questions, but none of them were about
housing. I can use all 100 votes to pick my personal proxy, and
that person gets my housing votes too. But when I pick delegates by
topic, my model leaves housing with my district representative
because I have no voting record on it.

In a follow-up check on those 48 cities, I changed just that one rule.
If I'd never voted on a topic and I had a personal proxy, my proxy
got that vote. At 50% turnout the two approaches were now virtually
tied at **73.1%**.

Well, I've gone to the trouble of picking several people to represent
me and so far I've managed to break even. What would it take to come
out ahead?

For a moment, suppose I knew how often I'd agree with each person on
each topic and how often they'd show up to vote. I can give everyone
in the simulation that information. And to be fair, I have to let them
use it to pick their personal proxy too.

I call this choosing with **perfect information**. Across all 200
cities at 50% turnout, stand-in fidelity reached **78.1%** with a
personal proxy and **78.9%** with topic delegates. Choosing by topic
finally came out ahead by **0.8 percentage points**.

How much of that information could we realistically give voters
without making the choice of delegates a full-time job? And could
we do better if we let voters define their own topics? After all,
who decided guns and policing need to belong together? You
might have two very different people in mind.

<!--
NOTES FOR BEN

The follow-up check at 50% turnout used the same 48 cities and the
choice rule that borrows across topics. Only for topics with zero prior
votes, use the resident's pooled proxy if available. Resolve chains again.
Mean fidelity was 73.0735% versus 73.0644% for the proxy alone. This
exploratory check is separate from the published sweeps. The perfect-
information comparison returns to the 200-city main run, cited below.

Three-way tie in the example city, 50% turnout (seed 1000000001).
- Run MAIN_POINT.run(EXAMPLE_POSITION, 0.5) as in scripts/build_liquid_model_city.py.
  Resident 101, topic 2 (guns_policing), 15 of 112 past votes. Candidates
  260, 267 and 412 each personally voted on all 15 and matched on 14.
  They tied at the highest corrected score. The seeded tiebreak picked 267.
- On the 1,000 separate questions, perfect_agreement.shares[2][101] gives
  826, 819 and 857 matches respectively. These compare preferences directly.
  Stand-in fidelity is measured separately on the scored questions residents skip.
  Candidate 412 is both the personal proxy and the choice under
  choose_by_record(city, FALLBACK_REPRESENTATIVE, JUDGED_BY_ALL_TOPICS).
- public/data/liquid-story/model.json, judging.also_by_other_topics, index 5.
  In the same 48 cities, topic fidelity was 0.724622, up 0.034010 from
  0.690612. The personal proxy scored 0.730644.

Notes on the earlier Miller-first draft:
- The headline credits choosing your own stand-in (the personal proxy), not
  the per-topic choice. The old headline (per topic, +8.8 points) is now the
  second step, framed as "harder to undo", never as liquid losing.
- "Unbundling" now names both bundles (your neighbors' votes and your
  issues), so the title still fits the finding.
- Miller is no longer just the hook: his one-proxy version is the result.
  The opening poses the question and section 10 answers it (2026-12-11, open
  question 3); section 5 only names the proxy as his version.
- The router moves from one of "two big ifs" to the machinery that splitting
  by topic needs (outline, section 7's reframe note).
- The limits paragraph adds expertise, the reason the model can't credit
  splitting by topic.

Two facts the new framing leans on harder, to check in Miller's original
before publishing (only Green-Armytage's summary has been read):
- that Miller's proxy was one person for everything, not one per issue;
- that your own vote on a bill overrides your proxy's.
If either is wrong, "as Miller proposed" and "Miller's version" need
softening.

Answered 2026-12-11 (open questions): the title and subtitle are Ben's
(question 1); Shubik's reply is dropped, since it only moves Miller's date
by a decade (9); the explainer link is out until the video exists (19).

Facts and where they come from:
- Miller, "A Program for Direct and Proxy Voting in the Legislative
  Process", Public Choice 7 (1969), 107-113, doi:10.1007/BF01718736. The
  console quote and the description of the proposal (vote on some issues,
  delegate on others, change proxies at will, compared with stockholder
  proxies) were read in Green-Armytage, "Direct voting and proxy voting",
  Constitutional Political Economy 26(2) (2015), 190-220, pp. 4-5, which
  quotes Miller at length.
- "Some holding more than a billion dollars": Hall and Miyazaki, section
  2.1.1 (Aave, Arbitrum and Uniswap each hold more than $1 billion in their
  treasuries).
- 18 organizations, 250,000+ voters, 1,700 proposals, 17% delegated, low
  participation among voters and delegates, delegations clumping on popular
  delegates: Hall and Miyazaki, abstract and conclusion.
- One delegate for everything in those systems: they use the GovernorBravo
  contract, where a wallet delegates its whole voting power to one address.
- Pirate Party / LiquidFeedback, "more than 3,500 issues over three years":
  Kling et al. 2015, Table 1 (read 2026-12-11 on arXiv): 3,565 issues, 6,517
  initiatives, 499,009 votes and 13,836 users, observed 2010-08-13 to
  2013-11-25. Delegation there could be global, by area or by issue.
- "Views mostly line up on one left-right axis": one axis carries 82% of
  how the fitted topic positions vary (essay-numbers.json,
  beliefs.topic_direction_first_axis_share, 0.820).
- Model numbers, public/data/liquid-story/model.json, 200 cities, turnout
  level 0.5 unless stated. At that level residents vote on 50.0% of
  questions themselves (the direct arrangement's fidelity), hence "about
  half"; at 0.1 and 0.9 they vote on 9.9% and 90.0%, hence "one in ten" and
  "nine in ten".
  - Representative with direct voting (main.arrangements.
    representative_with_direct): stand-in fidelity 60.2%.
  - Personal proxy by record (proxy_representative_fallback): 73.1%.
    Lead over the representative (contrasts.proxy_minus_3): +12.9, middle
    95% of cities +9.4 to +16.9; +6.0 at 0.1 and +16.2 at 0.9. Its lower
    bound stays above zero at every level (lowest +3.7, at 0.1).
  - Per topic by record (liquid_representative_fallback): 69.0%. Against
    the proxy (4_minus_proxy): -4.1, middle 95% -5.4 to -3.1. Against the
    representative (4_minus_3): +8.8, ahead at every level (middle 95% of
    cities above zero everywhere, lowest +1.6 at 0.1).
  - With perfect information: proxy 78.1%, per topic 78.9%; per topic
    minus proxy (perfect_4_minus_perfect_proxy) +0.8, middle 95% +0.3 to
    +1.4, hence "less than a point".
- "Splitting gains more when views cut across topics": the two-blocks sweep
  point (outline, "The reframe": -0.9 by record, +1.5 with perfect
  information).
- These numbers get bound to the data before publishing, like every other
  number on the page.
-->
