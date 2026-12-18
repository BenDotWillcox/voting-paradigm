import type { MeasureTrace } from "@/types/delegation";

type Routing = MeasureTrace["routing"];
export type Step = Routing["steps"][number];
export type Hop = {
  person: string;
  action: "pass" | "vote" | "stop" | "loop" | "office";
  step?: Step;
};

/** The walk includes the return to the loop entry. Fallback is a separate
 * decision in office, even if that person already appeared as a delegate. */
export function viewerPath({ viewer, steps }: Routing): Hop[] {
  if (!viewer || viewer.abstained) return [];
  const path = viewer.chain.map((person, i): Hop => {
    const last = i === viewer.chain.length - 1;
    if (last && viewer.loop) return { person, action: "loop" };
    return {
      person,
      action: !last ? "pass" : viewer.kept_because === "direct_vote" ? "vote" : "stop",
      step: steps.find((entry) => entry.person === person),
    };
  });
  if (viewer.representative) path.push({ person: viewer.representative, action: "office" });
  return path;
}

export function changedHop(hop: Hop, previous: Hop | undefined) {
  return previous?.person !== hop.person || previous.action !== hop.action ||
    previous.step?.category !== hop.step?.category;
}

/** Use the decision from the simulator, including its tie and specificity rules. */
export function stepTopics(hop: Hop, trace: MeasureTrace) {
  const { step } = hop;
  if (!step || trace.viewer_proxy) return [];
  const names = new Map(trace.scores.map((score) => [score.category, score.text]));
  const topics = step.topics.map(({ category, probability }) => ({
    category, probability, text: names.get(category) ?? category,
  }));
  const winner = topics.find((t) => t.text === step.category);
  return topics
    .sort((a, b) => (b.probability ?? -1) - (a.probability ?? -1))
    .map((topic) => {
      let status: string;
      if (hop.action === "vote") status = "Voted directly";
      else if (topic.probability === null) status = "No score";
      else if (topic === winner) status = "Selected";
      else if (topic.probability < trace.routing.threshold) status = "Below threshold";
      else if (!winner) status = "Incomplete scores";
      else if (step.set_aside.includes(topic.text)) status = "Broader match";
      else if (topic.probability === winner.probability) status = "Later in tie";
      else status = "Lower score";
      return { ...topic, status };
    });
}
