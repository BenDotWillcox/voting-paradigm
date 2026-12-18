"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import * as React from "react";

import { AxisX, AxisY, useElementWidth, useReducedMotion } from "@/components/story/chart";
import type { LiquidCardData } from "@/lib/liquid-home-card";
import { formatLevel, formatValue } from "@/lib/liquid/essay/arrangements";
import { storyMono, storySerif } from "@/lib/story/fonts";
import { cn } from "@/lib/utils";

import { useCanHover, useInView } from "./card-hooks";
import { statusLabel, type ShowcaseDemo } from "./demo-types";
import styles from "./liquid-card.module.css";

/** A small vector detail of the essay's glass and ink, without a WebGL context. */
function Waterline() {
  const bead = React.useId();
  const glass = React.useId();
  return (
    <svg aria-hidden className={styles.water} viewBox="0 0 400 124" preserveAspectRatio="xMaxYMax slice">
      <defs>
        <radialGradient id={bead} cx=".34" cy=".24" r=".8">
          <stop stopColor="white" />
          <stop offset=".21" stopColor="#b5e3ed" />
          <stop offset=".58" stopColor="#d0dcf1" />
          <stop offset=".78" stopColor="#a9a8c2" />
          <stop offset=".91" stopColor="#263058" />
          <stop offset="1" stopColor="#d4f9ff" />
        </radialGradient>
        <linearGradient id={glass} x1=".4" y1="0" x2=".65" y2="1">
          <stop stopColor="#43476f" />
          <stop offset=".13" stopColor="#d0dcf1" />
          <stop offset=".27" stopColor="#fff8ef" />
          <stop offset=".45" stopColor="#b5e3ed" />
          <stop offset=".53" stopColor="white" />
          <stop offset=".68" stopColor="#7fabd2" />
          <stop offset=".87" stopColor="#323866" />
          <stop offset="1" stopColor="#e0faff" />
        </linearGradient>
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth=".5" opacity=".27">
        {Array.from({ length: 8 }, (_, i) => (
          <path key={i} d={`M-20 ${104 + i * 5} C90 ${72 + i * 6} 183 ${171 - i * 6} 290 ${100 + i * 2} S340 ${-8 + i * 8} 440 10`} />
        ))}
      </g>
      <g className={styles.strand} strokeWidth=".65" stroke="#7d8eaf">
        <path fill={`url(#${glass})`} d="M420 53 Q389 55 381 73 C374 90 350 94 337 81
          C322 66 302 86 318 101 C329 111 341 96 351 95 Q376 91 379 110 Q381 126 413 140 Z" />
        <path fill="none" stroke="white" strokeWidth="1.4" d="M319 81 C330 77 325 102 344 94 S383 99 395 75" />
      </g>
      <g fill={`url(#${bead})`}>
        {[[42,101,4], [60,107,2], [193,120,6], [294,99,5], [309,61,3],
          [355,70,7], [365,107,3]].map(([cx, cy, r]) => (
          <circle key={cx} cx={cx} cy={cy} r={r} />
        ))}
      </g>
    </svg>
  );
}

/** The same square, triangle and circle as the essay, repeated in the key. */
function Mark({ index, color }: { index: number; color: string }) {
  return (
    <g fill={color} stroke="var(--story-surface)" strokeWidth={1.75} strokeLinejoin="round">
      {index === 0 ? <rect x={-5} y={-5} width={10} height={10} rx={1.5} />
        : index === 1 ? <path d="M0 -6.5 L6 5 H-6 Z" />
        : <circle r={5.5} />}
    </g>
  );
}

const height = 136;
const y = (value: number) => height * (0.8 - value) / 0.25;

