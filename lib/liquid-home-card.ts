import "server-only";

import { ARRANGEMENTS } from "@/lib/liquid/essay/arrangements";
import { levelValues, loadModel, mainMeasure, standInLevels } from "@/lib/liquid/essay/model-data";

/** The three record-based choices from the across-cities chart, in display order. */
const choices = [
  "proxy_representative_fallback",
  "liquid_representative_fallback",
  "representative_with_direct",
] as const;

export type LiquidCardData = Awaited<ReturnType<typeof loadLiquidCard>>;

/** Send only the observed turnout levels and their means to the homepage. */
export async function loadLiquidCard() {
  const model = await loadModel();
  const indexes = standInLevels(model);
  const levels = levelValues(model, indexes);
  const initial = levels.indexOf(Number(model.quoted_level));
  if (initial < 0) throw new Error("The essay's quoted turnout is missing from the comparison");

  const lines = choices.map((key) => {
    const { color, label } = ARRANGEMENTS[key];
    const { mean } = mainMeasure(model, key, "stand_in_fidelity");
    const values = indexes.map((index) => {
      const value = mean[index];
      if (value == null) throw new Error(`Missing agreement for ${key} at turnout ${model.levels[index]}`);
      return value;
    });
    return { label: key === "representative_with_direct" ? "District rep." : label, color, values };
  });
  return { levels, initial, lines };
}
