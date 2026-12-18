# How many votes can one person decide?

Even if I limited everyone to a single step, there's another way
a lot of votes could end up with the same person.

Suppose I build a tool that does a great job of finding you a
delegate. You look through the voting record of the first person
it recommends and hand them your vote.

How many of your neighbors did I just recommend that same person to?

If 99 residents pick that delegate and all 99 skip a question,
the delegate can cast 100 votes, including their own. That's as
much say as a representative voting for an entire district.

## How often does anyone get close?

On each question I found the person who decided the most votes.
That could be a delegate or a district representative. I divided
their total by 500 to get their share of the city's votes.

At 50% turnout, if residents could vote directly and left everything
else to their representatives, the largest share averaged **11.2%**.
I also looked at the single question in each city where one person
decided the most votes. That peak share averaged **12.8%**.

With topic delegates, the largest share fell to **3.2%** on the
average question. The average peak share fell to **4.9%**. With
personal proxies the peak was about the same, 4.7%.

{{figure: concentration}}

Try lowering turnout to 10% in Figure 13. With topic delegates, the
largest share now averages 14.8% and reaches 19.1% on the most
concentrated question. That's almost a full district. At the same
turnout, leaving skipped votes with representatives gives 19.5%
on that measure.

There's a useful comparison in [Andrew Hall and Sho Miyazaki's
study](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf)
of 18 crypto projects. The largest delegate almost always cast more
than 10% of the votes, reaching 35% to 37% in the most extreme
cases. The authors point to low participation as an important reason.

Their voters could hold different numbers of tokens, and the
denominator was the number of tokens voted. In my cities, every
resident starts with one vote and I count all 500 residents in
the denominator, even if some votes go uncast.

## What if everyone finds the same people?

So far I've assumed everyone is willing to publish their voting
record and serve as a delegate. I tried limiting that to a random
fifth of residents. With topic delegates at 10% turnout, the
average peak share rose to **26.4%**. At 50% turnout it was 8.2%.

What if I leave all 499 names on the list and tell voters exactly
how often they'd agree with each person and how often they'd vote?

Take the example city at 50% turnout. On a typical topic, residents
who chose by record divided their votes among 208 different people.
With perfect information, that fell to **70**. The share of
delegations going to people who voted on more than nine questions
in ten rose from 57% to 95%.

Across the 200 cities, perfect information raised the average peak
share from 4.9% to **10.2%** at 50% turnout. At 10% turnout it went
from 19.1% to **37.8%**.

Does that mean any improvement in the way we recommend delegates
will concentrate votes? We already have one example where it
didn't. In the 48 cities in Figure 9, using votes on other topics
helped residents find better matches. At 50% turnout, the average
peak share fell slightly, from 4.9% to 4.4%.

An individual voter can give more of their topics to the same
person without the rest of the city picking that person too.

## What if somebody chooses you?

Say you open your ballot and find that six people are counting on
you to vote on a school bond. Would you read the proposal a little
more carefully now?

For each resident, I counted the questions where at least one other
person's vote reached them or their own vote came back in a loop.
I counted each question once, whether one vote reached them or a
hundred, and whether or not they voted.

With topic delegates at 50% turnout, that happened on **29.4%** of
questions on average. With personal proxies it was 27.1%. For topic
delegates the share was lower at both ends of the turnout range,
18.8% at 10% turnout and 9.3% at 90%. On average, a resident's own vote
came back in a loop on fewer than 1% of questions.

You can still skip the school bond. The votes keep moving under
the same rules we used in section 7. I'd want to see how many
votes I'd be casting when I opened the question. I doubt I'd want
six separate notifications.

Whether I'd spend an extra hour reading about the bond is a
different question. The simulation doesn't measure that part
of the overhead.

<!--
NOTES FOR BEN

Paired comparison for borrowing across topics at 50% turnout in model.json,
sweeps[judging.also_by_other_topics].own.arrangements.liquid_representative_fallback
.largest_share_worst.mean[5] is 0.04425, gap -0.005042 vs the same 48 cities.
The denominator for largest_share_worst is the population (delegation/model/measures.py).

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
  Figure 4's threshold), at 50%.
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
