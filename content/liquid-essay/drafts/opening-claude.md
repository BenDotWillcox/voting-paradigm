<!--
Claude's draft of the opening, written on request as a starting point.
It is not loaded by the page (the essay reads only the top-level NN-name.md
files). Take, rewrite or throw away anything. Sources and the numbers'
provenance are listed at the bottom.
-->

In 1969 an economist named James C. Miller III looked at the computers of
the day and passed on a prediction: within twenty or thirty years, some
said, "every home will have a console tied into a computer." Families would
do their homework and pay their bills on it. Miller saw something else it
could do. It could let people vote.

Miller's [proposal](https://doi.org/10.1007/BF01718736) went further than
voting from home. You could vote on any bill yourself. On the ones you
didn't want to follow, you could hand your vote to a proxy, anyone at all,
and change your proxy whenever you liked. The next year the economist Martin
Shubik replied that something like it should arrive within ten to twenty
years.

The console arrived. Most of us carry one in our pocket. Miller's way of
voting never did.

## (no heading: still the opening)

Think about how your vote gets cast today. You elect a representative, and
they vote for you on everything: taxes, housing, schools, policing, the
environment. Maybe you agree with them on taxes and disagree with them on
housing. Either way, one person casts your vote on both. Your views come
issue by issue. Your representative comes as a package.

There are two familiar alternatives, and each has a cost. In a direct
democracy you vote on everything yourself, which works if you have time to
read every question. Most people don't, and the questions they skip simply
go uncounted. In a representative democracy someone always votes for you,
but it's the same someone on every question.

The idea Miller described now usually goes by the name liquid democracy,
and its modern form adds one twist. Your own vote always comes first: vote
on anything you like. For the questions you skip, you choose a stand-in,
and you can choose a different one for each kind of question. Someone who
votes like you on housing can cast your housing votes; someone else can take
schools. You can change them whenever you want. I think of this as
unbundling the vote, and it's what this essay is about.

It isn't only a thought experiment any more. Germany's Pirate Party worked through
thousands of policy issues on a liquid democracy platform called LiquidFeedback
([Kling et al. 2015](https://arxiv.org/abs/1503.07723)). Crypto
organisations, some holding more than a billion dollars, govern themselves
with a version of it. When [Andrew Hall and Sho
Miyazaki](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf)
studied 18 of them, covering more than 250,000 voters and 1,700 proposals,
they found that people do delegate: about 17% of voting tokens had been
handed to someone else. Delegations piled up on a few popular delegates, and
many voters and delegates didn't take part at all. (In those systems you hand
your whole vote to one delegate, which is closer to choosing your own
representative than to unbundling.)

What data like theirs can't show is the thing I most wanted to know: whether
a delegate votes the way the people who chose them would have. A record
shows the delegate's vote, never the vote the delegator would have cast. Hall
and Miyazaki say as much: they have no way to judge whom a voter ought to
have chosen.

So I built a city where I can see both. It's a model: 500 residents in five
districts, with views on eight topics fitted to the 2024 [Cooperative
Election Study](https://cces.gov.harvard.edu/), and I ran 200 versions of
it. Because every resident has a view on every question, I can check each
ballot cast on their behalf against the one they'd have cast themselves. I
call that **stand-in fidelity**: on the questions you don't vote on, how
often the ballot counted for you is the one you'd have cast.

Here is the headline. Compare liquid democracy with representative democracy
where you can also vote yourself, so the only difference is who stands in
for you. When residents vote on about half the questions themselves, a
district representative's ballot matched them on about 60% of the questions
they skipped. In this model, a stand-in chosen for each topic from their
voting record matched them on about 69%. That lead of 8.8 points holds
across the middle 95% of the 200 cities. It's smaller when few people vote
and bigger when many do.

That result comes with two big ifs, and most of this essay is about them.
People have to find stand-ins who really do vote like them, using nothing
more than a public record. And each question has to reach the right
stand-in, which means something has to decide whether a measure about a new
bus lane is a housing question or a transport question. For that I tested a
decision router: an AI model that reads a ballot question and sends it to
one of the categories you've delegated, or leaves it alone when it isn't
sure.

It's also a model, not a city. It can't tell you whether real people would
bother to choose stand-ins, whom they would trust, or how campaigns would
adapt. I'll be specific about those limits as they come up, and near the end
you can change the model's assumptions one at a time and watch what moves.

Miller's console is here. This essay asks whether the rest of the idea holds
up.

*New to liquid democracy? [My five-minute explainer](#) covers the basics.*

<!--
NOTES FOR BEN

Other ways in, if the Miller opening isn't you:
- Start with "you": the taxes-and-housing package first, Miller second (or
  save Miller for the close).
- Start with the gap: people already delegate in real systems, and nobody can
  tell whether their delegates vote the way they would.
- Start with the question itself: if you hand your vote to someone, how often
  do they vote the way you would have?

A recurring anchor: Miller's console can come back at the router section (a
machine deciding where your vote goes) and at the end (what's still missing
is evidence from real people, not technology).

The heading line above, "(no heading: still the opening)", is only there to
show where the hook ends. Delete it.

Facts and where they come from:
- Miller, "A Program for Direct and Proxy Voting in the Legislative
  Process", Public Choice 7 (1969), 107-113, doi:10.1007/BF01718736. The
  console quote and the description of the proposal (vote on some issues,
  delegate on others, change proxies at will, compared with stockholder
  proxies) were read in Green-Armytage, "Direct voting and proxy voting",
  Constitutional Political Economy 26(2) (2015), 190-220, pp. 4-5, which
  quotes Miller at length. Check the quote against Miller's original before
  publishing.
- Shubik (1970) replying with "the next ten to twenty years": also via
  Green-Armytage, p. 5.
- "Some holding more than a billion dollars": Hall and Miyazaki, section
  2.1.1 (Aave, Arbitrum and Uniswap each hold more than $1 billion in their
  treasuries).
- 18 organisations, 250,000+ voters, 1,700 proposals, 17% delegated, low
  participation among voters and delegates, delegations clumping on popular
  delegates: Hall and Miyazaki, abstract and conclusion.
- One delegate for everything in those systems: they use the GovernorBravo
  contract, where a wallet delegates its whole voting power to one address.
- Pirate Party / LiquidFeedback, "thousands of policy issues": Kling et al. 2015 report 3,565 issues and 13,836 users (as cited in prompts/demo-5-liquid-democracy.md; already on the list of
  citations to verify).
- Model numbers, public/data/liquid-story/model.json, main run, 200 cities,
  turnout level 0.5: representative with direct voting, stand-in fidelity
  60.2%; liquid with representative fallback 69.0%; contrast 4_minus_3
  +8.8 points, middle 95% of cities +5.7 to +12.7; +3.0 at 10% turnout and
  +13.2 at 90%. At level 0.5 residents vote on 50.0% of questions themselves
  (the direct arrangement's fidelity), hence "about half".
- These numbers get bound to the data before publishing, like every other
  number on the page.
-->
