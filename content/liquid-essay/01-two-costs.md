<!--
Claude's draft, copied from drafts/01-two-costs-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# A representative costs you twice

A representative is a compromise, and it's a compromise twice over.

The first is that you share them. In my model city, each district of 100
residents elects one representative by plurality from three candidates, and
that person votes for all 100 of them, including the people who voted for
someone else.

How well does that work? In a model I can check. On a new question, a
resident's representative would vote the way the resident would about 64%
of the time, on average. A quarter of residents get 59% or less. For about
one in fifteen, their representative would vote against them more often
than with them. And the model's representatives vote their own honest views
on every question, which if anything flatters them.

The second compromise is that one person decides everything. The same
representative casts your vote on taxes, housing, immigration and the other
five topics in the model, and they won't fit you equally well on all of
them. For a typical resident, their representative's best topic and worst
topic are about 20 points apart.

Meet resident 283, who lives in District 3. Their representative is
resident 209, who won the district's election. Across the eight topics,
resident 209 would vote the way resident 283 would about 63% of the time:
74% of the time on reproductive rights, but only 55% on the environment.

Now let resident 283 choose. Asked for one person to vote for them on
everything, they'd pick resident 288, whose past votes match their own more
closely than anyone else's. Resident 288 would vote their way 72% of the
time, and more often than resident 209 on seven of the eight topics; on
immigration the two are about even. Asked to choose topic by topic instead,
they'd hand their eight topics to eight different people, who between them
would vote their way 69% of the time.

{{figure: one-resident}}

Look at reproductive rights. There, the person resident 283 chose for that
topic agrees with them more often than their personal proxy does. Across
all eight topics, the proxy comes out ahead.

Across the city, 483 of the 500 residents would choose a personal proxy
over their representative. The other 17 are the five representatives
themselves and twelve people who'd keep theirs. On
average the person a resident chooses would vote their way 75% of the time,
against 64% for their representative, and for more than half of them that
person does better on every topic. Not every choice works out: for about
one in ten, the person who looked best on the record actually agrees with
them less than their representative does. That's bad luck in the record,
and the next section is about it.

Of the 480 residents who chose both a personal proxy and at least one
topic delegate, 380 did at least as well overall with one person for
everything. That's about four in five, resident 283 among them. I'll
come back to why.

So a representative costs you twice, and liquid democracy can remove each
cost separately. Choosing your own stand-in removes the first: they're
yours, not your district's. Choosing a different one for each topic removes
the second. Cross the two and you get four ways to be represented.
Representative democracy is the district choosing one person for you.
Liquid democracy is the two ways of choosing for yourself: a personal
proxy, one person for everything, which is Miller's version, or one person
per topic. The fourth quadrant, where your district chooses several people
for different jobs, exists whenever voters elect a school board or a
sheriff separately, but I haven't modeled it. Direct democracy sits off the
chart: nobody stands in for you.

{{figure: two-costs}}

Why might the second cost be smaller than the first? Because politics comes
as a package from a distance, but not up close.

From a distance, the package holds. In the 2024 [Cooperative Election
Study](https://cces.gov.harvard.edu/) data my city is fitted to, positions
on the eight topics mostly line up along one left-right axis, which carries
82% of how they vary. So the person closest to you overall is usually close
to you on each topic too, which leaves a second person little room to beat
them on any one topic.

Up close, the package falls apart. Take two specific yes-or-no questions on
different topics, and how someone answers one tells you only a little about
how they'll answer the other: in the CES the correlation is about 0.38.
Political scientists have known this for a long time. In 1964 [Philip
Converse](https://doi.org/10.1080/08913810608443650) showed that ordinary
voters' positions on specific issues hang together far more loosely than
politicians' do: his measure of how closely positions on two domestic
issues went together was more than twice as high among the 1958 candidates
for Congress as among a national sample of voters.

Put the two together. Even the person you'd choose yourself votes against
you on a scatter of questions, and the scatter is spread across every
topic. Resident 288 disagrees with resident 283 on a little over one
question in four: on 17% of reproductive-rights questions, and on as many
as 38% of civil-rights questions, but on some of every topic. A different person for each
topic helps where your disagreement with someone piles up in one place. It
can't do much about a scatter. If topics themselves pulled apart, as they
might in a public less sorted than the one the survey shows, splitting
would have more to work with; section 6 tests that.

That's the intuition. Sections 5 and 6 measure both costs across 200
cities. First, though: how would a resident actually find someone who votes
like them?

<!--
NOTES FOR BEN

What changed from the old draft (01-package-claude.md):
- It's built on the reframe: two costs (sharing, and one person for
  everything), with the personal proxy in Figure 1 and the two-by-two in
  Figure 2.
- Every Figure 1 number is now agreement on the model's 1,000 new questions
  per topic, as the figure shows, not the 20 scored questions per topic.
- Resident 283 replaces 85 (2026-12-11, open question 20): Figure 1 now
  opens on the city's median case. Of the 480 residents with both a
  personal proxy and a delegate, it picks the one nearest the middle rank
  on four measures: their representative's agreement, the proxy's gain
  over the representative, per topic minus the proxy, and how many past
  questions they voted on. Resident 283 is within 8.4 percentile points of
  the middle on all four. "Another resident" still steps through the rest.
- The "package" argument now explains why the second cost is smaller,
  rather than why a representative fits badly.

Answered 2026-12-11 (open questions 10, 11, 20-22): Converse is now
checked against the text and Baldassarri and Gelman are dropped; Figure 1
opens on the median case; the school board and sheriff stay; Figure 2 is
a quadrant chart. Still worth keeping in mind as you rewrite:
- Measures: this section uses agreement (how often a person would vote the
  way the resident would), not stand-in fidelity (whether the ballot that
  counted matched, after chains and fallbacks). The two give different
  numbers: per topic here is 72% city-wide at 50% turnout, against 69%
  stand-in fidelity across 200 cities in section 5. Keep the words apart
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
