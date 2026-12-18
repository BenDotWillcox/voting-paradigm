# Where would a different delegate help?

Suppose you and your personal proxy agree on 75% of the questions put
to a vote. Which topics would you give to somebody else?

With eight topics and the same number of questions on each, you could
agree on every question in six of them and disagree on every question
in the other two. You could also agree on three out of four questions
on each of the eight.

In the first case, I know exactly which two topics I'd start with.

To see where disagreements fell, I looked at one simulated city at 50%
turnout. Residents chose personal proxies using their full voting
records. For each topic delegate, they used only the votes on that topic.

The **stand-in fidelity** figures in the opening tell us how often
the ballot counted on a resident's behalf matched their preference
when they skipped a vote. Here I want to answer a simpler question.
If the resident and their delegate both voted, how often would they
agree? I measured that **agreement** on 1,000 new questions per topic.

Consider resident 283 in District 3. Their district representative
agreed with them on **63%** of the questions. Their personal proxy
agreed with them on **72%** and was a closer match on seven of the
eight topics.

Given the option to choose by topic, resident 283 picked eight different
people. Overall agreement fell to **69%**.

{{figure: one-resident}}

The only topic where a delegate improved on the personal proxy was
reproductive rights. That was already the proxy's strongest topic.
Agreement rose from 83% to 85%. The largest change went the other way.
On housing, agreement fell from 72% to 59%.

Across the city, 483 of the 500 residents chose a personal proxy.
Among those 483, average agreement rose from 64% with their district
representative to 75% with their proxy. The proxy was a better match
on *every* topic for 280 residents. For 51 residents, the proxy was a
worse match overall than their district representative.

How often did choosing by topic help? In this city, 480 residents
chose both a personal proxy and at least one topic delegate. **About
one in five** of them (100 of 480) got a closer match overall by
choosing separately for each topic. The other 380 did at least as
well with one person.

Why did choosing a personal proxy help so much more than choosing a
delegate for each topic?

