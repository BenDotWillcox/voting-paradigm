<!--
Claude's draft, copied from drafts/02-choosing-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# Choosing someone who votes like you

If you're going to choose your own stand-in, you need some way to tell who
votes like you. In my model city the only evidence is the kind real voters
could have: a voting record.

The city starts out as representative democracy where anyone can also vote
directly. On any past question, a resident can cast their own ballot, and it
replaces their representative's for them. Those direct votes are the record.
There are 50 past questions on each of the eight topics, and residents vote
on as many as they feel like: at the turnout level I quote most, the typical
resident has voted on about 24 questions per topic, some on none at all.
Resident 283, from the last section, has voted on 251 of the 400.

The rule for choosing is simple. For each candidate, count how often their
past ballots matched yours, on the questions you voted on. Count your
representative the same way, on the same questions. If the best candidate
beats your representative, hand them your vote. If nobody does, it stays
where it is. The same rule works whether you want one stand-in for
everything, counted over your whole record, or one per topic, counted over
that topic's questions alone. When you choose topic by topic, a topic you've
never voted on stays with your representative. A personal proxy covers all
eight topics, even those you haven't voted on.

Something close to this already exists. In Switzerland, a voting advice app
called smartvote compares your answers to at least 35 issue questions with
candidates' answers to the same questions, and lists the candidates closest
to you, whatever their party. When cantons introduced it, turnout didn't
rise, but voters split their ballots more often, picking individual
candidates over party lists ([Benesch, Heim, Schelker and Schmid
2023](https://doi.org/10.1086/723020)). The rule here does the same job with
a voting record in place of a questionnaire.

Two things follow from that rule. First, the bar is your own representative,
so it moves with how well they represent you: where they vote against you a
lot, a decent match clears it; where they represent you well, someone has to
do better still. Second, a candidate who rarely votes can't look much better
than your representative, because whenever they skip a question your
representative votes for you, and the count reflects that. So the people
chosen by record turn out to be people who vote a lot. In the example city
the median personal proxy votes on 97% of questions, against 49% for the
median resident.

## The winner's curse

There's a catch, and it's luck.

Suppose you've voted on 24 housing questions, and you look through the
records of 499 neighbors. Imagine every one of them, in truth, agrees with
you 65% of the time. By chance alone, the best-looking of them will have
matched you on about 22 of your 24 questions: 92%. Hand them your vote and
you'll be disappointed. It's called the winner's curse: the winner of any
contest judged on noisy evidence is, on average, worse than they looked.

Your representative doesn't suffer from it. They're one fixed person, not
the best of hundreds, so their record is as likely to flatter them as to
undersell them. Compare the two raw numbers and you'd hand votes to lucky
candidates over and over.

So before comparing, the model pulls each estimate toward what's typical: a
candidate's toward how often two residents usually agree on that topic,
your representative's toward how often residents usually agree with their
own representative. How hard to pull is learned from the city's own records,
a method called [empirical Bayes](https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md#arrangements). The more people's agreement
genuinely varies on a topic, the less it pulls. The fewer of your own votes
an estimate rests on, the more.

That last part matters more than it might seem. Run the same thought
experiment over a whole record of about 200 questions, the typical record
across all eight topics, and the best of 499 neighbors who agree with you
65% of the time looks like 75%, not 92%. Luck does far more damage to a
choice made on one topic's record than to one made on everything you've
voted on. That will come back in section 6.

## Does it work?

The test is to compare what the record promised with what the chosen
stand-in delivers on questions the choice never saw. In my model I can do
that for every resident.

At 50% turnout, the corrected records predicted that delegates chosen
topic by topic would match residents on 75.9% of questions. On the
scored questions, they delivered 72.0%. For the same
residents on the same topics, their representatives' records promised 60.1%
and delivered 60.0%.

{{figure: record-promise}}

So the correction doesn't take out all the luck. Chosen delegates still fall
about 4 points short of what their records promised. But they deliver about
12 points more than the representatives they replaced. For a personal proxy,
whose estimate rests on eight times the evidence, the shortfall is about 2
points: promised 76.8%, delivered 74.5%.

As turnout rises from 10% to 90%, agreement with delegates chosen topic
by topic rises from 65.7% to 75.7%. The estimates rise even faster, so
the shortfall grows from 2.8 to 5.7 points. The personal proxy's shortfall
stays between 2 and 2.4 points.

The example city suggests why. When few people vote,
most candidates' records are mostly their representative's ballots, so few
of them stand out: for the typical topic a resident hands on, 3 candidates
would truly deliver within three points of the best. When most people
vote, 16 would, and the more near-ties there are at the top, the more the
winner is simply the luckiest of them. Meanwhile the correction pulls less.
It's tuned to how much agreement varies across the whole city, and that
widens as more people cast their own ballots, so it counts what's typical
as worth about 22 past questions at 10% turnout but only 12 at 90%. The
proxy escapes this, because its record pools all eight topics: with that
much evidence on each person, near-ties are rarely settled by luck.

In these cities, choosing by the corrected records gave residents a closer
match on average than keeping their representatives. This comparison
doesn't tell us how much the correction itself helped. What makes the
choice possible is a record of your own and a way to compare it with
other people's. That's the first piece of machinery liquid
democracy needs. The second is what happens when the person you chose
doesn't vote.

<!--
NOTES FOR BEN

Things to decide:
1. Figure 3 compares each choice with its own matched representatives.
   The panels share a turnout control. The differences use unrounded means.
2. The "## The winner's curse" and "## Does it work?" sub-headings are
   optional. They break up a section that has two ideas; delete them if the
   section reads fine without.
3. The 24-question thought experiment is a back-of-envelope binomial
   (independent candidates, all truly at 65%), not a model result. The text
   says "imagine" and "by chance alone"; keep that framing.
4. Why the shortfall grows with turnout (2.8 points at 10%, 4.0 at 50%,
   5.7 at 90% for per-topic delegates; flat at about 2 for the proxy). Now
   in the text (item 7). The original diagnostic on the example city, kept
   for the reasoning (one city, so read it as a mechanism, not a
   measurement):
   - It isn't the resident's own record. Uncorrected, the winner's curse
     shrinks as records lengthen (raw estimate minus delivered: 26.6, 18.1,
     12.3 points at 10%, 50%, 90%). And holding the resident's record fixed
     at 15 to 30 questions, the corrected shortfall still grows (1.7, 3.9,
     6.2).
   - It's the candidates. At low turnout most candidates' records are mostly
     their representative's ballots (skips count as the representative's),
     so few stand out: a median of 3 candidates within 3 points of the best,
     growing to 8 at 50% and 16 at 90%. The more near-ties at the top, the
     more the winner is the luckiest of them.
   - And the correction pulls less as turnout rises. It's one pull per topic,
     sized to how much agreement varies across all pairs in the city. That
     spread widens as more people vote their own ballots, so the fitted pull
     weakens (median prior strength 23, 17, 12), while the crowd at the top,
     where the choice is made, keeps growing.
   So the correction is tuned to the whole city's spread, not to the crowded
   top. The proxy escapes it because its estimate pools eight topics: with
   that much evidence per pair, near-ties are rarely decided by luck.
   Judging per topic but borrowing from other topics (the judging sweep,
   section 6) is one way to sharpen it. If you want this in the essay, it
   needs to go into the generated data first.
5. smartvote: added as a paragraph after the rule. Source: Christine
   Benesch, Rino Heim, Mark Schelker and Lukas Schmid, "Do Voting Advice
   Applications Change Political Behavior?", The Journal of Politics 85(2),
   April 2023, 684-700, doi:10.1086/723020. Read in the published PDF
   (pp. 684-686): smartvote compares a voter's responses to issue questions
   with candidates' responses to the same questions and lists the closest
   candidates independent of party; the questionnaire has at least 35
   questions; introduced in different cantons 1995-2018; no effect on
   turnout, but more modified ballots, mostly panache votes (candidates from
   other parties). Wikipedia adds that up to 20% of eligible voters used it
   in 2023; not used, since only Wikipedia was seen for it.
6. "empirical Bayes" now links to the model card's Arrangements section,
   where the correction is described (2026-12-11, open question 26).
7. The paragraph on why the shortfall grows with turnout was added
   2026-12-11 (open question 23). Its example-city numbers are in
   public/data/liquid-story/shortfall.json (scripts/build_liquid_shortfall.py,
   pinned in the story manifest); one city, so it explains the mechanism
   rather than measuring it.

Where the numbers are bound (2026-12-10). Paths into
public/data/liquid-story/essay-numbers.json
(scripts/build_liquid_essay_numbers.py) unless a file is named:
- 50 past questions, eight topics, 400: city.records.past_per_topic,
  city.topics, city.records.past_total.
- About 24 per topic, some on none: city.records.median_per_topic,
  .empty_topic_share. Resident 283's 251: city.featured.record_total.
- 2.8 and 5.7, between 2 and 2.4: model.json, main.arrangements,
  chosen_estimate minus chosen_delivered (means over 200 cities), for
  liquid_representative_fallback at 0.1 and 0.9 and
  proxy_representative_fallback across the dial (2.0 to 2.4).
- 3 and 16 candidates within three points of the best, about 22 and 12
  past questions: shortfall.json, levels["0.1"] and ["0.9"],
  .contenders_median and .prior_strength_median (22.4 and 11.9). "Truly
  deliver" there is a simple expected agreement from the model's new
  questions (the candidate's own vote at their rate, the resident's
  representative's otherwise; chains ignored).
- 97% and 49%: city.rates.proxy_median, .resident_median.
- 24, 499, 65%, 22, 92%: winners_curse.one_topic.questions, .candidates,
  .imagined_agreement (a stated, imagined value), one_topic.expected_best,
  one_topic.expected_best_share. About 200, 75%:
  winners_curse.whole_record.questions (198), .expected_best_share.
- 35 questions: Benesch et al. 2023 (note 5).
- Figure 3's numbers: model.json. "About 4 points short", "about 12 more"
  and "about 2" are differences of those values.

Facts and where they come from:
- Start of the city, past questions, the rule (compare on the questions you
  voted on, beat your representative or keep them, no votes on a topic
  keeps it), skipped votes counting as the representative's ballot under
  the representative fallback, and the luck correction (beta-binomial
  empirical Bayes, candidates toward pairwise agreement on the topic, the
  representative toward resident-representative agreement):
  prompts/demo-5-model.md, "The start" and "Rules shared by 4 and 5".
- 50 past questions per topic: model-city.json past_per_topic.
- Record sizes at the quoted level (0.5), example city
  (by_level["0.5"].votes.record, 500 residents x 8 topics): median 24 per
  topic (mean 24.6, quartiles 6 and 44), 8.4% empty; whole record median
  198. Resident 283: 251 past votes (38, 33, 30, 30, 34, 29, 28, 29 by
  topic), voting rate 65.4%.
- Proxies vote a lot: example city at 0.5, voting rates (by_level rate):
  median personal proxy 96.5% (483 residents' proxies), median resident
  48.6% (the lower median; 49.0% averaging the middle two); 77% of proxies
  vote on 90% or more. Per-topic delegates' median
  92.7%.
- Winner's curse illustration: the expected maximum of 499 independent
  Binomial(24, 0.65) counts is 22.0 of 24 (91.7%, "about 22 ... 92%"); for
  Binomial(198, 0.65) it is 148.6 of 198 (75.0%). Computed with scipy.
- Figure 3 numbers: model.json main.arrangements.
  liquid_representative_fallback chosen_delivered at 0.1 and 0.9:
  65.7% and 75.7%.
  liquid_representative_fallback at 0.5: chosen_estimate 75.9%,
  chosen_delivered 72.0%, chosen_representative_estimate 60.1%,
  chosen_representative_delivered 60.0%. Personal proxy
  (proxy_representative_fallback): chosen_estimate 76.8%,
  chosen_delivered 74.5%. Delivered = on the scored questions, the chosen
  person's ballot, or the representative's when they skip
  (delegation/model/measures.py, delivered_agreement). These are averages
  over 200 cities and over the topics residents handed over.
- "Eight times the evidence": the proxy pools all eight topics' records.
- Bind every number to the data before publishing.
-->