function Agreement({ data, playing }: { data: LiquidCardData; playing: boolean }) {
  const { levels, initial, lines } = data;
  const [step, setStep] = React.useState(initial);
  const [ref, width] = useElementWidth<HTMLDivElement>();
  const span = (width || 350) - 54;
  const last = levels.length - 1;
  // The study includes 45% as well as the deciles. Keep its actual spacing.
  const x = (level: number) => span * (level - levels[0]) / (levels[last] - levels[0]);

  React.useEffect(() => {
    if (!playing) {
      setStep(initial);
      return;
    }
    let current = initial;
    let direction = 1;
    function advance() {
      if (current === last) direction = -1;
      if (current === 0) direction = 1;
      current += direction;
      setStep(current);
      timer = window.setTimeout(advance, current === 0 || current === last ? 2200 : 1200);
    }
    let timer = window.setTimeout(advance, 350);
    return () => window.clearTimeout(timer);
  }, [initial, last, playing]);

  // Keep one stable reading for assistive technology as the cursor moves.
  const summary = lines.map(({ label, values }) => `${label} ${formatValue(values[initial], "percent")}`).join(", ");
  return (
    <figure role="img" aria-label={`Agreement on skipped questions at ${formatLevel(levels[initial])} turnout. ${summary}.`}>
      <figcaption className={styles.caption}>
        <span>Agreement on skipped questions</span>
        <span>{formatLevel(levels[step])} turnout</span>
      </figcaption>
      <div ref={ref}>
        <svg viewBox={`0 0 ${span + 54} ${height + 36}`} className="block w-full" aria-hidden>
          <g transform="translate(36,10)">
            <AxisY width={span} y={y} ticks={[0.6, 0.65, 0.7, 0.75, 0.8]} format={formatLevel} />
            <AxisX y={height} x={x} ticks={[0.1, 0.3, 0.5, 0.7, 0.9]} format={formatLevel} />
            <line y1={height} x2={span} y2={height} stroke="var(--story-axis)" />
            <g className={styles.cursor} style={{ transform: `translateX(${x(levels[step])}px)` }}>
              <rect x={-9} width={18} height={height} rx={9} fill="var(--ice)" opacity=".42" />
              <line y2={height} stroke="var(--story-accent)" strokeDasharray="2 3" />
            </g>
            {lines.map(({ label, color, values }, i) => (
              <g key={label}>
                <polyline points={values.map((v, j) => `${x(levels[j])},${y(v)}`).join(" ")}
                  fill="none" stroke={color} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />
                <g className={styles.cursor} style={{ transform: `translate(${x(levels[step])}px, ${y(values[step])}px)` }}>
                  <Mark index={i} color={color} />
                </g>
              </g>
            ))}
          </g>
        </svg>
      </div>
      <dl className={styles.readings}>
        {lines.map(({ label, color, values }, i) => (
          <div key={label}>
            <dt>
              <svg width="16" height="16" viewBox="-8 -8 16 16" aria-hidden>
                <Mark index={i} color={color} />
              </svg>
              {label}
            </dt>
            <dd>{formatValue(values[step], "percent")}</dd>
          </div>
        ))}
      </dl>
    </figure>
  );
}

export function LiquidCard({ demo, data }: { demo: ShowcaseDemo; data: LiquidCardData }) {
  const reducedMotion = useReducedMotion();
  const canHover = useCanHover();
  const visible = useInView<HTMLAnchorElement>();
  const [hovered, setHovered] = React.useState(false);
  const [focused, setFocused] = React.useState(false);
  const playing = !reducedMotion && (canHover ? hovered || focused : visible.inView);

  const card = (
    <div
      className={cn(
        "story liquid-theme flex h-full flex-col overflow-hidden rounded-xl border border-[var(--story-rule)] transition-shadow hover:shadow-md",
        storySerif.variable, storyMono.variable, styles.card
      )}
      data-playing={playing || undefined}
    >
      <div className={styles.cover}>
        <Waterline />
        <div className="flex items-start justify-between gap-3">
          <h2 className="font-story-serif text-[1.75rem] leading-tight font-medium tracking-[-0.025em]">{demo.title}</h2>
          <span className={styles.status}>{statusLabel[demo.status]}</span>
        </div>
        <p className="mt-1 font-story-serif text-lg leading-snug text-story-ink-2 italic">{demo.tagline}</p>
      </div>
      <div className={cn(styles.body, "flex flex-1 flex-col pt-4 pb-6")}>
        <Agreement data={data} playing={playing} />
        <p className="home-card-description mt-4 text-sm leading-6 text-story-ink-2">{demo.description}</p>
        <ul className="mt-4 flex flex-wrap gap-1.5">
          {demo.showcase.map((tag) => (
            <li key={tag} className="rounded-md border border-[var(--story-rule)] px-2 py-0.5 text-xs text-story-ink-2">{tag}</li>
          ))}
        </ul>
        <div className="home-card-action mt-auto flex items-center gap-1 pt-4 text-sm font-medium text-story-accent">
          Explore the study and app <ArrowRight className="size-4 shrink-0" aria-hidden />
        </div>
      </div>
    </div>
  );

  return demo.href ? (
    <Link
      id="liquid-democracy"
      ref={visible.ref}
      href={demo.href}
      className="block h-full scroll-mt-16 rounded-xl focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-site-blue"
      onPointerEnter={(event) => event.pointerType === "mouse" && setHovered(true)}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
    >
      {card}
    </Link>
  ) : card;
}