Part of the answer is in the way people's views line up across topics. In the
model I fitted to the 2024 [Cooperative Election Study](https://cces.gov.harvard.edu/),
a single left-right axis accounts for 82% of the variation in positions
across the eight topics. Someone who agrees with you on housing is
likely to agree with you on quite a few other topics too.

Individual votes are harder to predict. In 1964, [Philip Converse](https://doi.org/10.1080/08913810608443650)
compared the views of candidates for Congress in 1958 with those of a
national sample of voters. He found that the average association
between positions on pairs of domestic issues was more than twice as
strong among the candidates as among the voters.

Take another look at the 28% of questions where resident 283 and their
proxy disagreed. Those disagreements were spread across all eight
topics. The highest rate of disagreement was 38% on civil rights and
liberties.

That seems like a reasonable place to try a different delegate. But
when you hand over that topic, you also hand over the 62% of questions
where you and your proxy agreed. In this case, the new delegate agreed
with resident 283 on 61%.

If people's views on different topics were less closely related, there
might be more to gain from splitting them up. I'll test that in
section 5.

That still leaves the question resident 283 faced. How can you tell
from past votes alone whether someone else will do a better job?

<!--
NOTES FOR BEN

What changed from the old draft (01-package-claude.md):
- The opening's diagram shows the two costs. The resident chart in
  this section compares the representative, proxy and topic delegates.
- Every resident chart number is now agreement on the model's 1,000 new questions
  per topic, as the figure shows, not the 20 scored questions per topic.
- Resident 283 replaces 85 (2026-12-11, open question 20): the chart now
  opens on the city's median case. Of the 480 residents with both a
  personal proxy and a delegate, it picks the one nearest the middle rank
  on four measures: their representative's agreement, the proxy's gain
  over the representative, per topic minus the proxy, and how many past
  questions they voted on. Resident 283 is within 8.4 percentile points of
  the middle on all four. "Another resident" still steps through the rest.
- The "package" argument now explains why the second cost is smaller,
  rather than why a representative fits badly.

Answered 2026-12-11 (open questions 10, 11, 20-22): Converse is now
checked against the text and Baldassarri and Gelman are dropped. The resident
chart opens on the median case. The opening's quadrant chart keeps the
school board and sheriff. Still worth keeping in mind as you rewrite:
- Measures: this section uses agreement (how often a person would vote the
  way the resident would), not stand-in fidelity (whether the ballot that
  counted matched, after chains and fallbacks). The two give different
  numbers: per topic here is 72% city-wide at 50% turnout, against 69%
  stand-in fidelity across 200 cities in section 4. Keep the words apart
  ("would vote the way they would" here; "the ballot counted for them"
  for fidelity).

Where the numbers are bound (2026-12-10). Paths into
public/data/liquid-story/essay-numbers.json
(scripts/build_liquid_essay_numbers.py) unless a file is named:
- 64% city.representative.mean; 59% .lower_quartile; one in fifteen
  .below_half_share; about 20 points .topic_spread_median.
- District of 100 and three candidates: model-city.json (district,
  candidates).
- Resident 283, District 3, resident 209: city.featured.resident,
  .district, .representative. 63%, 74%, 55%: .representative_agreement_mean
  and .representative_agreement[6] (reproductive rights), [1]
  (environment).
- Resident 288, 72%, seven of eight topics: city.featured.proxy,
  .proxy_agreement_mean, .proxy_better_topics; immigration "about even" is
  .proxy_agreement[5] 0.664 against .representative_agreement[5] 0.667.
  Eight people, 69%: .different_delegates, .delegate_agreement_mean.
- 500, 483, 17, five, twelve: city.residents, city.proxy.residents,
  .without, .without_representatives, .without_kept. 75% against 64%:
  .agreement_mean, .representative_agreement_mean. More than half:
  .better_on_every_topic_share. One in ten: .worse_overall_share.
- Reproductive rights: city.featured.delegate_agreement[6] and .proxy_agreement[6].
- 480 and 380: city.one_or_many.residents and .residents minus .per_topic_better.
  Four in five: city.one_or_many.proxy_at_least_as_good_share.
- 82%: beliefs.topic_direction_first_axis_share. 0.38:
  beliefs.between_topic_item_correlation_median.
- A little over one question in four, 17%, 38%:
  city.featured.proxy_disagreement_mean (0.276), .proxy_disagreement[6],
  [0].
- 200 cities: model.json.

Facts and where they come from. Example city = public/data/liquid-story/
model-city.json, city 1, 50% turnout (the quoted level). Agreement =
votes.agreement, on 1,000 new questions per topic drawn from the model, in
thousandths; overall = mean of the eight topics. "Representative" =
by_level["0.5"].representatives[district]; "one person for everything" =
votes.proxy.proxy_representative_fallback; "topic by topic" =
votes.delegate.liquid_representative_fallback, with kept topics counting
the representative.
- Districts of 100, plurality from three candidates (candidates: three per
  district), representatives voting sincerely, "which favours
  representative democracy": prompts/demo-5-model.md, "Representatives".
- City, 495 residents who aren't representatives: agreement with their
  representative mean 64.2%; quartiles 58.8%, 65.4%, 70.4%; 32 below 50%
  (6.5%, "about one in fifteen"); range 22.3% to 84.2%. On the 160 scored
  questions instead: mean 65.2%, 4.8% below half.
- Topic spread: median across residents of (best topic minus worst topic)
  of their representative's agreement, 20.5 points (median best 76.6%,
  median worst 56.3%). On scored questions it would be 35 points, mostly
  noise.
- Resident 283: District 3, representative resident 209 (candidates 209,
  236, 258). Representative by topic: civil rights 60, environment 55, guns
  and policing 68, health care 63, housing 65, immigration 67, reproductive
  rights 74, taxes 57; mean 63.4%. Proxy resident 288: 62, 74, 74, 73, 72,
  66, 83, 74; mean 72.4%; higher than the representative on seven
  (immigration 66.4 against 66.7). Per topic: residents 220, 104, 98, 257,
  127, 188, 429, 408 (eight people); 61, 70, 73, 71, 59, 63, 85, 72; mean
  69.3%. Past votes 251 of 400. Scored questions: representative 57.5% of
  160, proxy 71.3%.
- 483 of 500 have a proxy (163 different people chosen); the 17 without
  are the 5 representatives and 12 who keep theirs. Their proxies' mean
  agreement 74.8% against 64.2% for their representatives. Proxy beats the
  representative on every topic for 58.0%, on at least six for 84.3%.
  Proxy agrees less than the representative overall for 51 of 483 (10.6%,
  "about one in ten").
- 480 residents have both a proxy and per-topic delegates: per-topic
  agreement exceeds the proxy's for 20.8% ("about one in five"; the proxy
  at least as good for about four in five). City-wide per topic mean
  71.7%. Typical number of different people: median 7, mean 6.55.
- 82%: the first eigenvalue's share of the correlation matrix of the eight
  fitted topic directions (each topic's mean loading, on the fit's scale):
  0.820.
- 0.38: the median absolute correlation between two CES questions on
  different topics, as the fit reproduces them (the 36 fitted items' implied
  correlations, which match the survey's within an RMSR of 0.028), each pair
  of topics counted equally, as scripts/validate_holdout.py counts them:
  0.377. Counting every pair of questions equally instead gives 0.42, since
  topics with many questions dominate. These are correlations of the
  underlying leanings, so the answers themselves correlate less. (An earlier
  note here gave 0.379 for both the CES data and the fitted population; that
  0.379 was a simulated-city summary, not the survey.)
- Resident 288's disagreement: 100% minus their agreement, by topic: 38%
  civil rights, 26% environment, 26% guns, 27% health care, 28% housing,
  34% immigration, 17% reproductive rights, 26% taxes; 28% overall.
- Converse, "The Nature of Belief Systems in Mass Publics" (1964), in
  Apter (ed.), Ideology and Discontent; reprinted in Critical Review
  18(1-3) (2006), 1-74, doi:10.1080/08913810608443650. Read 2026-12-11 in
  the reprint Ben supplied, Tables 7 and 8 (reprint pp. 31-32): average
  tau-gamma between pairs of domestic issues .53 for 1958 congressional
  candidates and .23 for the 1958 national cross-section, hence "more than
  twice as high". A different measure from the CES correlation above, so
  the text doesn't set the numbers side by side.
- Bind every number to the data before publishing.
-->
