"use client";

import { useState } from "react";
import { ArrowRight, ChevronDown, FlaskConical, RotateCcw } from "lucide-react";
import Link from "next/link";
import { cn } from "@/lib/utils";
import type { DelegationPreset, PresetId } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { AppLink } from "./app-link";
import { personName, type Directory } from "./people";

/** What each preset is called, its one line in the menu, and where the story covers it. */
const ABOUT: Record<PresetId, { title: string; line: string; story: string; part: string }> = {
  "delegate-stops-voting": {
    title: "Your delegate stops voting",
    line: "One of your delegates casts nothing on the open papers.",
    story: "/liquid#lost-vote",
    part: "A delegate who does not vote",
  },
  "never-voted": {
    title: "You've never voted",
    line: "No votes from before the switch, so nobody to recommend.",
    story: "/liquid#no-record",
    part: "Nobody to delegate to",
  },
  "loop-back": {
    title: "Your chain loops back to you",
    line: "A question you hand over comes back around to you.",
    story: "/liquid#loops",
    part: "Loops",
  },
};

/** The presets as a list that opens under its button, for the side menu. */
export function PresetMenu({ className }: { className: string }) {
  const { scenario, preset, startPreset } = useAccount();
  const [open, setOpen] = useState(false);
  if (scenario.presets.length === 0) return null;
  return (
    <div>
      <button
        type="button"
        className={className}
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
        title="Start from a state that shows one way delegation breaks"
      >
        <FlaskConical className="h-4 w-4 shrink-0" aria-hidden="true" />
        <span className="flex-1 text-left">Scenarios</span>
        <ChevronDown
          className={cn("h-3.5 w-3.5 transition-transform", open && "rotate-180")}
          aria-hidden="true"
        />
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 pl-3">
          {scenario.presets.map((entry) => (
            <li key={entry.id}>
              <button
                type="button"
                aria-pressed={preset?.id === entry.id}
                className={cn(
                  "w-full rounded-lg px-3 py-1.5 text-left text-xs transition-colors hover:bg-accent",
                  preset?.id === entry.id
                    ? "bg-primary/15 text-foreground"
                    : "text-muted-foreground hover:text-foreground",
                )}
                onClick={() => {
                  startPreset(entry.id);
                  setOpen(false);
                }}
              >
                <span className="block font-medium text-foreground">{ABOUT[entry.id].title}</span>
                <span className="block">{ABOUT[entry.id].line}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The presets as plain items, for the account menu. */
export function PresetItems({ onPick }: { onPick: () => void }) {
  const { scenario, preset, startPreset } = useAccount();
  return (
    <>
      {scenario.presets.map((entry) => (
        <button
          key={entry.id}
          type="button"
          aria-pressed={preset?.id === entry.id}
          className="flex w-full items-center gap-2.5 rounded-lg p-2 text-left text-sm hover:bg-accent"
          onClick={() => {
            startPreset(entry.id);
            onPick();
          }}
        >
          <FlaskConical className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
          {ABOUT[entry.id].title}
        </button>
      ))}
    </>
  );
}

/**
 * The preset in use, what it does, and where the story covers it. Shown
 * above every screen of the app until the demo is reset.
 */
export function PresetBanner() {
  const { scenario, directory, preset, reset } = useAccount();
  if (!preset) return null;
  const about = ABOUT[preset.id];
  return (
    <aside className="liquid-panel mb-6 space-y-2 border-primary/40 p-4 text-sm" aria-label="Scenario">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p>
          <span className="liquid-label mr-2">Scenario</span>
          <span className="font-medium">{about.title}</span>
        </p>
        <button
          type="button"
          onClick={reset}
          className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          Back to the usual start
        </button>
      </div>
      <p className="max-w-prose leading-relaxed text-muted-foreground">
        {explain(preset, directory, scenario.city)}
      </p>
      <p className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {preset.loop && (
          <AppLink
            href={`/liquid/votes/${preset.loop.question_id}`}
            className="inline-flex items-center gap-1 underline underline-offset-4"
          >
            Open “{preset.loop.title}”
            <ArrowRight className="h-3 w-3" aria-hidden="true" />
          </AppLink>
        )}
        <Link href={about.story} className="inline-flex items-center gap-1 underline underline-offset-4">
          In the story: {about.part}
          <ArrowRight className="h-3 w-3" aria-hidden="true" />
        </Link>
      </p>
    </aside>
  );
}

function explain(preset: DelegationPreset, directory: Directory, city: string): React.ReactNode {
  if (preset.id === "delegate-stops-voting" && preset.silent) {
    const name = personName(directory, preset.silent);
    return (
      <>
        {name} has stopped voting. On the open papers, {name} decides {preset.silent_yours} of
        your votes and {preset.silent_others} of other people&apos;s, and casts none of them. Nobody
        else casts them either, so when a paper closes those votes are not counted. Nothing in the
        app warns anyone or passes them on.
      </>
    );
  }
  if (preset.id === "never-voted") {
    return (
      <>
        You did not vote in the years before {city} switched to delegation. Recommendations rank
        people by how often they voted as you did then, so there is nobody to recommend, and you
        start by keeping every category. Your scorecard has no personal proxy for the same reason.
      </>
    );
  }
  if (preset.id === "loop-back" && preset.loop) {
    const { loop, categories, title } = preset.loop;
    const steps = loop.map((person, index) => {
      const next = loop[(index + 1) % loop.length];
      const from = person === directory.viewer ? "You hand" : `${personName(directory, person)} hands`;
      const to = next === directory.viewer ? "you" : personName(directory, next);
      return `${from} “${categories[index]}” to ${to}`;
    });
    return (
      <>
        {steps.join("; ")}. “{title}” fits each of these categories, so it goes around and comes
        back to you.
        The check that refuses a loop looks within one category, so this one was allowed. The loop
        rule then gives everyone on it their own vote: the question is yours to decide.
      </>
    );
  }
  return null;
}
