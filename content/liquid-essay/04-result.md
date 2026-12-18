# Who ended up better represented?

Let's go back to resident 283.

In section 1, their personal proxy agreed with them on 72% of
questions and their topic delegates agreed on 69%. If I had to pick
which way they'd be better represented, I'd have picked the proxy.

Resident 283 voted on 105 of the 160 questions I scored. On the
**55 questions they skipped**, their district representative matched
them 30 times. A personal proxy got them 37 matches.

With topic delegates, they got **43**.

{{figure: city-live}}

Why the reversal? In Figure 2, I compared how often two people
would agree if both voted on 1,000 new questions per topic. Here
I'm counting the ballots that actually represented one resident on
55 particular questions. Some topics come up more often than others
among those 55. And if the person you chose didn't vote, someone
else may have decided for you.

In fact, you can account for the entire six-vote difference with
two topics. Resident 283 skipped nine questions on civil rights and
nine on immigration. The proxy matched them on five and four,
respectively. With topic delegates, they got eight and seven matches.
Across the other six topics, the gains and losses canceled out.

## Across 200 cities

At 50% turnout, choosing a personal proxy raised stand-in fidelity
from **60.2% to 73.1%**. I measured the gain separately in each city.
It averaged **12.9 percentage points**, with the middle 95% of cities
gaining between 9.4 and 16.9 points.

Try moving the turnout control in Figure 6. Even at 10% turnout,
the average gain was 6.0 points. At 90% turnout it was 16.2.

{{figure: across-cities}}

At low turnout, quite a few residents never got as far as choosing a
proxy. At 10% turnout, 30% kept their representative for everything.
They either had no votes to compare or couldn't find someone who
looked better. At 90% turnout, 99% chose a proxy.

There's a distinction worth making here. At 90% turnout, residents
only need someone to stand in for them on about one question in ten.
The gain on each of those questions is larger, but it applies to
a much smaller share of the ballot.

What happened when I let residents choose by topic? At 50% turnout,
stand-in fidelity reached **69.0%**. That's 8.8 points ahead of
keeping the district representative and 4.1 points behind choosing
a personal proxy. The order stayed the same at every turnout level
I tested where residents skipped votes.

{{figure: two-steps}}

## How many residents lost ground?

Suppose your representative voted the way you wanted on a question
and your proxy voted the other way. A gain of 12.9 points across
the city won't be much consolation if that keeps happening to you.

Of the questions residents skipped and handed to a personal proxy
at 50% turnout, **12.5%** went from a vote the resident agreed with
to one they disagreed with. On **23.1%**, the change went the other
way. On another 3.0%, the representative hadn't voted at all and
the resident got a vote that matched.

A switch from agreement to disagreement was most common on topics
where the resident had never voted. It happened on 16.4% of those
questions, compared with 14.1% for topics with one to four past
votes and 10.5% for topics with at least 25.

{{figure: gains-losses}}

Now count people. Among residents who skipped at least one question,
**78% gained and 11% lost** by choosing a personal proxy over their
representative. With topic delegates, **71% gained and 17% lost**.
The rest had the same number of matches either way.

So far I've given residents a fairly peculiar set of instructions.
When choosing one person for everything, use everything you know.
When choosing someone for housing, forget everything you know
about them outside of housing.

How much of the proxy's advantage did I put there myself?

<!--
NOTES FOR BEN

Figure 5 opens on resident 283. model-city.json by_level["0.5"].stand_in[283]
is 55, with 30, 37 and 43 matches in arrangements.{representative_with_direct,
proxy_representative_fallback,liquid_representative_fallback}.match[283].
Civil rights and immigration are question_topic 0 and 5. Restrict to
votes.casts[283] == "0". Proxy 288 voted on all 55, so compare views[283]
with views[288] and the views at votes.decider.liquid_representative_fallback[283]
on each skipped question. The three-match gains total the overall gain of six.
In model.json at 0.5, proxy_representative_fallback.versus_none_to_matching
is 0.029712. These transition rates are conditional on delegated skips.

