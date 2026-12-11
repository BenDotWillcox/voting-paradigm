import { INK, seriesColor } from "@/lib/story/palette";

/**
 * The model's arrangements as the essay names and colours them. A colour
 * follows its arrangement through every figure. The representative is the
 * starting point, drawn in neutral ink; the personal proxy and liquid
 * democracy topic by topic take the two most separable series colours
 * (checked under simulated colour blindness in both themes). A
 * perfect-information choice shares its arrangement's colour, dashed.
 */
export type ArrangementKey =
  | "direct"
  | "representative"
  | "representative_with_direct"
  | "liquid_representative_fallback"
  | "liquid_abstention_fallback"
  | "perfect_representative_fallback"
  | "perfect_abstention_fallback"
  | "proxy_representative_fallback"
  | "perfect_proxy_representative_fallback";

export interface ArrangementStyle {
  label: string;
  color: string;
  dashed: boolean;
}

export const ARRANGEMENTS: Record<ArrangementKey, ArrangementStyle> = {
  liquid_representative_fallback: { label: "One per topic", color: seriesColor(0), dashed: false },
  representative_with_direct: { label: "Representative, with direct voting", color: INK.secondary, dashed: false },
  proxy_representative_fallback: { label: "Personal proxy", color: seriesColor(1), dashed: false },
  liquid_abstention_fallback: { label: "One per topic, abstention fallback", color: seriesColor(2), dashed: false },
  representative: { label: "Representative", color: seriesColor(3), dashed: false },
  direct: { label: "Direct democracy", color: seriesColor(4), dashed: false },
  perfect_representative_fallback: { label: "One per topic, perfect information", color: seriesColor(0), dashed: true },
  perfect_abstention_fallback: {
    label: "One per topic, perfect information, abstention fallback",
    color: seriesColor(2),
    dashed: true,
  },
  perfect_proxy_representative_fallback: {
    label: "Personal proxy, perfect information",
    color: seriesColor(1),
    dashed: true,
  },
};

/** How a figure's values read: shares, differences in points, or counts. */
export type ValueFormat = "percent" | "points" | "count";

export function formatValue(value: number, format: ValueFormat, digits = 1): string {
  if (format === "percent") return `${(value * 100).toFixed(digits)}%`;
  if (format === "points") {
    const points = value * 100;
    return `${points > 0 ? "+" : points < 0 ? "−" : ""}${Math.abs(points).toFixed(digits)} pts`;
  }
  return value.toFixed(digits);
}

/** Axis ticks: whole percentages, signed points, or plain counts. */
export function formatTick(value: number, format: ValueFormat): string {
  if (format === "percent") return `${Math.round(value * 100)}%`;
  if (format === "points") {
    const points = Math.round(value * 100);
    return points > 0 ? `+${points}` : points < 0 ? `−${Math.abs(points)}` : "0";
  }
  return String(Math.round(value * 10) / 10);
}

/** A turnout level for labels: 0.45 reads "45%". */
export function formatLevel(level: number): string {
  return `${Math.round(level * 100)}%`;
}
