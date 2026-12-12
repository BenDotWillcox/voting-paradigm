# Demo 5: the liquid democracy essay (outline)

**Status:** outline, reframed 2026-12-09. The page frame and the first 13
figures are built (uncommitted, branch `claude/liquid-essay`). Ben writes
every section's prose himself. This file gives the order of ideas, the claim
each section makes, and the figure that supports each claim.

The essay replaces `/liquid`. None of the earlier essay's outline, figures or
design carries over. What it rests on is the model card
(`prompts/demo-5-model.md`), its published runs
(`eval/benchmarks/delegation_model_v1/`), the personal-proxy ladder
(`eval/benchmarks/delegation_model_proxy_v1/`, branch
`claude/liquid-model-proxy`, see "The reframe"), the router test
(`eval/benchmarks/delegation_router_v1/`) and the example city
(`public/data/liquid-story/model-city.json`).

## The reframe (2026-12-09)

The first outline credited *unbundling* (a different stand-in for each
topic) with liquid democracy's lead over representative democracy. The model
doesn't support that. A representative costs you fidelity in two separate
ways, and the model can now measure each:

1. **Dilution.** Your representative is shared with your whole district and
   chosen by it. Choosing your own stand-in removes this.
2. **Bundling.** One person decides every issue for you. Choosing a different
   stand-in for each topic removes this.

The personal-proxy ladder separates them, comparing representative democracy
with direct voting (3), a personal proxy (one stand-in you choose for every
topic) and per-topic choice (4). The ladder was rerun from commit `f528422`,
matched the development run byte for byte, and is published as a normal run
(200 cities). The record-length and judging points are a separate run
(`eval/benchmarks/delegation_model_proxy_record_v1/`), published as a
development run until it is rerun from a commit. Nothing on the proxy branch
is committed or merged yet.

| Step, stand-in fidelity at 50% turnout | By record | With perfect information |
|---|---|---|
| Dilution: 3 → personal proxy | **+12.9** points | +17.9 |
| Bundling: personal proxy → one per topic | **−4.1** points | +0.8 |

- Removing dilution is the big win at every turnout level (+6.0 at 10% to
  +16.2 at 90%, by record), and in nearly every city.
- Removing bundling, choosing from records, costs 3 to 4 points. Each topic's
  record is an eighth of the whole, so per-topic choices are noisier and pick
  lucky candidates more often. With perfect information it adds about a
  point.
- Bundling costs more when views cut across topics. With two loosely related
  blocks of four topics, splitting by record costs only 0.9 points and
  perfect information would add 1.5.
- In the CES-fitted population, positions on the eight topics mostly line up
  on one left-right axis (82% of their variance), so your best match on one
  topic is usually close to your best match overall.
- A longer record doesn't rescue splitting within the range run. From 10 to
  100 past questions per topic, per-topic choice by record falls short of the
  personal proxy at every turnout level (at 50%: −4.9 with 10, −3.6 with
  100). Longer records narrow the gap at 50% turnout and above but widen it
  at 10% (−2.0 to −3.1). Since perfect information puts per-topic choice
  ahead, a long enough record would cross over somewhere beyond 100; the run
  doesn't find where.
- Judging candidates by their other topics too closes most of the gap
  without overtaking the proxy: −0.6 at 50% (72.5% against 69.1% judged per
  topic alone), −1.3 at 10%, −0.3 at 90%, where the middle 95% of cities
  spans zero. It is still far from perfect information (72.5% against 79.0%
  at 50%).

So the essay's argument becomes:

- **First big win: choose your own stand-in.** This is the simplest use of
  liquid democracy (one stand-in for everything, your own vote first), and it
  is almost exactly James C. Miller III's 1969 proposal.
- **Splitting by topic pays only with enough information.** Its value is
  measured and small for views like the CES's when people choose from
  records. It grows when views cut across topics and when people know more
  about who agrees with them. How to know enough about a potential delegate
  is the essay's open question.
- **What the model can't credit.** Expertise (left out by design) is the most
  common real reason to trust someone on housing and not on guns. It argues
  for splitting by topic, but the model can't measure it.

Liquid democracy still leads representative democracy everywhere. The
finding is about where its gain comes from, not about it falling short: a
personal proxy is liquid democracy used with one delegate.

## What we take from the lab essays

Models: the DeepMind Institute's essays (for example "The Economics of
Intelligence") and the Anthropic Economic Index.

