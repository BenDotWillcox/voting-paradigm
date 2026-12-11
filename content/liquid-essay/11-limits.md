<!--
Claude's draft, copied from drafts/11-limits-claude.md on 2026-12-11 so the
page shows it. Rewrite freely. Notes, and where every number comes from,
are in the comment at the bottom; the page hides both comments.
-->

# What a model can't tell us

Every result in this essay comes with "in this model" attached, and that
phrase carries a lot of weight. A model can tell you what follows from its
assumptions. It can't tell you whether people would behave the way it
assumes. Here are the assumptions I'm least sure of, and what it would take
to test them.

## Whether people would use it

In the model, each resident votes as often as they would anyway. Giving
people stand-ins might make them vote less, because someone else has it
covered, or more, because they've started paying attention to who stands
in for them. It might depend on how easy the system is to use. The one real-world hint I know
of is encouraging: when crypto projects built hubs to match voters with
delegates, Hall and Miyazaki
[found](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf)
that delegation rose, and so did overall voting. But those are token
holders, not citizens.

Nor does the model count the effort of choosing stand-ins, watching them and
changing them (section 8). And it doesn't let turnout depend on opinion: in
real elections, people who feel strongly about a question are more likely to
show up for it.

## Whom people would trust

The residents in this model choose stand-ins by one thing: how well their
voting records match. Real people choose by reputation, friendship, party,
and how someone talks about an issue. There's some evidence that records
matter: in the same study, more active voters received more delegations.
But I don't know of anyone who has measured how often people pick the
person who actually votes like them.

Nor does the model have strategy. Delegates might campaign for followers,
or vote to build a record that attracts them. Views change, and the model's
don't.

## What stand-ins bring besides a vote

In the model, nobody knows more than anyone else, so a good stand-in is just
someone who votes like you. In real life, expertise is the most common
reason to trust one person on housing and another on guns, and it's the
best argument for splitting by topic. The model can't give splitting credit
for it.

Representatives also do more than vote. They deliberate, negotiate, write
the questions and help constituents. Every question in the model arrives
already written. Whatever liquid democracy would do to that work, the model
can't see it.

## Questions in your own words

The router has two limits the model can't reach. Views in the model come in
eight topics, so a category you write yourself can't find a better-matched
stand-in than its topic does. The model shows what routing costs, not what
it gains. And its routing errors are accidental. Someone who wanted a
question to reach a friendlier set of delegates could word it to get there,
and would aim at the close questions where it matters most.

## What comes next

These need real people, so the next steps are two studies.

The first is an app study: a simple interface, real people writing their
own categories and choosing their own stand-ins, then telling me whether
each question routed to a category belonged there. That way voters, not I,
judge the router's mistakes. It can also ask whether the system's
complexity makes people vote less.

The second is an adversarial test of the router. I'll reword questions from
the router test to steer them into a chosen wrong category without changing
what they do, count how often the router follows, and then try defences:
routing on a neutral summary the city writes, showing every voter why a
question went where it did, and checking that several neutral rewordings
route the same way.

This essay started from an earlier study of liquid democracy, with its test
declared before it ran. Building it taught me most of what's here, and it's
published in full on [its own page](/liquid/study).

In the meantime, you can [try it](/liquid/votes). The app is an account in
a small simulated city: write your own categories, hand them to people you
trust, see whose votes reach you, and read anyone's record. The people and
votes are made up. The routing is real.

<!--
NOTES FOR BEN

Things to decide:
1. The v1 sentence ("This essay started from an earlier study ... Building
   it taught me most of what's here") follows your framing that building
   the demo is what taught you; it says nothing about v1's result. Rewrite
   in your own words; the outline asks for one sentence.
2. "Hand them to people you trust" and "the routing is real" follow the
   app's own header. The app's city has 240 residents, not the model's
   500; the text says "a small simulated city" to avoid comparing them.
   The app's screens need the Python service at request time, so the
   link only works where the service runs.
3. "In real elections, people who feel strongly about a question are more
   likely to show up for it" is stated as common knowledge, not cited. Cut
   it, soften it, or I can look for a source.
4. "Writing the questions" as part of a representative's work fits a
   legislature better than a city's ballot questions. Adjust to the
   setting you have in mind.
5. The two studies are described as plans ("I'll", "the first is"). The
   model card plans both; if either has a timeline or a home on the site,
   link it.
6. Expertise was already flagged in the opening and section 6. It appears
   here as the one paragraph the outline's list asks for; cut the earlier
   mentions or this one if it reads as repetition.
7. The outline lists nine limits; all nine are here, grouped under four
   headings.

Facts and where they come from:
- The nine limits and the two planned studies, including the defences:
  model card, "What the model cannot tell" and "Follow-up questions".
- Hall and Miyazaki (working paper, October 30, 2024): abstract, "More
  active voters receive more delegations" and online hubs to coordinate
  delegation "significantly increases delegation and overall voting
  rates" (difference-in-differences); conclusion (printed p. 25): delegate
  participation remains modest. Read 2026-12-10 from the PDF on the
  author's site. Section 8's draft cites the same paper.
- The app: app/liquid/(app)/layout.tsx (header and metadata: an account in
  a simulated city of 240 residents; people, delegations and votes made
  up; routing real); /liquid/votes is the app's first screen.
- v1: /liquid/study, "Who Votes for You? The full study", with its
  pre-registered verdict.
-->
