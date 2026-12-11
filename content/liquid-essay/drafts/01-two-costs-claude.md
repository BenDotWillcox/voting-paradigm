<!--
Claude's draft of section 1, written 2026-12-10 for the reframe. It replaces
drafts/01-package-claude.md (still in git history). The page doesn't load
it. Take, rewrite or throw away anything. Notes, and where every number
comes from, are at the bottom.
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

Meet resident 85, who lives in District 1. Their representative is
resident 3, who won the district's election. Across the eight topics,
resident 3 would vote the way resident 85 would about 73% of the time: 87%
of the time on reproductive rights, but only 66% on housing and on taxes.

Now let resident 85 choose. Asked for one person to vote for them on
everything, they'd pick resident 470, whose past votes match their own more
closely than anyone else's. Resident 470 would vote their way 80% of the
time, and more often than resident 3 on every one of the eight topics.
Asked to choose topic by topic instead, they'd hand their eight topics to
seven different people, who between them would vote their way 81% of the
time.

{{figure: one-resident}}

In the first respect resident 85 is typical. Of the city's 500 residents,
483 would choose someone over their representative. The other 17 are the
five representatives themselves and twelve people who'd keep theirs. On
average the person a resident chooses would vote their way 75% of the time,
against 64% for their representative, and for more than half of them that
person does better on every topic. Not every choice works out: for about
one in ten, the person who looked best on the record actually agrees with
them less than their representative does. That's bad luck in the record,
and the next section is about it.

In the second respect resident 85 is less typical. Their seven people edge
out their one. For about four residents in five it goes the other way: the
one person they'd choose for everything agrees with them at least as often
as the several they'd choose topic by topic. I'll come back to why.

So a representative costs you twice, and liquid democracy can remove each
cost separately. Choosing your own stand-in removes the first: they're
yours, not your district's. Choosing a different one for each topic removes
the second. Cross the two and you get four ways to be represented.
Representative democracy is the district choosing one person for you. A
personal proxy, one person you choose for everything, is Miller's version.
Liquid democracy as it's usually described is you choosing one per topic.
The fourth corner, where your district chooses several people for different
jobs, exists whenever voters elect a school board or a sheriff separately,
but I haven't modelled it. Direct democracy sits outside the grid: nobody
stands in for you.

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
Political scientists have known this for a long time. Philip Converse found
in 1964 that most voters' positions hang together far more loosely than a
left-right label suggests. Delia Baldassarri and Andrew Gelman [found in
2008](https://sites.stat.columbia.edu/gelman/surveys.course/BaldassarriGelman2008.pdf)
that Americans had sorted into parties more neatly over three decades
without their views on different issues becoming much more tied to each
other.

Put the two together. Even the person you'd choose yourself votes against
you on a scatter of questions, and the scatter is spread across every
topic. Resident 470 disagrees with resident 85 on about one question in
five: on 7% of reproductive-rights questions, and on as many as 26% of
housing questions, but on some of every topic. A different person for each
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
- Resident 85 replaces 436 (the figure's rule now picks 85).
- The "package" argument now explains why the second cost is smaller,
  rather than why a representative fits badly.

Things to decide:
1. Resident 85 is atypical in one way the draft says out loud: their seven
   per-topic people edge out their one proxy (81% against 80%), which is
   true for only about one resident in five. If you'd rather the featured
   resident show the typical case, the figure's rule could be changed to
   pick from residents whose proxy beats their per-topic choice. I'd keep
   the rule and say it, as the draft does, but it's your call.
2. Baldassarri and Gelman cut both ways. Their weakly aligned issues are why
   question-level views scatter (used here), and the model card also cites
   them for the two-blocks sweep point, a public where topics pull apart
   and splitting pays more. The last paragraph but one hints at that; keep
   it in mind for section 6.
3. "The fourth corner ... school board or a sheriff" is from the outline's
   description of Figure 2; check you're happy with it as a real-world
   example.
4. Measures: this section uses agreement (how often a person would vote the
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
- Resident 85, District 1, resident 3: city.featured.resident, .district,
  .representative. 73%, 87%, 66%, 66%: .representative_agreement_mean and
  .representative_agreement[6] (reproductive rights), [4] (housing), [7]
  (taxes).
- Resident 470, 80%, all eight topics: city.featured.proxy,
  .proxy_agreement_mean, .proxy_better_topics. Seven people, 81%:
  .different_delegates, .delegate_agreement_mean.
- 500, 483, 17, five, twelve: city.residents, city.proxy.residents,
  .without, .without_representatives, .without_kept. 75% against 64%:
  .agreement_mean, .representative_agreement_mean. More than half:
  .better_on_every_topic_share. One in ten: .worse_overall_share.
- Four in five: city.one_or_many.proxy_at_least_as_good_share.
- 82%: beliefs.topic_direction_first_axis_share. 0.38:
  beliefs.between_topic_item_correlation_median.
- One question in five, 7%, 26%: city.featured.proxy_disagreement_mean,
  .proxy_disagreement[6], [4] (0.255, so 26% only when rounding half up).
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
- Resident 85: District 1 (survey code 12-23), representative resident 3
  (candidates 62, 3, 52). Representative by topic: civil rights 71,
  environment 69, guns and policing 77, health care 74, housing 66,
  immigration 74, reproductive rights 87, taxes 66; mean 72.9%. Proxy
  resident 470: 81, 76, 81, 79, 74, 80, 93, 77; mean 80.2%; higher than the
  representative on all eight. Per topic: residents 399, 138, 239, 182,
  288, 13, 399, 154 (seven people; 399 takes civil rights and reproductive
  rights); 76, 76, 80, 82, 84, 77, 93, 81; mean 81.2%. Scored questions:
  representative 73% of 160, proxy 83%.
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
- Resident 470's disagreement: 100% minus their agreement, by topic: 19%
  civil rights, 24% environment, 19% guns, 21% health care, 26% housing,
  20% immigration, 7% reproductive rights, 23% taxes; 20% overall.
- Converse, "The Nature of Belief Systems in Mass Publics" (1964), in Apter
  (ed.), Ideology and Discontent. Not checked against the text; verify.
- Baldassarri and Gelman, "Partisans without Constraint", American Journal
  of Sociology 114(2) (2008), 408-446: issue partisanship rose in NES data
  1972-2004 while issue alignment (correlation between pairs of issues)
  barely changed. Checked against the abstract and secondary summaries, not
  the full text.
- Bind every number to the data before publishing.
-->
