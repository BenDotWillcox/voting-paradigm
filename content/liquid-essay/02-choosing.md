# How much should you trust a voting record?

Suppose I told you that one of your neighbors voted the same way you
did on 22 of the last 24 housing questions. Would you give them your
next housing vote?

Would it make a difference if I told you I'd gone through 499 voting
records to find that neighbor?

Imagine each of those 499 people has a 65% chance of agreeing with
you on each question. Assume each match is independent. Pick a neighbor
at random and you'd expect to agree on about 16 of those 24 questions.
Look through all 499 records and the best one will average 22 out of
24, or **92%**.

What are the chances that person agrees with you on the next question?

Still **65%**.

I gave everyone the same odds in this example to isolate the effect of
luck. In the simulated city, some people really do agree with you more
often than others. But when you pick the best record out of hundreds,
you also tend to pick someone who had a particularly good run. This is
an example of the **winner's curse**.

I picked 24 for a reason. At 50% turnout in the example city, the
median voting record was 24 votes for a single topic and 198 votes
across all eight. Repeat the same thought experiment with 198 votes
and the best record averages **75%** agreement. That's still optimistic,
but considerably closer to 65%.

## How residents choose

In Switzerland, the voting advice tool [smartvote](https://doi.org/10.1086/723020)
asks voters and candidates the same policy questions and shows voters
which candidates come closest to their answers. I used a similar
approach with the answers residents had already given by voting.

Take resident 283 from the last section. They voted on 251 of the
city's 400 past questions, including 34 on housing. For each potential
housing delegate, I went back through those 34 votes. How often would
delegating to this person have given resident 283 the same vote they
cast themselves?

If the candidate skipped a question, I used the district
representative's vote. If neither voted, I counted it as a miss. A
candidate who rarely votes has very few opportunities to improve on
what the representative would have done anyway. In the example city,
the median personal proxy voted on 97% of questions, compared with 49%
for the median resident.

To account for luck, I adjusted each candidate's match rate toward the
average for pairs of residents on that topic. I did the same for the
representative using the average agreement between residents and their
own representatives. The shorter the record, the more weight the
average gets. The model estimates that weight from the city's voting
records using a method called [empirical Bayes](https://github.com/BenDotWillcox/voting-paradigm/blob/main/prompts/demo-5-model.md#arrangements).

Residents chose the top candidate on each topic only if the model
predicted a better match than their district representative. If nobody
cleared that bar, or if the resident had never voted on that topic,
the vote stayed with the representative. A personal proxy could cover
even those topics because residents chose one person using their
entire voting record.

For resident 283, the model estimated a **74.7%** match with the top
housing candidate and **67.2%** with the district representative.
That's why the housing delegate in Figure 2 looked like a good
choice at the time. Even the personal proxy had to compete for that
topic on the strength of those same 34 votes.

## How well did those estimates hold up?

I set aside 20 new questions per topic in each of the 200 cities.
For each topic a resident delegated, I checked the prediction against
all 20 questions, including those the resident answered. For this test,
if a delegate skipped a question, the district representative filled in.

At 50% turnout, the model predicted that topic delegates would match
residents on **75.9%** of questions. They matched on **72.0%**. For
the same residents on the same topics, the model predicted **60.1%**
for district representatives. They matched on **60.0%**.

{{figure: record-promise}}

The topic delegates fell about **four percentage points short** of
what their records suggested. They still beat the representatives they
replaced by **12 points**. The estimates for personal proxies were
closer, with 76.8% agreement predicted and 74.5% measured.

One reason to expect a more accurate estimate for the representative
is that the district had already elected that person. I didn't search
hundreds of records for the representative who agreed most often with
each resident.

How much did adjusting for luck help? To answer that, I'd need to
compare these choices with the ones residents would have made using
the raw records alone.

Try moving turnout from 10% to 90% in Figure 3. Agreement with topic
delegates rises from 65.7% to 75.7%. The estimates rise even faster.
By the time turnout reaches 90%, the model overestimates agreement by
5.7 points, up from 2.8.

One clue comes from the example city. For each topic someone delegated,
I counted how many candidates came within three percentage points of
the best match, using what I knew about their views and voting rates.
The median rose from 3 candidates at 10% turnout to 16 at 90%.
Higher turnout gives residents more votes to compare. It also puts
more candidates close enough to the top for a few lucky matches to
decide who gets picked.

For Figure 3, I used your district representative's vote whenever
your delegate skipped a question. When I count the city's votes,
there's one more thing to check. Did your delegate choose a
delegate of their own?

I follow that chain until I reach someone who votes. If nobody
does, your own district representative gets the vote. I'll come
back to why I chose that rule in section 7.

<!--
NOTES FOR BEN

Things to decide:
1. Figure 3 compares each choice with its own matched representatives.
   The panels share a turnout control. The differences use unrounded means.
2. Resident 283's housing choice uses public/data/liquid-story/model-city.json,
   by_level["0.5"].votes. Housing is topic index 4. record[283][4] is 34.
   Under estimate.liquid_representative_fallback, candidate[283][4] is
   747 and representative[283][4] is 672 (thousandths). These estimates
   include the fallback. Figure 2 compares direct agreement on new questions.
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
   section 5) is one way to sharpen it. If you want this in the essay, it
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