Things to decide:
1. Figures 5 and 8 now show the personal proxy (2026-12-10). Figure 5's
   switch has it second, after representatives, and opens on it. Figure 8
   switches between the personal proxy (the default) and one per topic,
   with a new first row for topics the resident has never voted on (only
   the proxy stands in there; one per topic shows a dash). One wrinkle:
   Figure 5's switch labels one per topic "Liquid, representative
   fallback", the shared label every figure uses, while Figure 8 says
   "One per topic". Worth making the shared labels match the essay's
   words in one pass.
2. Liquid democracy now names both versions throughout (2026-12-11, open
   question 2): the personal proxy and one per topic.
3. The never-voted sentence is in (open question 31): 16.4% is
   proxy_representative_fallback.versus_matching_to_against_0 at 50% (20.4%
   go the other way), the highest loss rate of any record length; Figure
   8's first row shows it.
4. Miller now closes only in section 10 (open question 3); this section
   just names the proxy as his version.

Where the numbers are bound (2026-12-10). model.json paths are
main.arrangements.<key>.<measure> or main.contrasts.<name>.stand_in_fidelity
at the level named (index 5 for 50%, 0 for 10%, 9 for 90%); essay-numbers
paths are into public/data/liquid-story/essay-numbers.json.
- About half: the turnout dial's setting (each level is the mean voting
  rate over residents).
- 60% and 60.2%: representative_with_direct.stand_in_fidelity (0.602).
- 73.1%: proxy_representative_fallback.stand_in_fidelity.
- 12.9 points, 9.4 to 16.9: contrasts.proxy_minus_3 mean, low, high.
- 63% to 73% (example city): city.stand_in_fidelity.
  representative_with_direct (0.630) and .proxy (0.727) in essay-numbers;
  pooled over residents as Figure 5's running total is. Per topic would be
  .per_topic (0.691).
- 6.0, 12.9, 16.2: contrasts.proxy_minus_3 mean at 10%, 50%, 90%. 3.7
  to 9.3: its low and high at 10%.
- 30%: 1 minus proxy_representative_fallback.reach at 10% (0.697). The
  proxy is all or nothing, so the share of resident-topics delegated is
  the share of residents who choose. Nearly everyone: reach 0.990 at 90%;
  the 1% left is mostly the five representatives, who never delegate.
- 78.1%, 5 points: perfect_proxy_representative_fallback.
  stand_in_fidelity; contrasts.perfect_minus_record_proxy (5.0).
- 69.0%, 8.8 points: liquid_representative_fallback.stand_in_fidelity;
  contrasts.4_minus_3 (its low is above zero at every level, lowest 1.6 at
  10%). 4.1 points behind: contrasts.4_minus_proxy (-4.1).
- 23%, 12.5%: proxy_representative_fallback.versus_against_to_matching
  (0.231), .versus_matching_to_against (0.125). Shares of the questions a
  resident skips on a topic handed to a proxy.
- 78%, 11%: proxy_representative_fallback.versus_residents_rise (0.782),
  .versus_residents_fall (0.107); shares of residents with any question
  they skip.
- 14.1%, 10.5%: proxy_representative_fallback.
  versus_matching_to_against_1-4 (0.141) and _25+ (0.105).
- 71%, 17%: liquid_representative_fallback.versus_residents_rise (0.707),
  .versus_residents_fall (0.173).

Facts and where they come from:
- The comparison changes only who stands in on skipped questions: model
  card, Measures (stand-in fidelity) and "The city" (turnout the same
  under every arrangement).
- The proxy's rule: model card, "The personal proxy (Revision 11)".
- "Liquid democracy used with one delegate": the essay's wording rule
  (outline, "Wording rules").
- Perfect information "knowing everyone's true views": model card,
  Measures; a benchmark, not a ceiling.
- Every number is an average over the 200 cities unless it says the
  example city; "middle 95%" is the 2.5th to 97.5th percentile of
  per-city values (model card, Scenarios).
-->
