<!--
Claude's draft of section 1, written on request as a starting point. Not
loaded by the page. Read the notes at the bottom first: the model doesn't
support the outline's version of this section as written, and the draft
says so.
-->

# Your views don't come as a package

Meet resident 436. They live in District 5 of my model city, and like
everyone there, they're represented by one person: resident 418, who won
the district's election. On the 160 questions I score, 418 votes the way 436
would have on 64% of them.

Topic by topic the fit wanders, from 85% on reproductive rights down to 50%
on immigration. Don't read too much into any one bar, though. Twenty
questions per topic isn't many: a representative who truly agrees with you
65% of the time will show up at 55% or below, or 75% or above, about half the
time, just by luck. The number to hold on to is the overall one.

Then there are the people 436 would choose. They hand every topic to someone
whose past votes on it match their own, seven different people for eight
topics. Across all eight, those people vote the way 436 would on 79% of the
questions.

{{figure: one-resident}}

436 isn't unusual. Across the city, residents agree with their
representative on 65% of the scored questions. A quarter of them agree on
59% or fewer, and about one in twenty agree less than half the time: their
representative votes against them more often than for them.

Here's the puzzle. From a distance, people's politics really do come as a
package. In the 2024 [Cooperative Election
Study](https://cces.gov.harvard.edu/) data my city is fitted to, positions on
the eight topics mostly line up along one left-right axis, which carries 82%
of how they vary. If you know where someone stands on one topic, you have a
decent guess about most of the others.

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

That's the real package problem. A representative isn't a bad match on the
big picture. They're a bundle of hundreds of specific votes, and your own
bundle never lines up with anyone else's. So even someone broadly on your
side will vote against you on about a third of the actual questions. And you
didn't even pick the bundle. Your district did, for everyone in it at once.

Now let each resident choose. In this model, a resident hands a topic to
someone only when that person's record on the topic beats their
representative's. 483 of the 500 residents find someone who does on at least
one topic, and between them they hand over 90% of their topics. On those
topics, the person they chose votes their way on 73% of the questions,
against 65% for their representative. It isn't magic. In about 28% of those
topic-by-topic comparisons the representative actually does better. In 60%,
the stand-in does.

That gives three ways the ballot counted for you can get cast. Vote on
everything yourself, and the questions you skip go uncounted. Let one person
vote on everything for you. Or vote on what you want and let the rest go,
topic by topic, to people you chose.

{{figure: three-ways}}

One thing I didn't expect, and I'll come back to it. In this model, most of
the gain comes from choosing someone, not from splitting your vote by topic.
When residents judge candidates on their whole record instead of one topic at
a time, their stand-ins match them a little more often, and their topics go
to about four people instead of six or seven. Making views hang together more
tightly, or splitting them into two loosely related blocks, barely moves the
result at all. Unbundling is a choice with a trade-off, and section 6 lays it
out.

<!--
NOTES FOR BEN

1. THE OUTLINE'S CLAIM DOESN'T HOLD AS WRITTEN. The outline says: views are
   uneven across topics, so a representative fits some topics well and others
   badly, and a different person on each topic fixes that. In this model:
   - Most of the topic-to-topic spread in Figure 1 is sampling noise. Across
     all residents, the variance of a representative's fit across topics is
     0.0147; 20 questions per topic would produce 0.0109 by chance alone. So
     about three-quarters of the visible spread is luck, and the real spread
     is about 6 points (standard deviation). Resident 436's 85%-to-50% range
     is mostly that luck.
   - Belief structure barely matters. The lead over representative democracy
     with direct voting at 50% turnout is +6.4 points with one factor matched
     to the CES (0.87), +6.3 with one strong factor (0.95), and +6.4 with two
     blocks of four topics (sweeps, 48 cities).
   - Judging candidates on every topic's record, not just the topic's, raises
     stand-in fidelity from 69.1% to 72.5% and cuts the number of different
     people from 6.6 to 3.8 (lead +8.8 -> +12.2).
   So the gain comes mainly from choosing a stand-in by record rather than
   having your district's winner, and per-topic choice trades a little
   fidelity for spreading your vote across more people. The draft argues the
   version the data supports: questions don't follow the left-right package,
   your representative is a package someone else picked, and choosing fixes
   much of that. The heading still works if "package" means the bundle of
   specific votes.
   This also bears on the subtitle ("Liquid democracy lets each issue go to
   someone different... that makes the ballot counted for you match you more
   often"), which credits unbundling for the gain. That's your call; the
   section 6 outline already says per-topic judging is a choice.

2. Figure 1 shows topic bars that are mostly noise. Options: say so in the
   caption, or rebuild it on noise-free agreement from the model.

3. Other headings, if you want them: "Even people on your side vote against
   you a third of the time"; "Your representative is someone else's
   package."

Facts and where they come from (example city = model-city.json, city 1,
50% turnout, liquid with representative fallback; agreement counted on the
160 scored questions, which the choice of delegates never saw):
- Resident 436, District 5, representative = resident 418: agreement 64%
  overall (103 of 160); by topic 85% reproductive rights, 75% civil rights,
  70% guns and policing, 65% taxes, 60% health care, 55% environment, 55%
  housing, 50% immigration. Delegates: 7 different people for 8 topics
  (resident 2 takes health care and housing); 79% overall. Picked by
  Figure 1's stated rule.
- City: mean agreement with own representative 65.2% (495 residents who
  aren't representatives); quartiles 59.4%, 65.6%, 71.9%; 4.8% below 50%;
  range 20% to 89%.
- 483 of 500 residents delegate at least one topic; 90% of their topics are
  delegated (3,475 resident-topics). On delegated topics: representative
  65.0%, chosen delegate 73.1%. Delegate better 59.7%, tied 12.1%, worse
  28.2%. These are the first delegates' own views, not the ballots chains
  deliver.
- "One axis carries 82%" and "about 0.38": prompts/demo-5-liquid-democracy.md,
  belief-structure table (fitted topic directions correlate at a median of
  0.77 and one axis carries 82% of their variance; between-topic item
  correlation 0.379 in both the CES data and the fitted population).
- "55% or below, or 75% or above, about half the time": binomial, 20
  questions at a true 65%: P(<=11 of 20) = 0.24, P(>=15 of 20) = 0.25.
- Converse, "The Nature of Belief Systems in Mass Publics" (1964), in Apter
  (ed.), Ideology and Discontent. Not checked against the text; verify.
- Baldassarri and Gelman, "Partisans without Constraint", American Journal
  of Sociology 114(2) (2008), 408-446: issue partisanship (issue-party
  correlation) rose in NES data 1972-2004 while issue alignment (correlation
  between pairs of issues) barely changed. Checked against the abstract and
  secondary summaries, not the full text.
- Section 6 numbers: sweeps at 50%, 48 cities (see note 1).
- Bind every number to the data before publishing.
-->
