# What would change with real voters?

There were two reasons I wanted my friend to pick the restaurant.
We have similar taste in food, and he knows all the places that
have opened since I was last in town.

I've spent most of this essay figuring out how to measure the
first one. What about the second?

What if he picks a place I'd never have voted for and it turns
out to be my favorite meal of the trip?

By the measure I've used throughout this essay, he got my vote
wrong.

## What do you want from a delegate?

Say I read a proposal to change the city's building code and
decide to vote Yes. A friend who works on affordable housing
points out a provision I missed. I read it again and change
my mind.

Which of my two votes should I have used to judge how well my
friend represented me?

I gave every simulated resident a fixed preference on every
question. Their own vote always matches it. That lets me ask
how well a delegate could reproduce the choice I'd have made
on my own. It leaves out one of the reasons I'd be interested
in choosing different people for different topics. I might
trust them to catch different things I'd miss.

I've also handed the representatives a finished ballot. Someone
still has to write that building code, hear objections, negotiate
changes and decide what comes up for a vote. This comparison says
very little about who should do that work.

## Would people change how they vote?

If I find a proxy I trust, I might take a little less time to
follow city politics. If I find out six of my neighbors are
counting on me to vote, I might take a little more.

[Hall and Miyazaki](https://www.andrewbenjaminhall.com/pdfs/Hall_Miyazaki_Delegation.pdf)
found that when crypto projects introduced online tools to help
voters find delegates, both delegation and overall voting rates
rose. More active voters also attracted more delegations. I'd be
interested to see whether either pattern carries over to residents
voting on city business.

The incentives change for delegates too. In the simulation, nobody
has a reason to cast a vote today to attract more votes tomorrow.
In a real city, a public voting record could become part of a
campaign. Some people might prefer to keep their votes private,
even if they'd be happy to represent a few friends.

## Two tests I'd like to run

In the first, I'd ask people to use the app. I'd let them write
their own categories, pick their own delegates and decide which
questions to vote on themselves. Then I'd ask them to look at
where their votes went. Did the right person get each one? Were
there questions they expected to go to a delegate that never did?

I'd also time how long it took to choose a proxy, add a topic
delegate and check a vote. I'd want to come back a few weeks
later and see who was still checking, who had changed delegates
and how often people were voting for themselves.

For the second test, I'd give someone a ballot measure and ask
them to get it in front of a different set of delegates without
changing what it does. Could they get a grant for a park to go
to the city's budget delegates by emphasizing the cost? Could
they get it to go to the environment delegates by emphasizing
the trees?

I'd try several descriptions of the same proposal, including a
neutral summary, and count how often the delegate changed. Then
I'd want to see whether showing voters why the router picked a
category helped them catch a mistake in time to vote themselves.

## Where would I start?

If all I had to go on were past votes, I'd start with one person
I trusted to cover my ballot. That's where most of the improvement
came from in the cities I tested.

Then I'd look through the questions we disagreed on. If I kept
finding the same issue, I'd have a pretty good idea what to write
in that first category. And if I knew someone who understood the
issue better than I did, I might start there even if we'd never
voted on it together.

{{app: invitation}}

<!--
NOTES FOR BEN

Things to decide:
1. The v1 sentence is gone from here (2026-12-11, open question 5): the
   methods section's "first study" line is now the essay's only mention.
2. "Hand them to people you trust" and "the routing is real" follow the
   app's own header. The app's city has 240 residents, not the model's
   500; the text says "a small simulated city" to avoid comparing them.
   The app's screens need the Python service at request time, so the
   link only works where the service runs.
3. Turnout depending on opinion is softened to an expectation ("you would
   expect ...", open question 13), so it needs no source.
4. "Writing the questions" as part of a representative's work fits a
   legislature better than a city's ballot questions. Adjust to the
   setting you have in mind.
5. The two studies are posed as potential extensions of the work (open
   question 52); the model card plans both, and neither is built. The app
   link stays and will be live (open question 50).
6. Expertise was already flagged in the opening and section 5. It appears
   here as the one paragraph the outline's list asks for; cut the earlier
   mentions or this one if it reads as repetition.
7. The outline lists nine limits; all nine are here, grouped under four
   headings.

Facts and where they come from:
- The nine limits and the two planned studies, including the defenses:
  model card, "What the model cannot tell" and "Follow-up questions".
- Hall and Miyazaki (working paper, October 30, 2024): abstract, "More
  active voters receive more delegations" and online hubs to coordinate
  delegation "significantly increases delegation and overall voting
  rates" (difference-in-differences); conclusion (printed p. 25): delegate
  participation remains modest. Read 2026-12-10 from the PDF on the
  author's site. Section 8's draft cites the same paper.
- The app: app/liquid/(app)/layout.tsx (header and metadata: an account in
  a simulated city of 240 residents; people, delegations and votes made
  up; routing real); /liquid/votes opens Training on a first visit.
- v1: /liquid/study, "Who Votes for You? The full study", with its
  pre-registered verdict.
-->
