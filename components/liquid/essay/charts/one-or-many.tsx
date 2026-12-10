"use client";

import * as React from "react";

import { ChoiceRow } from "@/components/liquid/essay/charts/level-toggle";
import { AxisX, AxisY, ChartTooltip, useElementWidth } from "@/components/story/chart";
import { formatLevel, formatTick, formatValue } from "@/lib/liquid/essay/arrangements";
import { INK } from "@/lib/story/palette";

export type DesignKey = "proxy" | "judged" | "topic" | "perfect_proxy" | "perfect_topic";

export interface DesignStyle {
  label: string;
  /** The direct label on the plot, one string per line. */
  short: string[];
  color: string;
  /** Perfect-information designs are drawn hollow. */
  hollow: boolean;
}

export interface DesignPoint {
  /** Different people a delegating resident's topics go to. */
  people: number;
  fidelity: number;
}

export interface ManyLevel {
  level: number;
  points: Record<DesignKey, DesignPoint>;
}

const ORDER: DesignKey[] = ["proxy", "judged", "topic", "perfect_proxy", "perfect_topic"];
/** Where each point's direct label sits, chosen so the labels never meet at any turnout level. */
const PLACEMENT: Record<DesignKey, { dx: number; dy: number; anchor: "start" | "middle" }> = {
  proxy: { dx: 9, dy: -10, anchor: "start" },
  perfect_proxy: { dx: 9, dy: -10, anchor: "start" },
  perfect_topic: { dx: 9, dy: 18, anchor: "start" },
  judged: { dx: 0, dy: 22, anchor: "middle" },
  topic: { dx: 0, dy: 22, anchor: "middle" },
};

const HEIGHT = 340;
const LINE = 14;
const X_DOMAIN: [number, number] = [0.5, 8.5];
const Y_DOMAIN: [number, number] = [0.6, 0.82];
const Y_TICKS = [0.6, 0.65, 0.7, 0.75, 0.8];

/**
 * One stand-in or many: each design as a point, stand-in fidelity against
 * how many different people a resident's topics go to. A thin line joins
 * the designs that choose from records (one person, judged also by other
 * topics, per topic alone); a dashed one joins the perfect-information pair.
 */
export function OneOrManyChart({
  levels,
  styles,
  initial,
}: {
  levels: ManyLevel[];
  styles: Record<DesignKey, DesignStyle>;
  initial: number;
}) {
  const [level, setLevel] = React.useState(initial);
  const [hover, setHover] = React.useState<DesignKey | null>(null);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const data = levels.find((entry) => entry.level === level) ?? levels[0];

  const labels = width >= 480;
  const margin = { top: 28, right: 16, bottom: 44, left: 44 };
  const plotWidth = Math.max(120, width - margin.left - margin.right);
  const plotHeight = HEIGHT - margin.top - margin.bottom;
  const x = (people: number) => ((people - X_DOMAIN[0]) / (X_DOMAIN[1] - X_DOMAIN[0])) * plotWidth;
  const y = (value: number) => plotHeight - ((value - Y_DOMAIN[0]) / (Y_DOMAIN[1] - Y_DOMAIN[0])) * plotHeight;
  const at = (key: DesignKey) => ({ cx: x(data.points[key].people), cy: y(data.points[key].fidelity) });
  const join = (keys: DesignKey[]) =>
    keys.map((key, index) => `${index === 0 ? "M" : "L"}${at(key).cx.toFixed(1)},${at(key).cy.toFixed(1)}`).join("");

  return (
    <div>
      <div className="mb-3">
        <ChoiceRow
          label="Turnout"
          options={levels.map((entry) => entry.level)}
          value={level}
          onChange={setLevel}
          format={formatLevel}
        />
      </div>
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1.5 text-[0.8125rem] text-story-ink-2" aria-label="Legend">
        {ORDER.map((key) => (
          <li key={key} className="flex items-center gap-2">
            <svg width="12" height="12" aria-hidden="true">
              <circle
                cx="6"
                cy="6"
                r="4.5"
                fill={styles[key].hollow ? INK.surface : styles[key].color}
                stroke={styles[key].color}
                strokeWidth={styles[key].hollow ? 2 : 0}
              />
            </svg>
            {styles[key].label}
          </li>
        ))}
      </ul>
      <div ref={ref} className="relative w-full">
        {width > 0 ? (
          <svg
            width={width}
            height={HEIGHT}
            role="img"
            aria-label={`At ${formatLevel(level)} turnout: ${ORDER.map(
              (key) =>
                `${styles[key].label}, ${formatValue(data.points[key].fidelity, "percent")} with topics going to ${formatValue(data.points[key].people, "count")} people`
            ).join("; ")}`}
            className="block overflow-visible"
          >
            <g transform={`translate(${margin.left},${margin.top})`}>
              <text x={-margin.left} y={-14} fontSize={12} fill={INK.muted}>
                Stand-in fidelity
              </text>
              <AxisY y={y} ticks={Y_TICKS} width={plotWidth} format={(tick) => formatTick(tick, "percent")} />
              <AxisX
                x={x}
                ticks={[1, 2, 3, 4, 5, 6, 7, 8]}
                y={plotHeight}
                label="Different people a resident's topics go to"
                width={plotWidth}
              />
              <path d={join(["proxy", "judged", "topic"])} fill="none" stroke={INK.muted} strokeWidth={1.5} />
              <path
                d={join(["perfect_proxy", "perfect_topic"])}
                fill="none"
                stroke={INK.muted}
                strokeWidth={1.5}
                strokeDasharray="5 4"
              />
              {ORDER.map((key) => {
                const { cx, cy } = at(key);
                const style = styles[key];
                const place = PLACEMENT[key];
                return (
                  <g key={key}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={6}
                      fill={style.hollow ? INK.surface : style.color}
                      stroke={style.hollow ? style.color : INK.surface}
                      strokeWidth={style.hollow ? 2.5 : 2}
                    />
                    {labels ? (
                      <text
                        x={cx + place.dx}
                        y={cy + place.dy - (place.dy < 0 ? (style.short.length - 1) * LINE : 0)}
                        fontSize={12}
                        fill={INK.primary}
                        textAnchor={place.anchor}
                        stroke={INK.surface}
                        strokeWidth={4}
                        strokeLinejoin="round"
                        paintOrder="stroke"
                      >
                        {style.short.map((part, row) => (
                          <tspan key={row} x={cx + place.dx} dy={row === 0 ? 0 : LINE}>
                            {part}
                          </tspan>
                        ))}
                      </text>
                    ) : null}
                    <circle
                      cx={cx}
                      cy={cy}
                      r={14}
                      fill="transparent"
                      onPointerEnter={() => setHover(key)}
                      onPointerLeave={() => setHover(null)}
                    />
                  </g>
                );
              })}
            </g>
          </svg>
        ) : (
          <div style={{ height: HEIGHT }} />
        )}
        {hover && width > 0 ? (
          <ChartTooltip x={margin.left + at(hover).cx} y={margin.top + at(hover).cy} width={width}>
            <p className="font-medium">{styles[hover].label}</p>
            <p className="mt-1 tabular-nums">
              {formatValue(data.points[hover].fidelity, "percent")} stand-in fidelity
            </p>
            <p className="tabular-nums text-story-ink-2">
              Topics go to {formatValue(data.points[hover].people, "count")} different people
            </p>
          </ChartTooltip>
        ) : null}
      </div>
    </div>
  );
}