- **The writing.** Plain and confident. A short subtitle under the title
  states the thesis. Section headings are claims, not topics. *Loosened
  2026-12-09:* the register can sit closer to a well-written, well-researched
  blog post than to a lab report, so the author's voice comes through. The
  flow from idea to evidence and the wording rules below still hold; they are
  about accuracy, not tone.

  *Voice reference:* Andy Hall, "Building political superintelligence"
  (Free Systems, 2026-03-26,
  https://freesystems.substack.com/p/building-political-superintelligence).
  What carries over:
  - First person, as the researcher who built the thing ("I built a model
    city", "the router test I ran"), with "we" for the reader and author
    together.
  - Short paragraphs. Claim, then the study or your own experiment behind
    it, then what follows from it.
  - Sources named inline by author, with links rather than footnotes.
  - Limits stated plainly in the text, not saved for a closing caveats
    section.
  - A historical anchor that comes back in later sections.
  - A short, forward-looking ending.

  What doesn't carry over: its images are decorative chapter openers, while
  this essay's figures carry the evidence, so the numbered, captioned figures
  stay. Its headings are mostly topic labels; claim headings remain the
  default here, but looser ones are fine where they read better.
- **The flow.** Each section sets up an idea in words, then shows the evidence
  for it. A figure never arrives before the idea it supports.
- **The figures.** Each figure is numbered, captioned, and makes one point.
  Most are static. A few are interactive where moving something teaches more
  than looking at it: DeepMind's regime stepper and the Economic Index's
  explorer.
- **The method behind links.** The essay is for a general educated reader.
  The model card, the runs and the router test sit one click away, like
  DeepMind's link to its full paper.

**Length:** no word limit yet. Every section below is there because it carries
something worth showing; trimming comes after the draft.

## The page frame

- Title, subtitle (the thesis), byline, date.
- A contents list in a sticky side column, as on the DeepMind pages.
- Numbered figures in light panels, each with a caption and a data table one
  click away.
- Links: the explainer video near the top for readers new to liquid
  democracy; the method behind "how this was built" links throughout; the
  account app at the end; v1's declared test mentioned once, briefly.
- **Numbers.** Write them in your text as you like. When it is wired up, each
  number is bound to the generated data, so the page never carries a
  hand-typed figure. Most are read from `model.json` and `model-city.json`;
  the rest (summaries of the example city, the winner's curse
  illustration, the fitted belief model's structure) are computed by
  `scripts/build_liquid_essay_numbers.py` into `essay-numbers.json`, and
  each draft's notes say where each of its numbers is bound.

## Wording rules carried from the card

- Model results are "in this model", never claims about real cities.
- Liquid democracy is never framed as having lost to anything. v1 is
  mentioned once and lightly. A personal proxy is liquid democracy with one
  delegate, so "one stand-in beats one per topic" is a finding about how to
  use liquid democracy, not a loss for it.
- Your own vote always comes first.
- Delegates in the model agree with you; they do not know more than you (the
  model doesn't include expertise). Prefer "someone who votes like you on
  housing" to "a housing expert."
- Overhead and concentration describe how the system works. Don't call them
  harms without evidence.
- *Added 2026-12-09:* credit the gain to choosing your own stand-in, not to
  splitting by topic. Say plainly that splitting by topic, choosing from
  records, costs fidelity in this model, and that its value depends on
  information and on how much views cut across topics.

## The working thesis

Working title: **Unbundling the vote.** It still works if "unbundling" means
both bundles: your vote is bundled with your neighbours' (one representative
per district) and across your issues (one person for everything). Liquid
democracy undoes both; in this model the first is worth far more. Other
options: *Choose your own stand-in*; *Who votes for you?*

Working subtitle: *A representative is shared with your whole district and
decides every issue for you. Liquid democracy lets you choose your own
stand-in, for everything or issue by issue. In a model city built from survey
data, choosing your own is the big win; choosing a different one for each
issue pays only when you know who agrees with you on each.*

Both are placeholders for your own words.

## Sections

Figures marked ★ carry a section's main claim. The others are candidates to
cut if a section runs long. Figure numbers follow page order.

### Opening (before the first heading)

- **Hook (the historical anchor):** in 1969 James C. Miller III proposed that
  people vote on any bill they like from a home computer console and hand the
  rest to a proxy they choose and can change at will. The console arrived;
  the voting didn't. Miller's plain version (one proxy, your own vote first)
  turns out to be where most of the gain is, so the anchor comes back in
  section 5 and at the end.
- **Set up:** a concrete person. You agree with your representative on some
  things and not others, and you still get one vote cast for you on all of
  them, by a person your district chose. Name the familiar corners: direct
  democracy (you vote on everything yourself) and representative democracy
  (one person votes on everything for you).
- **It's real but unmeasured:** people already delegate in real systems
  (Germany's Pirate Party on LiquidFeedback; crypto organisations, studied by
  Hall and Miyazaki 2024: about 17% of voting tokens delegated, clumping on a
  few delegates, low participation). Field data can't show whether delegates
  vote the way the people who chose them would. A model city can.
- **Claim:** liquid democracy lets you choose your own stand-in, for
  everything or topic by topic. In this model, choosing your own is the big
  win; splitting by topic needs more information than a voting record gives.
- **Link:** "New to liquid democracy? A five-minute explainer" (your video).
- **Draft:** `content/liquid-essay/drafts/opening-claude.md`, redone
  2026-12-10 for the reframe: the headline is the personal proxy's lead, the
  per-topic choice is the second step, and the close returns to Miller.

### 1. A representative costs you twice

- **Set up:** the two costs. Dilution: your representative is shared with,
  and elected by, everyone in your district. Bundling: one person decides
  every issue. In the example city residents agree with their representative
  on 65% of the scored questions; a quarter on 59% or fewer, and about one in
  twenty on less than half.
- **Why bundling bites less than it seems:** from a distance politics come as
  a package (one axis carries 82% of how topic positions vary in the CES fit),
  but question by question they don't (two questions from different topics
  correlate at about 0.38; Converse 1964; Baldassarri and Gelman 2008). So
  even someone broadly on your side votes against you on a third of
  questions. That disagreement is spread across topics rather than
  concentrated in one, which is why a different person per topic helps less
  than you'd expect.
- **Claim:** a representative is a compromise twice over: shared with your
  neighbours, and one person for everything. Liquid democracy can undo both,
  and the essay measures each.
- **★ Figure 1. One resident and their stand-ins.** *Built (2026-12-09).*
  One resident of the example city, picked by a stated rule: how often their
  representative, their own personal proxy, and their per-topic delegates
  would vote the way they would. Agreement is the model's own on 1,000 new
  questions per topic (what the perfect-information choice uses), not the
  20 scored questions per topic, on which much of the difference between
  topics is chance. A top row averages the eight topics, with the three
  numbers written out (resident 85: representative 73%, personal proxy 80%,
  per topic 81%); the topic rows follow; the data table adds the scored
  questions. The rule now ranks residents by the noise-free spread, so it
  picks resident 85 rather than 436. "Another resident" steps through the
  other 482 who delegate; for some the proxy matches far better than the
  per-topic choices. 17 of the 500 have no proxy: the 5 representatives, and
  12 who would keep their representative over any one person. The example
  city carries the proxy and the agreement since city version 2, the proxy
  checked against the ladder's recorded city. Without the noise, one
  resident's topics sit closer together than the old per-topic bars
  suggested; the prose should not lean on a big topic-to-topic swing.
- **Figure 2. Two costs, four arrangements.** *Built.* A two-by-two
  diagram: who chooses your stand-in (your district, or you) against how many
  you have (one for everything, or one per topic). Representative democracy
  is district-and-one; the personal proxy is you-and-one; liquid democracy
  per topic is you-and-many. The fourth cell, district-and-many, exists in
  real life as separately elected officials (school boards, sheriffs) but is
  not modelled. Direct democracy sits outside: you, or no one.
- **Draft:** `content/liquid-essay/drafts/01-two-costs-claude.md` (2026-12-10,
  replacing the pre-reframe `01-package-claude.md`): the two costs with
  resident 85, the two-by-two, and why the second cost is smaller.

### 2. Choosing someone who votes like you

- **Set up:** how a resident picks a stand-in. Compare candidates' past
  ballots with your own on the questions you voted on. Hand over only if
  someone beats your representative on the same questions; otherwise your
  vote stays with your representative. This works the same for one stand-in
  for everything (judged on your whole record) and for one per topic (judged
  on that topic's record).
- **Second idea, luck:** the best-looking of hundreds of candidates looks
  better than they are, partly by chance (the "winner's curse"). So each
  estimate is pulled towards what's typical before comparing. Luck matters
  more the shorter the record, which is why it comes back in section 6.
- **Claim:** choosing by record finds people who vote like you, as long as the
  choice corrects for luck.
- **Figure 3. What a record promises and what it delivers.** One plot per
  choice, with a shared turnout control. Open circles show corrected estimates,
  filled circles show delivered agreement and horizontal marks show delivered
  agreement for the same residents’ representatives. Each panel reports the
  shortfall and the gain over its own representative comparison.
  Data: `model.json` (`chosen_estimate`, `chosen_delivered`,
  `chosen_representative_estimate`, `chosen_representative_delivered`). At 50%,
  75.9% estimated against 72.0% delivered under arrangement 4. *Built,
  with the personal proxy (2026-12-10):* 76.8% estimated against 74.5%
  delivered; its estimate rests on eight times the evidence.
- **Draft:** `content/liquid-essay/drafts/02-choosing-claude.md` (2026-12-10):
  the rule, smartvote as a real-world neighbour (Benesch et al. 2023), the
  winner's curse with a back-of-envelope example, the correction, and
  Figure 3's check, which now includes the personal proxy (promised 76.8%,
  delivered 74.5%). Its notes explain why the per-topic shortfall grows with
  turnout (an unpublished diagnostic on the example city).

### 3. When your stand-in doesn't vote

- **Set up:** delegation passes along. Your vote goes to your stand-in, then
  to their stand-in, and stops at the first person who votes. A loop of people
  who all delegated to each other means each of them decides their own vote.
  If nobody on the chain votes, something must happen: your representative
  votes for you (representative fallback), or nothing counts (abstention
  fallback).
- **Claim:** the representative fallback matters most when few people vote,
  and hardly at all when most do.
- **★ Figure 4. Follow one vote.** A stepper through the example city: pick a
  question and a resident, and watch where their ballot ends up: themselves,
  their delegate, a delegate further along, the representative fallback, or
  nobody. Interactive (step or play). Data: `model-city.json` (`decider`,
  `how`). Numbers: the fallback is worth 2.9 points at 10% turnout and 0.2 at
  90%.
- **Draft:** `content/liquid-essay/drafts/03-chains-claude.md` (2026-12-10):
  chains, loops, the two fallbacks, the example city's handed-on votes (79%
  first step, 20% further, 1.5% fell back; `essay-numbers.json`,
  `city.chains`), how often chains come up empty across
  turnout, the fallback's value, and the abstention design's pickier choice
  recovering 1.7 of its 2.9 points.

### 4. A city to try it in

- **Set up:** why a model. Nobody can run a city both ways, so this is a
  fixed, published model of a city, run many times. Its results are what
  happens in this model. Every assumption is varied in the sweeps (section 9)
  to show which results depend on it.
- **What the city is:** 500 residents in five districts, with views fitted to
  the 2024 Cooperative Election Study across eight topics. Turnout is as
  uneven as Geneva's: a few people vote on almost everything, many rarely.
  The city starts as representative democracy where you may also vote
  directly, and those direct votes build everyone's record.
- **The arrangements compared:** representative democracy with direct voting
  (the starting point), a personal proxy (one stand-in you choose, for
  everything), and liquid democracy per topic, each choosing from records and
  with perfect information.
- **The measure:** stand-in fidelity. On the questions you don't vote on, how
  often the ballot counted for you is the one you'd have cast.
- **Claim:** the city is built so the comparison is fair. Everything is the
  same under each arrangement except who stands in for you.
- **Figure 5. Who votes, and how often.** Residents' voting rates at the
  quoted turnout level: a few frequent voters, many rare ones. This sets up
  why frequent voters can stand in for rare ones. Static. Data:
  `model-city.json` (`rate`).
- **Link:** the model card, for the full method.
- **Draft:** `content/liquid-essay/drafts/04-city-claude.md` (2026-12-10):
  why a model (you can't run one city both ways), the city and its real
  districts, the 50 past and 160 scored questions, Geneva's uneven turnout
  and Figure 5, the generous representatives, what is compared, the
  measure, why the comparison is fair, and two simplifications flagged in
  place. Its new numbers (scored questions, rare and frequent voters) are
  in `essay-numbers.json`.

### 5. Choosing your own stand-in is the big win

- **Set up:** the comparison that matters is with representative democracy
  where you may also vote yourself. The only difference is who stands in for
  you when you don't vote. Take the two costs one at a time: first let each
  resident choose one stand-in for everything, then let them choose one per
  topic.
- **Claim:** choosing your own stand-in is where the gain is. A personal proxy
  matches residents 12.9 points more often than their representative at 50%
  turnout, and the gain grows with turnout. Per-topic choice by record also
  leads the representative at every level (+8.8 at 50%), but by less. This is
  Miller's proposal, measured.
- **★ Figure 6. The city, live.** The signature interactive, like DeepMind's
  regime stepper. The example city's 500 residents, grouped by district. A
  turnout slider and a switch between arrangements: representative,
  representative with direct voting, liquid with each fallback. Each resident
  is coloured by how often the ballot counted for them matches them, with a
  running total. Data: `model-city.json` (every resident at every level).
  The personal proxy is in the switch (2026-12-10), second, and the figure
  opens on it.
- **Figure 7. Across 200 cities.** Stand-in fidelity across the turnout dial
  for representative democracy with direct voting, the personal proxy and
  liquid democracy one per topic, each also with perfect information (dashed),
  ready for sections 6 and 10. The abstention fallback is in the data table.
  Static. Data: `model.json`.
  Numbers (by record, against arrangement 3): personal proxy +6.0 at 10%,
  +12.9 at 50%, +16.2 at 90%; per topic +3.0, +8.8, +13.2.
- **★ Figure 8. Two steps.** *Built.* The ladder as two steps:
  representative with direct voting → personal proxy (dilution) → one per
  topic (bundling), filled points choosing from records and hollow ones with
  perfect information, with a turnout control and each step's change (and
  the middle 95% of cities) written out below. Data: the proxy ladder in
  `model.json`. Numbers above, in "The reframe".
- **Figure 9. Who gains and who loses.** Averages can hide people made worse
  off. On the questions a resident skips on a delegated topic, how often
  delegation turns a ballot against them into one that matches, and the
  reverse, by the length of their record. Static. Data: `model.json`
  (`versus_*`). Numbers at 50% (per topic): 22.3% turned to matching, 14.2%
  the other way. Stand-in fidelity rises for 70.7% of residents and falls for
  17.3%. Residents with no record keep everything with their representative.
  The ladder publishes the same for the personal proxy (at 50%: 23.1% turned
  to matching, 12.5% the other way; fidelity rises for 78.2% and falls for
  10.7%). The figure switches between the proxy (the default) and one per
  topic (2026-12-10), with a first row for topics the resident has never
  voted on, where only the proxy stands in (16.4% turned against them).
- **Draft:** `content/liquid-essay/drafts/05-result-claude.md` (2026-12-10):
  the baseline (60.2%), the proxy step (+12.9, the middle 95% of cities
  and the example city), growth with turnout, the perfect-information gap,
  per topic (+8.8, but 4.1 behind the proxy), who gains and who loses.
  Figures 6 and 9 show the proxy. Its one new number, the example
  city's stand-in fidelity per arrangement, is in `essay-numbers.json`.

### 6. Splitting by topic needs better information

- **Set up:** the second cost. A different stand-in per topic should match you
  better, and with perfect information it does, by about a point. Choosing
  from records, it does worse: each topic's record is an eighth of the whole,
  so per-topic estimates are noisier and the luck from section 2 bites harder.
  And because CES views mostly line up on one axis, the best person on one
  topic is usually close to the best overall, so there's less to gain.
- **Claim:** splitting your vote by topic pays only when you can tell who
  agrees with you on each topic, and when your views cut across topics. In a
  population like the CES's, choosing from records, one well-chosen stand-in
  does better.
- **Evidence:**
  - the ladder by record and with perfect information (−4.1 and +0.8 at 50%);
  - belief structure: with two loosely related blocks of topics, splitting
    costs 0.9 by record and would add 1.5 with perfect information;
  - record length: no break-even from 10 to 100 past questions per topic
    (−4.9 to −3.6 at 50%); the gap narrows with longer records except at
    low turnout;
  - judging candidates by their other topics too (pooling): 72.5% against
    69.1% per topic alone, with topics going to 3.8 people instead of 6.6;
    the gap to the proxy shrinks to 0.6 points at 50%. This is a middle
    road: still several people, partly bundled again.
- **★ Figure 10. One stand-in or many.** *Built.* Each design as a point:
  stand-in fidelity against how many different people a resident's topics go
  to. Points: personal proxy (one person), per topic judged also by other
  topics, per topic alone, and the perfect-information versions, with a
  turnout control. Data: the judging sweep point's 48 cities, which carry
  all five designs; the caption says so.
- **What the model can't credit:** expertise, the most common real reason to
  trust someone on one topic and not another; and topic-specific trust
  generally.
- **Checked: one stand-in doesn't gather more votes.** A personal proxy's
  largest decider holds slightly less of the worst question than one per
  topic at low turnout (19.0% against 19.1% at 10%, 4.7% against 4.9% at
  50%) and about the same above 60%. So concentration is not an argument for
  splitting in this model (Figure 13).
- **Draft:** `content/liquid-essay/drafts/06-splitting-claude.md`
  (2026-12-10): the puzzle (splitting could always pick the same person
  but does 4.1 worse), perfect information (+0.8, about five people), why
  it's small (one axis) and why records lose it (luck), then three tests:
  longer records, views that cut across topics (in the synthetic
  population, compared only within it) and judging by other topics too
  (the design decision, why, and its cost). Concentration and expertise
  close it. Every number is read straight from `model.json`; it quotes the
  judging point as a change (+3.4 points, nearly three fewer people) so
  that no derived value is needed.

### 7. Questions in your own words: the decision router

- **Set up:** a fixed list of eight topics is itself a bundle. Your best match
  on "the environment" may not be your best match on tree frogs. So in the app
  people write their own categories, and a decision model decides which of
  your categories each new question belongs to. Explain the rule: a yes-or-no
  score per category; categories under 0.7 drop out; a narrower category
  beats a broader one it sits inside; the highest score left wins; if nothing
  clears the bar, the vote stays with you.
- **Reframe note:** routing matters only for people who split by topic. Given
  section 6, present it as the machinery that per-topic delegation will need
  once people have the information to use it well, not as the source of the
  gain.
- **Claim:** routing by a decision model mostly works, and its errors are
  measurable. Its usual mistake is the cautious one: keeping a vote with you
  rather than sending it to the wrong person.
- **★ Figure 11. Routing one question.** Pick a question from the router test
  and see each category's score, the threshold and the narrower-category rule
  decide where it goes. The tree-frog questions are the clearest example: the
  broad environment category scores higher, and the rule hands the vote to
  the tree-frog delegate. Interactive (pick a question). Data:
  `public/data/liquid-story/router.json`, built from the router test's
  recorded judgments.
- **Figure 12. The threshold trade-off.** As the threshold rises, fewer votes
  go to the wrong delegate and more stay with the voter. Interactive slider
  over the recorded scores. Numbers at 0.7: 4 of 292 delegated votes went to
  a category the question wasn't about, and 21 of 309 votes with an
  acceptable category were kept. At 0.85: 0 and 60.
- **What it costs in the model:** router errors at the measured rates cost 0.6
  points of stand-in fidelity; at three times those rates, 1.8. (This can be a
  sentence pointing to section 9 rather than a figure.)
- **What the model can't show:** the benefit of your own categories. Its views
  come in eight topics, so it shows routing's cost, not its gain.
- **The open risk:** a question worded on purpose to reach a different set of
  delegates. Name the defences (route on a neutral summary, show every voter
  why a question went where it did, check several neutral rewordings) and the
  planned adversarial router test.
- **Link:** the router test.
- **Draft:** `content/liquid-essay/drafts/07-router-claude.md` (2026-12-10):
  a fixed list is a bundle, so people write their own categories; a
  personal proxy needs no router (the reframe); the five-step rule with the
  tree-frog case and nesting detection; the router test's errors and the
  threshold trade; repeat calls and recorded judgments; what routing costs
  in the model and what it can't show; the open risk and its defences.
  Numbers come from `router.json`, the router test's `summary.json` and
  `model.json`; one (the test's cost) is from its README.

### 8. The costs: decisions that come to you, and votes that gather

- **Set up:** two things change for the city as a whole. Some people now
  decide for others (overhead: the questions that come to you to decide), and
  when few people vote, the ones who do can carry many ballots
  (concentration).
- **Claim:** concentration is highest when turnout is lowest. At typical
  turnout it stays well below a district representative's share. A small city
  or few willing delegates push it up.
- **★ Figure 13. Who holds the votes.** The largest single decider's share of
  a question's votes, average and worst question, across the dial, with a
  district representative's 20% as a reference line. Static. Data:
  `model.json`. Numbers under 4: 14.8% average and 19.1% worst at 10%
  turnout; 3.2% and 4.9% at 50%. In a city of 200, the worst question
  averages 43.5% at 10% turnout; with only a fifth of residents willing to
  serve, 26.4%. The personal proxy's worst-question line runs just under
  liquid democracy's at low turnout and meets it above 60%.
- **Perfect information concentrates more** (37.8% worst at 10%, against
  19.1%), and residents use fewer people (5.0 against 6.6 at 50%). A likely
  reason: the people who truly match many residents, and vote reliably, are
  a smaller group, while noisy records scatter choices across lucky
  candidates. That's an inference from the numbers; check it before the text
  explains it.
- **Overhead in a sentence or a small figure.** Under 4: 18.8% at 10%
  turnout, 29.4% at 50%, 9.3% at 90%. Almost all of it is others' votes
  reaching you.
- **Literature:** concentration in liquid democracy (Kahng, Mackenzie and
  Procaccia, 2018; to verify before citing); clumping on popular delegates in
  real DAOs (Hall and Miyazaki 2024).
- **Draft:** `content/liquid-essay/drafts/08-costs-claude.md` (2026-12-10):
  votes that gather (a district representative's 20% and its share with
  direct voting, liquid's much lower shares, highest at low turnout, Hall
  and Miyazaki's DAOs, a small city and few willing delegates); better
  information gathers more, with the reason checked in the example city
  (208 against 70 different people per topic, 57% against 95% of
  delegations to residents who vote on more than nine questions in ten,
  now in `essay-numbers.json` as `city.who_is_chosen`); decisions that come
  to you (overhead, loops) and the effort the model can't measure.

### 9. What the result depends on

- **Set up:** a model is only as good as its assumptions, so each one was
  varied, one at a time, in 20 sweep points: record length, how unevenly
  people vote, belief structure, city size, interest-driven turnout, router
  error, trust margin, how candidates are judged, and who is willing to serve.
- **Claim:** liquid democracy leads representative democracy with direct
  voting at every turnout level of every sweep point. How much it leads
  depends most on how long a record people have to choose from.
- **★ Figure 14. Every assumption, every result.** An explorer in the
  Economic Index style. Tabs for each assumption family; curves across the
  turnout dial; a measure switch (stand-in fidelity, lead over arrangement 3,
  overhead, concentration, bundling); a stand-in switch (one per topic with
  either fallback, and the personal proxy for the three families it was run
  on: record length, belief structure, judging; added 2026-12-10). It shows
  every sweep, good and bad for liquid democracy. Interactive. Data: `model.json` (`sweeps`). Numbers at
  50%: 10 past questions per topic cost 4.7 points and 100 add 1.9;
  interest-driven turnout costs 0.8 (moderate) or 2.3 (strong); a 10-point
  trust margin costs 1.7 and cuts overhead to 16.8%.
- **The surprises worth a sentence:** belief structure barely moves the
  per-topic lead, which section 6 explains (choosing does the work, not
  splitting); city size leaves averages alone and moves only concentration;
  where a misdirected vote goes barely matters because misdirected votes are
  rare.
- **Draft:** `content/liquid-essay/drafts/09-sweeps-claude.md` (2026-12-10):
  the direction never changes (smallest lead 1.0 point, 10 per topic at
  10% turnout, with the middle 95% of cities still ahead; the proxy leads
  wherever it was run); what moves it most (record length, with the proxy
  far more robust to short records; more even turnout raises the lead;
  interest-driven turnout); what it costs to be careful (trust margin,
  willing, router error); what barely moves it (city size; views, where
  only the proxy changes). Every number is read from `model.json`. Figure
  14 now switches to the personal proxy where it was run.

### 10. Finding better stand-ins

- **Set up:** imagine everyone knew exactly who votes like them. That
  "perfect-information choice" is a benchmark for how much a voting record
  leaves on the table, not a ceiling.
- **Claim:** records leave the most on the table for the per-topic choice
  (perfect information would add 9.9 points at 50%, against 5.0 for one
  stand-in), so better information is what would make splitting by topic
  worthwhile. This is the essay's open question: how do you learn enough
  about a potential delegate?
- **Ways to know more:** longer records; judging a candidate on a topic while
  borrowing strength from their other topics (in this model the cheapest
  improvement: 3.4 of the 9.9 points at 50%, but it bundles issues partly
  again); delegate statements;
  endorsements; recommendations; a model of your own preferences that
  predicts who agrees with you before you have a long record (the agent
  voting demo's preference model is a candidate). Any ranking should be one a
  voter can check against their own record.
- **Evidence:** the perfect-information lines in Figure 7 and the ladder in
  Figure 8, highlighted here, so no new figure.
- **Ending:** back to Miller. The console is here, and his plain version
  works in this model. What's missing for the rest of the idea is
  information about delegates, and evidence from real people.
- **Draft:** `content/liquid-essay/drafts/10-better-claude.md` (2026-12-10):
  what records cost (9.9 points for one per topic, 5.0 for the proxy at
  50%; 13.3 at 10% turnout; fewer than half of topics handed on at 10%
  against all but the representatives' with perfect information); records
  have two sides (rare voters lose 14.9 points to records and would match
  everyone else with perfect information); ways to know more (wait, borrow
  across topics, know yourself better via the preferences demo, ask other
  people), with the checkable-ranking test; the price of knowing more
  (section 8's concentration); Miller. Every number is read from
  `model.json` or earlier drafts' bound numbers.

### 11. What a model can't tell us

- **Set up:** the list the card keeps: turnout that responds to the system,
  whom people actually trust, strategic voting and campaigns, delegates who
  know more than you, the benefit of your own categories, questions worded to
  mislead the router, turnout that depends on opinion, the effort of keeping
  delegates, and the deliberation representatives do.
- **Claim:** the next evidence has to come from real people. Say what comes
  next: an app study with real categories and a simple interface, and the
  adversarial router test.
- **Links:** the account app ("try it"), and one sentence on v1's declared test
  with a link to `/liquid/study`.
- **Draft:** `content/liquid-essay/drafts/11-limits-claude.md` (2026-12-10):
  the nine limits in four groups (whether people would use it, whom they
  would trust, what stand-ins bring besides a vote, questions in your own
  words), with Hall and Miyazaki's hub and active-voter findings as the
  real-world hints; the two next studies (the app study, the adversarial
  router test); one v1 sentence; "try it" linking `/liquid/votes`.

### Methods and sources (end matter)

The model card, the runs (and how to reproduce them), the personal-proxy
ladder, the router test, v1's study page, the CES and Geneva sources, and
every work cited. Draft: `content/liquid-essay/drafts/12-methods-claude.md`
(2026-12-10): the model in brief, the three runs with commits and
reproduction, how the essay's numbers are generated, the router test, one
line on v1, the data sources and works cited; every reference's
bibliographic details checked against Crossref, arXiv or Dataverse on
2026-12-10 (claims read second-hand are flagged in its notes). Citations still to verify: Miller 1969 (quoted via
Green-Armytage 2015), Shubik 1970, Converse 1964, Baldassarri and Gelman
2008, Cohen 2003, Lenz 2012, Kling et al. 2015, Kahng, Mackenzie and
Procaccia 2018. Checked against the published text:
Hall and Miyazaki, working paper, October 30, 2024, "What Happens When
Anyone Can Be Your Representative?", section 3.2 and Table 2 (largest
delegate almost always casts over 10% of votes, 35-37% at most; 18 DAOs,
250,000+ voters, 1,700 proposals; section 8's draft); Benesch, Heim,
Schelker and Schmid 2023, The Journal of Politics 85(2),
684-700, doi:10.1086/723020 (smartvote; section 2's draft); Goldberg and
Sciarini 2021, European Journal of Political Research,
doi:10.1111/1475-6765.12493 (Geneva's register: under 10% always abstain,
two-thirds to four-fifths occasional voters); Sciarini, Cappelletti,
Goldberg and Lanz 2016, Swiss Political Science Review 22(1), 75-94, Table
1, p. 83, doi:10.1111/spsr.12178 (20.2% none and 15.9% all of ten federal
votes 2010-2013, mean 4.93, N = 195,936; exactly the targets the model's
turnout spread is fitted to; section 4's draft).

## Figures at a glance

| # | Figure | Kind | Data | State |
|---|---|---|---|---|
| 1 ★ | One resident and their stand-ins | Static | `model-city.json` | Built: representative, proxy, per topic, on agreement on new questions |
| 2 | Two costs, four arrangements | Diagram | none | Built |
| 3 | What a record promises and delivers | Interactive paired plots | `model.json` | Built |
| 4 ★ | Follow one vote | Interactive stepper | `model-city.json` | Built |
| 5 | Who votes, and how often | Static | `model-city.json` | Built |
| 6 ★ | The city, live | Interactive (signature) | `model-city.json` | Built; proxy switch optional |
| 7 | Across 200 cities | Static | `model.json` | Built, with the proxy lines |
| 8 ★ | Two steps | Interactive (turnout) | proxy ladder in `model.json` | Built |
| 9 | Who gains and who loses | Static | `model.json` | Built |
| 10 ★ | One stand-in or many | Interactive (turnout) | judging sweep point in `model.json` | Built |
| 11 ★ | Routing one question | Interactive | `router.json` | Built |
| 12 | The threshold trade-off | Interactive slider | `router.json` | Built |
| 13 ★ | Who holds the votes | Static | `model.json` | Built, with the proxy line |
| 14 ★ | Every assumption, every result | Interactive explorer | `model.json` | Built |

## The site

The page frame is built: title block, sticky contents, numbered figure
panels with captions and data tables, and one Markdown file per section in
`content/liquid-essay/` for your prose (see its README). Figures are placed
by a marker line, and numbers are bound to the data before publishing.

The ladder's runs are merged (`claude/liquid-model-proxy`, commits `23c098d`
and `0893ff4`). Figures 2, 7, 8, 10 and 13 are built on them. The example city
(`model-city.json`, city version 2) now carries the personal proxy's two
arrangements at every level, and at 50% each resident's proxy and their
stand-ins' agreement with them on new questions; the proxy matches the
ladder's recorded city. Figure 1 shows both. Figure 6 could add
the proxy to its switch from the same data.

**Colours.** The representative is neutral grey everywhere (the starting
point), the personal proxy orange, liquid democracy one per topic blue;
perfect information is the same colour dashed or hollow where shown.
In Figure 3 the open circles denote record estimates. The proxy took the
orange because no free colour stayed distinct from both the old orange
representative and the blue under simulated colour blindness in both
themes.
