---
title: Liquid Democracy: Simulating a City and Analyzing Practical Design Decisions
subtitle: In this essay I compare versions of liquid democracy with representative democracy in a city modeled from survey data. I then explore what the model implies, and how design decisions may shape whether a liquid system succeeds.
byline: Ben Willcox
date: Draft
---

<!--
Claude's draft, copied from drafts/opening-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

In 1969 an economist named James C. Miller III looked at the computers of
the day and passed on a prediction: within twenty or thirty years, some
said, "every home will have a console tied into a computer." Families would
do their homework and pay their bills on it. Miller saw something else it
could do. It could let people vote.

His [proposal](https://doi.org/10.1007/BF01718736) was simple. You could
vote on any bill yourself. On the ones you didn't want to follow, you could
name a proxy, anyone you liked, to vote for you, and change your proxy
whenever you wanted.

The console arrived. Most of us carry one in our pocket. Miller's way of
voting never did.

<!-- The hook ends here. -->

Think about how your vote gets cast today. You elect a representative, and
they vote for you on everything: taxes, housing, schools, policing, the
environment. That vote comes bundled twice. It's bundled with your
neighbours' votes: your representative is whoever your district picked, and
they answer to all of you at once. And it's bundled across issues: one
person decides taxes and housing and schools for you, whether or not you
agree with them on all three.

The two familiar alternatives each solve one problem by creating another.
In a direct democracy you vote on everything yourself, which works if you
have time to read every question. Most people don't, and the questions they
skip go uncounted. In a representative democracy someone always votes for
you, but it's someone your district chose, deciding everything.

Miller's idea now usually goes by the name liquid democracy. Your own vote
always comes first: vote on anything you like. For the questions you skip,
you choose your own stand-in. You can choose one for everything, as Miller
proposed, or a different one for each kind of question: someone who votes
like you on housing casts your housing votes, someone else takes schools.
You can change them whenever you want. Choosing your own undoes the first
bundle. Choosing one per topic undoes the second. That's what I mean by
unbundling the vote.

People already do the first part. Members of Germany's Pirate Party voted
on more than 3,500 issues over three years on a liquid democracy platform
called LiquidFeedback ([Kling et al. 2015](https://arxiv.org/abs/1503.07723)).
Crypto organisations, some holding more than a billion dollars, govern
themselves with a version of it. When [Andrew Hall and Sho
Miyazaki](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf)
studied 18 of them, covering more than 250,000 voters and 1,700 proposals,
they found that people do delegate: about 17% of voting tokens had been
handed to someone else. Delegations piled up on a few popular delegates, and
many voters and delegates didn't take part at all. In those systems you hand
your whole vote to one delegate. That's Miller's version.

What data like theirs can't show is the thing I most wanted to know: whether
a delegate votes the way the people who chose them would have. A record
shows the delegate's vote, never the vote the delegator would have cast.
Hall and Miyazaki say as much: they have no way to judge whom a voter ought
to have chosen.

So I built a city where I can see both. It's a model: 500 residents in five
districts, with views on eight topics fitted to the 2024 [Cooperative
Election Study](https://cces.gov.harvard.edu/), and I ran 200 versions of
it. Because every resident has a view on every question, I can check each
ballot cast on their behalf against the one they'd have cast themselves. I
call that **stand-in fidelity**: on the questions you don't vote on, how
often the ballot counted for you is the one you'd have cast.

Residents choose stand-ins the only way real voters could: by comparing
candidates' past ballots with their own. If nobody has a better record with
them than their representative, their vote stays with their representative.
Then I took the two bundles apart one at a time.

The first bundle is where the gain is. When residents vote on about half the
questions themselves, their representative's ballot matched them on about
60% of the questions they skipped. One stand-in of their own, chosen from
the record, matched them on about 73%. That lead of 12.9 points holds across
the middle 95% of the 200 cities, and it grows the more residents vote: 6.0
points when they vote on one question in ten, 16.2 when they vote on nine in
ten. In this model, Miller's plain version does most of the work.

The second bundle is harder to undo. A different stand-in for each topic,
chosen from the same records, matched residents on about 69%. That's still
well ahead of the representative, but about 4 points behind one stand-in for
everything. Two things work against it. A topic's record is an eighth of the
whole, so judging someone on it alone is noisier. And in the survey the
model is fitted to, views mostly line up on one left-right axis, so the
person who votes like you on housing usually votes like you on schools too.
If residents knew exactly who agreed with them on each topic, splitting
would come out ahead, but by less than a point.

That doesn't make splitting by topic a mistake. One stand-in for everything
is liquid democracy with one delegate, and splitting gains more when views
cut across topics and when people know more about who agrees with them. It
also needs machinery: something has to decide whether a measure about a new
bus lane is a housing question or a transport question. For that I tested a
decision router, an AI model that reads a ballot question and sends it to
one of the categories you've delegated, or leaves it with your
representative when it isn't sure. How you'd learn enough about a potential delegate to make
splitting worth it is the open question this essay ends on.

It's also a model, not a city. It can't tell you whether real people would
bother to choose stand-ins, whom they would trust, or how campaigns would
adapt. And in it nobody knows more than anyone else: a good stand-in is
someone who votes like you, not an expert. Expertise is the most common real
reason to trust one person on housing and another on guns, and the model
can't give splitting credit for it. I'll be specific about limits like these
as they come up, and near the end you can change the model's assumptions one
at a time and watch what moves.

Miller's console is here. Would his way of voting work if we used it, and
what would the rest of his idea take?

<!--
NOTES FOR BEN

What changed from the previous draft:
- The headline credits choosing your own stand-in (the personal proxy), not
  the per-topic choice. The old headline (per topic, +8.8 points) is now the
  second step, framed as "harder to undo", never as liquid losing.
- "Unbundling" now names both bundles (your neighbours' votes and your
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
- 18 organisations, 250,000+ voters, 1,700 proposals, 17% delegated, low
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
