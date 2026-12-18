"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SheetDescription } from "@/components/ui/sheet";
import { useAccount } from "./account-provider";
import { AppSheet } from "./app-window";
import { BacktestPanel, ChangeReview } from "./backtest-panel";
import { DelegationTitle } from "./delegation-sheets";
import { personName } from "./people";
import { PersonLine, ProfileButton } from "./person-bits";
import { DelegatePicker } from "./record-matches";

/** Pick a person, or review a proposed switch without changing the saved topics. */
export function PersonalProxySheet({
  onClose,
  initialChoice,
  preview,
}: {
  onClose: () => void;
  /** Undefined opens the picker. Null previews returning to topic delegates. */
  initialChoice?: string | null;
  /** My Representation already picked a candidate. Cancel goes back to the preview. */
  preview?: { person: string; onApplied: () => void };
}) {
  const { directory, delegations, proxy, setProxy, experiment } = useAccount();
  const newcomer = experiment === "newcomer" && !preview;
  // With no shared ballots there's no pair of records to compare. Go
  // straight from a name to the actual preview, and back to the list.
  const [candidate, setCandidate] = useState<string | null | undefined>(
    preview?.person ?? (newcomer || initialChoice === null ? initialChoice : undefined)
  );
  const [selection, setSelection] = useState(initialChoice ?? undefined);

  return (
    <AppSheet open wide onClose={onClose}>
      {candidate === undefined ? (
        <DelegatePicker
          category={null}
          current={proxy}
          initialChoice={selection}
          onReview={setCandidate}
          onTopics={proxy ? () => setCandidate(null) : undefined}
          onBack={onClose}
        />
      ) : (
        <ChangeReview>
          <div className="space-y-1.5 pr-6">
            <DelegationTitle>
              {candidate ? "Review your personal proxy" : "Return to topic delegates?"}
            </DelegationTitle>
            <SheetDescription>
              {candidate ? (
                <>
                  {proxy && <>This replaces {personName(directory, proxy)}. </>}
                  Each question you skip goes to your proxy first. Switch back any time to resume your saved topics.
                </>
              ) : delegations.length ? (
                <>Your saved topics will apply again. Your district representative can cover questions with no match.</>
              ) : (
                <>You have no saved topic delegates. Questions you skip will go to your district representative.</>
              )}{" "}
              Direct votes, abstentions and closed results stay unchanged.
            </SheetDescription>
          </div>
          {candidate && (
            <div className="liquid-panel space-y-2 p-3">
              <div className="flex items-center justify-between gap-2">
                <PersonLine directory={directory} id={candidate} />
                <ProfileButton directory={directory} id={candidate} />
              </div>
            </div>
          )}
          {(proxy === null || candidate === null) && (
            <p className="rounded-lg border border-story-rule bg-[var(--ice)]/25 px-3 py-2 text-sm text-story-ink-2">
              <strong className="font-medium text-story-ink">The whole simulated city switches
                to {candidate ? "personal proxies" : "topic delegates"} for open votes.</strong>{" "}
              {candidate && "Everyone’s topic delegations pause. "}This can change whose votes reach you.
            </p>
          )}
          <BacktestPanel
            exercise={newcomer && candidate ? "newcomer" : undefined}
            before={delegations}
            after={delegations}
            beforeProxy={proxy}
            afterProxy={candidate}
          />
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-background py-3">
            <Button variant="ghost" onClick={preview || initialChoice === null ? onClose : () => {
              setSelection(newcomer ? undefined : candidate ?? undefined);
              setCandidate(undefined);
            }}>{preview ? "Back to preview" : "Back"}</Button>
            <Button
              onClick={() => {
                setProxy(candidate);
                (preview?.onApplied ?? onClose)();
              }}
            >
              {candidate ? "Confirm proxy" : delegations.length ? "Use topic delegates" : "Remove proxy"}
            </Button>
          </div>
        </ChangeReview>
      )}
    </AppSheet>
  );
}
