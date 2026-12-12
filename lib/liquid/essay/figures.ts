/**
 * The essay's figures, by the name a section file places them with
 * (`{{figure: name}}`, content/liquid-essay/). Each entry is the plan from
 * prompts/demo-5-essay.md until the figure is built; the page numbers
 * figures in the order they appear, so nothing here carries a number.
 */
export type EssayFigureKind = "static" | "interactive" | "diagram";

export interface EssayFigurePlan {
  /** Short name shown in the panel. */
  title: string;
  /** The caption under the panel, after "Figure N." */
  caption: string;
  kind: EssayFigureKind;
  /** What the figure will show, until it is built. */
  plan: string;
  /** Where its data comes from, or null for a drawing. */
  data: string | null;
}

export const ESSAY_FIGURES = {
  "one-resident": {
    title: "One resident and their stand-ins",
    caption: "How often would each stand-in agree?",
    kind: "interactive",
    plan:
      "Compare agreement with the representative, a personal proxy and one stand-in per topic for individual residents or the average among those who chose both ways.",
    data: "public/data/liquid-story/model-city.json (agreement on new questions, chosen delegates and personal proxies at 50% turnout)",
  },
  "two-costs": {
    title: "Two costs, four arrangements",
    caption:
      "Two choices determine how you're represented. Moving down the diagram changes who chooses your stand-in. Moving right lets different people represent you on different topics. The bottom half shows the two forms of liquid democracy.",
    kind: "diagram",
    plan:
      "Four quadrants compare who chooses the stand-in and whether topics can go to different people. Letters identify people and colors match the arrangements in Figure 1. Separately elected offices sit outside the model.",
    data: null,
  },
  "record-promise": {
    title: "What a record promises and what it delivers",
    caption:
      "Voting records predict more agreement than chosen stand-ins deliver, especially when residents choose separately by topic. Even so, both kinds of stand-in agree with residents more often than the representatives they replace.",
    kind: "interactive",
    plan: "Two plots share a turnout control. Each compares estimates with delivered agreement and shows the shortfall and the gain over the same residents’ representatives.",
    data: "public/data/liquid-story/model.json (chosen_estimate, chosen_delivered and the representative's, for the personal proxy and one per topic)",
  },
  "follow-one-vote": {
    title: "Follow one vote",
    caption:
      "The first person in the chain who votes decides. If nobody votes, the original resident’s representative gets the vote. Select “No delegate votes” to follow the loop between residents 204 and 395.",
    kind: "interactive",
    plan: "Follow three paths from one civil rights question, replay a path or explore other residents and topics.",
    data: "public/data/liquid-story/model-city.json (decider, how)",
  },
  "who-votes": {
    title: "Who votes, and how often",
    caption:
      "At 50% turnout, just as many residents in the example city vote on fewer than one question in ten as on more than nine in ten. Most fall somewhere in between.",
    kind: "interactive",
    plan: "Compare the distribution of voting rates at each turnout, with counts and the two ends highlighted.",
    data: "public/data/liquid-story/model-city.json (rate)",
  },
  "city-live": {
    title: "The city, live",
    caption:
      "Each dot is a resident. Darker dots show more matches on the questions that resident skipped.",
    kind: "interactive",
    plan: "Compare two arrangements side by side in the summary and switch the district displays between them, with resident details.",
    data: "public/data/liquid-story/model-city.json (every resident at every level)",
  },
  "across-cities": {
    title: "Across 200 cities",
    caption:
      "At every turnout tested, a personal proxy chosen from voting records matches residents more often than a delegate chosen separately for each topic. Both improve on the representative on average.",
    kind: "interactive",
    plan: "Choose a turnout to read gains and the middle 95% of city differences. Add perfect-information benchmarks.",
    data: "public/data/liquid-story/model.json (main run)",
  },
  "two-steps": {
    title: "Two steps",
    caption:
      "Choosing a personal proxy improves the match on skipped questions. Splitting by topic gives back some of that gain when residents choose from records, but adds a little with perfect information.",
    kind: "interactive",
    plan:
      "The personal-proxy ladder as two steps (dilution, then bundling), by record and with perfect information side by side, with a turnout control.",
    data: "public/data/liquid-story/model.json (the personal-proxy ladder)",
  },
  "gains-losses": {
    title: "Who gains and who loses",
    caption:
      "More residents gain than lose under either rule. At 50% turnout, ballots on delegated topics turn against residents more often when they have few past votes on that topic.",
    kind: "interactive",
    plan: "Both directions of change against representative democracy with direct voting, by record length, for a personal proxy and for one stand-in per topic.",
    data: "public/data/liquid-story/model.json (versus_* measures)",
  },
  "one-or-many": {
    title: "One stand-in or many",
    caption:
      "Across 48 simulated cities, using evidence from other topics brings the per-topic choice closer to the personal proxy. Residents also end up choosing fewer different people.",
    kind: "interactive",
    plan: "The personal proxy, per topic judged also by other topics, per topic alone, and both perfect-information choices, with a turnout control.",
    data: "public/data/liquid-story/model.json (the judging sweep point, with the proxy from the ladder's record run)",
  },
  "routing-one": {
    title: "Routing one question",
    caption:
      "When both categories clear the threshold, the broader one gives way to the narrower one, even if the broader one scores higher.",
    kind: "interactive",
    plan: "Compare the highest score with the narrower-category rule on the zoo grant, then explore other questions and categories.",
    data: "eval/benchmarks/delegation_router_v1/ (recorded judgments)",
  },
  threshold: {
    title: "The threshold trade-off",
    caption:
      "Raising the threshold reduces wrong sends but leaves more votes with the representative even when a category fits.",
    kind: "interactive",
    plan: "A slider over the threshold, recounting false delegations and false keeps from the recorded scores.",
    data: "eval/benchmarks/delegation_router_v1/ (recorded judgments)",
  },
  concentration: {
    title: "Who holds the votes",
    caption:
      "When turnout is low, one person can still decide nearly a whole district’s share of the vote. As more residents vote, the largest share falls under all three rules.",
    kind: "interactive",
    plan: "Compare the three rules on the average question and the most concentrated question, with a full district as the reference.",
    data: "public/data/liquid-story/model.json (largest_share_mean, largest_share_worst)",
  },
  "sweeps-explorer": {
    title: "Every assumption, every result",
    caption:
      "At every turnout tested, choosing one stand-in per topic with a representative as backup improved agreement on skipped questions on average in all 20 variations.",
    kind: "interactive",
    plan: "Show the lowest and highest result across variations and let readers examine the individual assumptions, measures and stand-ins.",
    data: "public/data/liquid-story/model.json (sweeps)",
  },
} as const satisfies Record<string, EssayFigurePlan>;

export type EssayFigureId = keyof typeof ESSAY_FIGURES;

export function isEssayFigureId(name: string): name is EssayFigureId {
  return Object.prototype.hasOwnProperty.call(ESSAY_FIGURES, name);
}
