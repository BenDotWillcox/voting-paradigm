"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { SheetDescription } from "@/components/ui/sheet";
import { useAccount } from "./account-provider";
import { AppSheet } from "./app-window";
import { BacktestPanel } from "./backtest-panel";
import { DelegationTitle } from "./delegation-sheets";
import { personName } from "./people";
import { PersonLine, ProfileButton } from "./person-bits";
import { DelegatePicker } from "./record-matches";

/** Pick a person, or review a proposed switch without changing the saved topics. */
export function PersonalProxySheet({
  onClose,
  initialChoice,
}: {
  onClose: () => void;
  /** Undefined opens the picker. Null previews returning to topic delegates. */
  initialChoice?: string | null;
}) {
  const { directory, delegations, proxy, setProxy } = useAccount();
  const [candidate, setCandidate] = useState<string | null | undefined>(initialChoice === null ? null : undefined);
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
        <div className="space-y-4">
          <div className="space-y-1.5 pr-6">
            <DelegationTitle>
              {candidate ? "Review your personal proxy" : "Return to topic delegates?"}
            </DelegationTitle>
            <SheetDescription>
              {candidate ? (
                <>
                  {proxy && <>This replaces {personName(directory, proxy)}. </>}
                  Your proxy covers every question you skip. Your saved topics stay paused until you switch back.
                </>
              ) : delegations.length ? (
                <>Your saved topics will apply again. If none match, your district representative’s ballot counts for you.</>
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
            <p className="text-sm text-muted-foreground">
              For open votes, the whole city switches to {candidate ? "proxy chains" : "topic delegates"}.
              This can change whose votes reach you.
            </p>
          )}
          <BacktestPanel
            before={delegations}
            after={delegations}
            beforeProxy={proxy}
            afterProxy={candidate}
          />
          <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-background py-3">
            <Button variant="ghost" onClick={() => {
              setSelection(candidate ?? undefined);
              setCandidate(undefined);
            }}>Back</Button>
            <Button
              onClick={() => {
                setProxy(candidate);
                onClose();
              }}
            >
              {candidate ? "Confirm proxy" : "Use topic delegates"}
            </Button>
          </div>
        </div>
      )}
    </AppSheet>
  );
}
