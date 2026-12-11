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
    caption:
      "How often one resident's representative would vote as they would, beside the one person they would choose for everything and the people they would choose topic by topic.",
    kind: "static",
    plan:
      "One resident of the example city, picked by a stated rule: how often their representative, their personal proxy and their delegate per topic would vote as they would on new questions from the model, averaged over the topics first, then topic by topic.",
    data: "public/data/liquid-story/model-city.json (agreement on new questions, chosen delegates and personal proxies at 50% turnout)",
  },
  "two-costs": {
    title: "Two costs, four arrangements",
    caption:
      "Who chooses your stand-in, and how many you have. Choosing your own removes dilution; choosing one per topic removes bundling.",
    kind: "diagram",
    plan:
      "A quadrant chart in the manner of a political-spectrum plot: your district or you choosing (vertical), against one stand-in for everything or one per topic (horizontal), each quadrant tinted by both. Representative democracy, the personal proxy and one per topic are the three the model compares; separately elected offices are the fourth quadrant, not modelled. Liquid democracy is the bottom half.",
    data: null,
  },
  "record-promise": {
    title: "What a record promises and what it delivers",
    caption:
      "For the stand-ins residents chose, one for everything or one per topic, the corrected estimate of how often they would match, beside how often they did.",
    kind: "static",
    plan: "Estimate and delivered agreement for the chosen personal proxies and per-topic delegates, and for the representatives they replaced, across the turnout dial.",
    data: "public/data/liquid-story/model.json (chosen_estimate, chosen_delivered and the representative's, for the personal proxy and one per topic)",
  },
  "follow-one-vote": {
    title: "Follow one vote",
    caption:
      "Where one resident's ballot ends up: themselves, their delegate, someone further along, their representative, or nobody.",
    kind: "interactive",
    plan: "Pick a question and a resident in the example city, then step or play through where their ballot goes.",
    data: "public/data/liquid-story/model-city.json (decider, how)",
  },
  "who-votes": {
    title: "Who votes, and how often",
    caption: "Residents' voting rates: a few vote on almost everything, many rarely.",
    kind: "static",
    plan: "The spread of residents' voting rates at the quoted turnout level.",
    data: "public/data/liquid-story/model-city.json (rate)",
  },
  "city-live": {
    title: "The city, live",
    caption:
      "The example city's 500 residents, coloured by how often the ballot counted for them matches them, as turnout and the arrangement change.",
    kind: "interactive",
    plan:
      "The signature interactive: residents grouped by district, a turnout slider, a switch between arrangements, and a running total of stand-in fidelity.",
    data: "public/data/liquid-story/model-city.json (every resident at every level)",
  },
  "across-cities": {
    title: "Across 200 cities",
    caption:
      "Stand-in fidelity across the turnout dial: representative democracy with direct voting, a personal proxy, and liquid democracy one per topic, each choice also with perfect information.",
    kind: "static",
    plan: "One line per arrangement, with the perfect-information lines dashed.",
    data: "public/data/liquid-story/model.json (main run)",
  },
  "two-steps": {
    title: "Two steps",
    caption:
      "From representative democracy with direct voting to your own stand-in for everything, then to one stand-in per topic, choosing from records and with perfect information.",
    kind: "interactive",
    plan:
      "The personal-proxy ladder as two steps (dilution, then bundling), by record and with perfect information side by side, with a turnout control.",
    data: "public/data/liquid-story/model.json (the personal-proxy ladder)",
  },
  "gains-losses": {
    title: "Who gains and who loses",
    caption:
      "On questions a resident skips, how often delegation turns a ballot against them into one that matches them, and the reverse, by the length of their record.",
    kind: "static",
    plan: "Both directions of change against representative democracy with direct voting, by record length, for a personal proxy and for one stand-in per topic.",
    data: "public/data/liquid-story/model.json (versus_* measures)",
  },
  "one-or-many": {
    title: "One stand-in or many",
    caption:
      "Each design as a point: stand-in fidelity against how many different people a resident's topics go to. Filled points choose from voting records; hollow ones have perfect information.",
    kind: "interactive",
    plan: "The personal proxy, per topic judged also by other topics, per topic alone, and both perfect-information choices, with a turnout control.",
    data: "public/data/liquid-story/model.json (the judging sweep point, with the proxy from the ladder's record run)",
  },
  "routing-one": {
    title: "Routing one question",
    caption:
      "Each category's score for one question, the 0.7 threshold, and the narrower-category rule deciding where the vote goes.",
    kind: "interactive",
    plan: "Pick a question from the router test; the tree-frog questions show the narrower-category rule at work.",
    data: "eval/benchmarks/delegation_router_v1/ (recorded judgments)",
  },
  threshold: {
    title: "The threshold trade-off",
    caption:
      "As the threshold rises, fewer votes go to the wrong delegate and more stay with the voter.",
    kind: "interactive",
    plan: "A slider over the threshold, recounting false delegations and false keeps from the recorded scores.",
    data: "eval/benchmarks/delegation_router_v1/ (recorded judgments)",
  },
  concentration: {
    title: "Who holds the votes",
    caption:
      "The largest single decider's share of a question's votes, on average and in the worst question, for liquid democracy one per topic and a personal proxy, against a district representative's share.",
    kind: "static",
    plan: "Both shares across the turnout dial, with a district representative's 20% as a reference line.",
    data: "public/data/liquid-story/model.json (largest_share_mean, largest_share_worst)",
  },
  "sweeps-explorer": {
    title: "Every assumption, every result",
    caption:
      "Each of the 20 sweep points across the turnout dial, on the measure you choose.",
    kind: "interactive",
    plan:
      "Tabs for each assumption family, curves across the dial, a measure switch (stand-in fidelity, lead over arrangement 3, overhead, concentration, bundling), and a stand-in switch: one per topic with either fallback, and the personal proxy where it was run.",
    data: "public/data/liquid-story/model.json (sweeps)",
  },
} as const satisfies Record<string, EssayFigurePlan>;

export type EssayFigureId = keyof typeof ESSAY_FIGURES;

export function isEssayFigureId(name: string): name is EssayFigureId {
  return Object.prototype.hasOwnProperty.call(ESSAY_FIGURES, name);
}
