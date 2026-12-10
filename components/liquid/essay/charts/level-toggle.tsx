"use client";

import * as React from "react";

import { cn } from "@/lib/utils";

/**
 * A row of buttons for choosing one option, used for turnout levels and
 * figure modes. The choice reads as text and as a filled button, never by
 * colour alone.
 */
export function ChoiceRow<T extends string | number>({
  label,
  options,
  value,
  onChange,
  format = String,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (next: T) => void;
  format?: (option: T) => string;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2" role="radiogroup" aria-label={label}>
      <span className="font-story-mono text-[0.6875rem] tracking-[0.12em] text-story-muted uppercase">{label}</span>
      <div className="flex flex-wrap gap-1">
        {options.map((option) => {
          const selected = option === value;
          return (
            <button
              key={String(option)}
              type="button"
              role="radio"
              aria-checked={selected}
              onClick={() => onChange(option)}
              className={cn(
                "rounded-full px-3 py-1 text-[0.8125rem] tabular-nums ring-1 transition-colors",
                selected
                  ? "bg-story-ink text-story-surface ring-story-ink"
                  : "text-story-ink-2 ring-story-grid hover:text-story-ink hover:ring-story-axis"
              )}
            >
              {format(option)}
            </button>
          );
        })}
      </div>
    </div>
  );
}
