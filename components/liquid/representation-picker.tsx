"use client";

import { useState } from "react";
import { ChevronRight, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetDescription } from "@/components/ui/sheet";
import { useAccount } from "./account-provider";
import { AppSheet } from "./app-window";
import { AddDelegateSheet, DelegationTitle, ManageDelegationSheet } from "./delegation-sheets";
import { categoryKey, personLabel } from "./people";
import { PersonAvatar } from "./person-bits";
import { PersonalProxySheet } from "./personal-proxy-sheet";
import { DelegatePicker } from "./record-matches";
import type { PreviewChoice } from "./representation";

export type PickerView =
  | { mode: "proxy" }
  | { mode: "topics"; category?: string }
  | { mode: "apply"; choice: PreviewChoice };

/** A preview is local to the scorecard. Only Apply opens a change review. */
export function RepresentationPicker({ view, onClose, onPreview, onApplied }: {
  view: PickerView;
  onClose: () => void;
  onPreview: (choice: PreviewChoice) => void;
  onApplied: () => void;
}) {
  const { scenario, directory, delegations, proxy } = useAccount();
  const [picked, setPicked] = useState<string>();
  const [adding, setAdding] = useState(false);
  const indexOf = (category: string) => delegations.findIndex((item) => categoryKey(item.category) === categoryKey(category));

  if (view.mode === "apply") {
    const { choice } = view;
    const index = choice.kind === "own" ? indexOf(choice.category) : -1;
    const current = choice.kind === "proxy" ? proxy : delegations[index]?.delegate;
    const { person } = choice;
    if (current === undefined || person === current || person === directory.viewer ||
        person === scenario.viewer_representative || !directory.persons.has(person)) {
      return (
        <AppSheet open onClose={onClose}>
          <DelegationTitle>Preview unavailable</DelegationTitle>
          <SheetDescription className="my-3">This choice is no longer available. Choose another person to compare.</SheetDescription>
          <Button variant="outline" onClick={onClose}>Back to preview</Button>
        </AppSheet>
      );
    }
    const preview = { person, onApplied };
    return choice.kind === "proxy"
      ? <PersonalProxySheet preview={preview} onClose={onClose} />
      : <ManageDelegationSheet index={index} preview={preview} onClose={onClose} />;
  }

  if (adding) return <AddDelegateSheet startWith="category" onClose={onClose} />;

  const topic = view.mode === "topics" ? picked ?? view.category : undefined;
  const saved = topic ? delegations[indexOf(topic)] : undefined;
  return (
    <AppSheet open wide onClose={onClose}>
      {view.mode === "proxy" ? (
        <DelegatePicker category={null} current={proxy} onBack={onClose}
          onPreview={(person) => onPreview({ kind: "proxy", person })} />
      ) : saved ? (
        <DelegatePicker category={saved.category} current={saved.delegate} onBack={picked ? () => setPicked(undefined) : onClose}
          onPreview={(person) => onPreview({ kind: "own", category: saved.category, person })} />
      ) : (
        <div className="space-y-4">
          <div className="space-y-1.5 pr-6">
            <DelegationTitle>Try another topic delegate</DelegationTitle>
            <SheetDescription>
              {delegations.length
                ? "Pick one saved topic to preview a different delegate. All other topics stay the same."
                : "You have no saved topics. Add a topic delegate before trying a different person."}
              {proxy && " Your topics stay paused while you use a personal proxy."}
            </SheetDescription>
          </div>
          {delegations.length ? (
            <ul className="divide-y divide-story-rule rounded-lg border border-story-rule">
              {delegations.map(({ category, delegate }) => (
                <li key={category}>
                  <button type="button" onClick={() => setPicked(category)}
                    className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-story-page">
                    <PersonAvatar directory={directory} id={delegate} />
                    <span className="min-w-0 flex-1">
                      <span className="block font-medium first-letter:uppercase">{category}</span>
                      <span className="block text-sm text-muted-foreground">{personLabel(directory, delegate)}</span>
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-story-accent" aria-hidden />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Button onClick={() => setAdding(true)}><Plus aria-hidden /> Add a topic delegate</Button>
          )}
        </div>
      )}
    </AppSheet>
  );
}
