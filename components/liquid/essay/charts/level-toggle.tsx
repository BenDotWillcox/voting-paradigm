"use client";

import * as React from "react";
import { ChevronDown } from "lucide-react";

import { formatLevel } from "@/lib/liquid/essay/arrangements";
import { cn } from "@/lib/utils";

/** Keep the full list accessible without using several rows of buttons. */
export function FigureSelect<T extends string | number>({
  label, options, value, onChange, format = String, hideLabel = false,
}: {
  label: string;
  hideLabel?: boolean;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  format?: (option: T) => string;
}) {
  return (
    <label className={cn(
      "inline-flex max-w-full min-w-0 flex-wrap items-center gap-x-2 gap-y-1.5 text-[0.8125rem] text-story-muted",
      hideLabel && "w-full"
    )}>
      <span className={hideLabel ? "sr-only" : undefined}>{label}</span>
      {/* A native picker with a wrapping label for long questions and stand-in names. */}
      <span className="relative flex min-w-0 flex-auto items-center justify-between gap-2 rounded-md bg-story-surface px-2 py-1.5 text-sm font-medium text-story-ink ring-1 ring-story-grid hover:ring-story-axis focus-within:ring-2 focus-within:ring-story-ink pointer-coarse:min-h-11">
        <span aria-hidden="true">{format(value)}</span>
        <ChevronDown size={16} aria-hidden="true" className="shrink-0" />
        <select
          aria-label={label}
          className="absolute inset-0 h-full w-full min-w-0 cursor-pointer opacity-0 pointer-coarse:text-base"
          value={String(value)}
          onChange={(event) => onChange(options[event.currentTarget.selectedIndex])}
        >
          {options.map((option) => <option key={option} value={String(option)}>{format(option)}</option>)}
        </select>
      </span>
    </label>
  );
}

export function TurnoutSelect({ levels, value, onChange, label = "Average turnout" }: {
  levels: readonly number[];
  value: number;
  onChange: (next: number) => void;
  label?: string;
}) {
  return <FigureSelect label={label} options={levels} value={value} onChange={onChange} format={formatLevel} />;
}
