"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import {
  Repeat2,
  ArrowLeft,
  ArrowRight,
  Ban,
  Layers,
  Loader2,
  Pencil,
  Trash2,
  UserRound,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";
import {
  MAX_CATEGORY_LENGTH,
  MAX_VIEWER_DELEGATIONS,
} from "@/lib/validations/delegation-schemas";
import { AppSheet } from "./app-window";
import {
  useAccount,
  type DelegationCheck,
  type HeldDelegation,
} from "./account-provider";
import { BacktestPanel, ChangeReview } from "./backtest-panel";
import { CategoryHistory } from "./category-history";
import { CategoryCheck, CategoryScores, SavedCategoryScores, ScoringNotice } from "./category-scores";
import type { CategoryJudgmentsResponse } from "@/types/delegation";
import { otherWordings, suggestCategories } from "./categories";
import { categoryKey, personLabel, personName, type Directory } from "./people";
import { Chain, PersonLine, ProfileButton } from "./person-bits";
import { PersonSearch } from "./person-search";
import { DelegatePicker } from "./record-matches";

function ReviewStatus() {
  return (
    <p role="status" className="sticky top-0 z-10 flex items-center gap-2 rounded-md border bg-background p-3 text-sm">
      <Loader2 className="h-4 w-4 shrink-0 animate-spin" aria-hidden="true" />
      Checking open questions and comparing your categories…
    </p>
  );
}

/** A choice far down a long list should open the next step at its heading.
 * Leave the initial dialog focus and any auto-focused text field alone. */
export function DelegationTitle({ children }: { children: string }) {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const title = heading.current;
    if (!title) return;
    title.closest('[role="dialog"]')?.scrollTo({ top: 0 });
    if (document.activeElement === document.body) title.focus({ preventScroll: true });
  }, [children]);
  return <SheetTitle ref={heading} tabIndex={-1}>{children}</SheetTitle>;
}

function PanelHeader({ children }: { children: React.ReactNode }) {
  return <div className="space-y-1.5 pr-6">{children}</div>;
}

function PanelFooter({
  className,
  children,
}: {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-wrap justify-end gap-2 pt-2", className)}>
      {children}
    </div>
  );
}

/** What the service said about a delegation: nesting, missing judgments, loops. */
export function DelegationNotes({
  held,
  others,
  live,
  saved = false,
}: {
  held: HeldDelegation;
  saved?: boolean;
  /** The viewer's other delegations, to say which broader one this sits inside. */
  others: HeldDelegation[];
  live: boolean;
}) {
  const { directory, scenario } = useAccount();
  // Presets and older saved accounts have no validation response.
  const incoming = scenario.delegations
    .filter((link) => link.delegator === held.delegate && link.delegate === directory.viewer)
    .map((link) => directory.categoryText.get(link.category) ?? link.category);
  const reciprocal = held.chain?.length === 3 || incoming.some(
    (topic) => categoryKey(topic) === categoryKey(held.category)
  );
  const crossTopics = saved && !reciprocal && incoming.length > 0;
  const heldKeys = new Set(others.map((entry) => categoryKey(entry.category)));
  const broader = held.inside
    .map((id) => directory.categoryText.get(id))
    .filter(
      (text): text is string =>
        text !== undefined && heldKeys.has(categoryKey(text)),
    );
  if (!broader.length && held.judged && !reciprocal && !crossTopics && !held.chain && !held.warnings.length)
    return null;
  return (
    <div className="space-y-2 text-sm">
      {crossTopics && (
        <p className="flex items-start gap-2 text-liquid-incoming">
          <Repeat2 className="mt-0.5 size-4 shrink-0" aria-hidden />
          {personName(directory, held.delegate)} chose you for “{incoming.join("”, “")}”.
        </p>
      )}
      {broader.length > 0 && (
        <p className="text-muted-foreground">
          Sits inside “{broader.join("”, “")}”, which you also hand over. When a
          question fits both, this narrower one wins.
        </p>
      )}
      {(reciprocal || held.chain || held.warnings.length > 0) && (
        <div className="space-y-2 rounded-md border border-primary/30 bg-primary/5 p-3">
          <p className="flex items-center gap-2 font-medium">
            <Repeat2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {reciprocal
              ? `${personName(directory, held.delegate)} also chose you for this topic`
              : held.chain ? "This topic leads back to you" : "This route can loop"}
          </p>
          {held.chain && !reciprocal && <Chain directory={directory} chain={held.chain} />}
          <p className="text-muted-foreground">
            {reciprocal
              ? "On a question you hand to each other, one ballot counts for both of you. If you both vote, each of you keeps your own ballot. If neither votes, each person’s district representative steps in."
              : "The first person in the chain who votes decides. If nobody votes, each vote goes to the original voter’s district representative."}
          </p>
          {/* The route preview below checks actual ballots for this pair. */}
          {held.warnings.length > 0 && (saved || !reciprocal) && (
            <div>
              <p className="text-xs font-medium">
                {saved ? "No one in the loop has voted yet" : "Questions that could loop if everyone skips"}
              </p>
              <ul className="list-disc pl-5 text-muted-foreground">
                {held.warnings.map((warning) => (
                  <li key={warning.question_id}>{warning.title}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
      {!held.judged && (
        <p className="rounded-md border border-liquid-warning/35 bg-liquid-warning/5 p-3">
          A missing score stops topic routing for that question, even when another
          category matches. If you skip it, your district representative’s ballot counts.
          {live
            ? " Retry scoring to resume routing."
            : " Choose a topic from the list or remove this delegation to resume routing."}
        </p>
      )}
    </div>
  );
}

function Rejected({
  check,
}: {
  check: Exclude<DelegationCheck, { status: "ok" }>;
}) {
  return (
    <div role="alert" className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm">
      {check.status === "rejected" && (
        <p className="flex items-center gap-2 font-medium">
          <Ban className="h-4 w-4" aria-hidden="true" />
          Check this delegation
        </p>
      )}
      <p className="text-muted-foreground">
        {check.status === "rejected" ? check.reason : check.message}
      </p>
    </div>
  );
}

function CategoryField({
  id,
  value,
  onChange,
  includeAssigned = false,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  includeAssigned?: boolean;
}) {
  const { directory, scenario, delegations } = useAccount();
  const assigned = new Map(delegations.map((held) => [categoryKey(held.category), held.delegate]));
  const typed = categoryKey(value);
  const written = directory.groups.byKey.get(typed);
  const similar = written ? [] : suggestCategories(directory.groups, value);
  const available = scenario.categories
    .filter(({ text }) => !assigned.has(categoryKey(text)))
    .sort((a, b) => a.text.localeCompare(b.text));
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>Decisions about…</Label>
      <Textarea
        id={id}
        autoFocus
        rows={2}
        className="resize-none"
        value={value}
        maxLength={MAX_CATEGORY_LENGTH}
        placeholder={
          scenario.live_judgments
            ? "Search or write a topic, like school lunches"
            : "Try “wages and working conditions”"
        }
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
      {!scenario.live_judgments && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Live scoring is off. Choose a suggestion or a topic from the list to use saved scores.
        </p>
      )}
      <select
        aria-label="Browse topics"
        className="h-10 w-full min-w-0 max-w-full rounded-md border bg-background px-2 text-sm"
        value=""
        onChange={(event) => onChange(event.target.value)}
      >
        <option disabled value="">Browse topics…</option>
        {includeAssigned && delegations.length > 0 && (
          <optgroup label="Your topics">
            {delegations.map(({ category, delegate }) => (
              <option key={category} value={category}>{category} · {personLabel(directory, delegate)}</option>
            ))}
          </optgroup>
        )}
        <optgroup label="Available topics">
          {available.map(({ id, text }) => (
            <option key={id} value={text}>{text}</option>
          ))}
        </optgroup>
      </select>
      {written && written.holders > 0 && (
        <p className="text-xs text-muted-foreground">
          {written.holders} {written.holders === 1 ? "person hands" : "people hand"}{" "}
          this over
          {otherWordings(written, value).length > 0 && (
            <>
              , counting those who write it as “
              {otherWordings(written, value).join("”, “")}”
            </>
          )}
          .
        </p>
      )}
      {similar.length > 0 && (
        <div className="space-y-1">
          <p className="liquid-label">Suggested topics</p>
          <ul className="space-y-1">
            {similar.map(({ group, text }) => (
              <li key={group.id}>
                <button
                  type="button"
                  onClick={() => onChange(text)}
                  className="flex w-full items-baseline justify-between gap-3 rounded-md border border-transparent px-2 py-1.5 text-left text-sm hover:border-border hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{text}</span>
                    {group.wordings.length > 1 && (
                      <span className="block text-xs text-muted-foreground">
                        also “{otherWordings(group, text).join("”, “")}”
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {assigned.has(categoryKey(text)) ? "Your topic" :
                      group.holders ? `${group.holders} ${group.holders === 1 ? "person" : "people"}` : "Saved scores"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Handover({
  directory,
  category,
  delegate,
}: {
  directory: Directory;
  category: string;
  delegate: string;
}) {
  return (
    <div className="liquid-panel space-y-2 p-3">
      <p className="text-sm">
        <span className="text-muted-foreground">Decisions about </span>
        <span className="font-medium">{category}</span>
        <span className="text-muted-foreground"> go to</span>
      </p>
      <PersonLine directory={directory} id={delegate} />
    </div>
  );
}

function PausedTopicNotice({ name }: { name: string }) {
  return (
    <>This saves the new delegate but keeps your topics paused. {name} stays your personal proxy.
      Open votes won’t change until you return to topic delegates.</>
  );
}

// ---------------------------------------------------------------------------
// An existing delegation
// ---------------------------------------------------------------------------

type ManageStep =
  | { name: "view"; review?: CategoryJudgmentsResponse }
  | { name: "checking" }
  | { name: "category"; text: string }
  | { name: "delegate"; text?: string; person?: string }
  | { name: "confirm"; held: HeldDelegation; review: CategoryJudgmentsResponse }
  | { name: "remove"; fromComparison?: boolean }
  | { name: "refused"; text: string; check: Exclude<DelegationCheck, { status: "ok" }> };

function reviewStep(category: string, result: DelegationCheck): ManageStep {
  return result.status === "ok"
    ? { name: "confirm", held: result.held, review: result.review }
    : { name: "refused", text: category, check: result };
}

/** View one of the viewer's delegations, change its delegate or category, or remove it. */
export function ManageDelegationSheet({
  index,
  onClose,
  compare = false,
  fromNew,
  preview,
}: {
  index: number;
  compare?: boolean;
  onClose: () => void;
  /** The new delegation sheet already owns the dialog and the draft to go back to. */
  fromNew?: { candidate?: string; onBack: () => void };
  /** Enter the usual validation and confirmation directly from My Representation. */
  preview?: { person: string; onApplied: () => void };
}) {
  const { scenario, directory, delegations, proxy, check, replace, remove, practice, experiment, preset } =
    useAccount();
  const fieldId = useId();
  const [step, setStep] = useState<ManageStep>(preview ? { name: "checking" } : compare || fromNew
    ? { name: "delegate", person: fromNew?.candidate }
    : { name: "view" });
  const [pending, setPending] = useState(false);
  const [previewSeen, setPreviewSeen] = useState(false);
  const current = delegations[index];
  const previewPerson = preview?.person;
  const category = current?.category;
  useEffect(() => {
    if (!previewPerson || !category) return;
    let active = true;
    void check(category, previewPerson, index).then((result) => {
      if (active) setStep(reviewStep(category, result));
    }).catch(() => {
      if (active) setStep(reviewStep(category, { status: "error", message: "Couldn’t check this change. Please try again." }));
    });
    return () => { active = false; };
  }, [category, check, index, previewPerson]);

  if (!current) return null;
  const others = delegations.filter((_, position) => position !== index);
  const custom = !directory.groups.byKey.has(categoryKey(current.category));
  const duplicate = step.name === "category" && others.find(
    (held) => categoryKey(held.category) === categoryKey(step.text),
  );

  async function review(category: string, delegate: string, allowLive = false) {
    if (!category.trim()) return;
    setPreviewSeen(false);
    setPending(true);
    const result = await check(category, delegate, index, allowLive);
    setPending(false);
    if (result.status === "ok" && category === current.category && delegate === current.delegate) {
      replace(index, result.held);
      setStep({ name: "view", review: result.review });
      return;
    }
    setStep(reviewStep(category, result));
  }

  const training = practice === "delegate" && step.name === "confirm" && !preview &&
    current.category === "all things taxes" && step.held.category === current.category &&
    current.delegate !== step.held.delegate;
  function backFromReview() {
    if (step.name !== "confirm") return;
    if (preview) return onClose();
    if (training && previewSeen) return setPreviewSeen(false);
    const changedCategory = categoryKey(current.category) !== categoryKey(step.held.category);
    if (current.delegate !== step.held.delegate) {
      setStep({ name: "delegate", person: step.held.delegate, text: changedCategory ? step.held.category : undefined });
    } else {
      setStep({ name: "category", text: step.held.category });
    }
  }

  const editor = (
      <fieldset disabled={pending} className="min-w-0 space-y-5">
        {step.name === "checking" && (
          <>
            <PanelHeader>
              <DelegationTitle>Review your delegate</DelegationTitle>
              <SheetDescription>Checking the change for {current.category}.</SheetDescription>
            </PanelHeader>
            <ReviewStatus />
            <Button variant="ghost" onClick={onClose}>Back to preview</Button>
          </>
        )}
        {pending && <ReviewStatus />}
        {step.name === "view" && (
          <>
            <PanelHeader>
              <DelegationTitle>Manage delegation</DelegationTitle>
              <SheetDescription>
                Your own vote always counts first. Otherwise the first person
                in the chain who has cast a ballot decides for you. If nobody votes,
                your district representative can step in.
              </SheetDescription>
            </PanelHeader>
            <div className="space-y-3">
              <div className="liquid-panel flex items-center justify-between gap-3 p-3">
                <div className="min-w-0 text-sm">
                  <p className="text-xs text-muted-foreground">Category</p>
                  <p className="font-medium">{current.category}</p>
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    setStep({ name: "category", text: current.category })
                  }
                >
                  <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                  Edit category
                </Button>
              </div>
              <div className="liquid-panel flex flex-wrap items-center justify-between gap-3 p-3">
                <PersonLine directory={directory} id={current.delegate} />
                <span className="flex shrink-0 items-center gap-1.5">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => setStep({ name: "delegate" })}
                  >
                    <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                    Compare delegates
                  </Button>
                  <ProfileButton directory={directory} id={current.delegate} />
                </span>
              </div>
              <DelegationNotes
                held={current}
                saved
                others={others}
                live={scenario.live_judgments}
              />
              {step.review ? (
                <CategoryScores review={step.review} expanded />
              ) : !current.judged && scenario.live_judgments ? (
                <>
                  <ScoringNotice />
                  <Button variant="outline" size="sm" onClick={() => void review(current.category, current.delegate, true)}>
                    Retry scoring
                  </Button>
                </>
              ) : (
                <SavedCategoryScores
                  category={current.category}
                  held={others.map((held) => held.category)}
                />
              )}
              {custom && (
                <CategoryHistory category={current.category} scope="replay" disabled={pending} />
              )}
            </div>
            <PanelFooter className="justify-start">
              <Button
                variant="ghost"
                className="text-destructive hover:text-destructive"
                onClick={() => setStep({ name: "remove" })}
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove
              </Button>
            </PanelFooter>
          </>
        )}

        {step.name === "category" && (
          <div className="space-y-4">
            <PanelHeader>
              <DelegationTitle>Edit the category</DelegationTitle>
              <SheetDescription>
                {personName(directory, current.delegate)} stays your delegate.
                Change which decisions you hand over.
              </SheetDescription>
            </PanelHeader>
            <CategoryField
              id={fieldId}
              value={step.text}
              onChange={(text) => setStep({ name: "category", text })}
            />
            {duplicate && (
              <p className="text-sm text-liquid-warning" role="alert">
                {personLabel(directory, duplicate.delegate)} already covers this topic.
                Choose a different topic for this delegation.
              </p>
            )}
            <CategoryCheck
              key={categoryKey(step.text)}
              category={step.text}
              held={others.map((held) => held.category)}
              disabled={!!duplicate || !step.text.trim() || categoryKey(step.text) === categoryKey(current.category)}
              backLabel="Back"
              nextLabel="Review change"
              onBack={() => setStep({ name: "view" })}
              onContinue={() => void review(step.text.trim(), current.delegate)}
            />
          </div>
        )}

        {step.name === "delegate" && (
          <DelegatePicker
            category={step.text ?? current.category}
            current={current.delegate}
            initialChoice={step.person}
            pending={pending}
            onReview={(person) => void review(step.text ?? current.category, person)}
            onRemove={step.text ? undefined : () => setStep({ name: "remove", fromComparison: true })}
            onBack={() => step.text ? setStep({ name: "category", text: step.text })
              : fromNew ? fromNew.onBack() : compare ? onClose() : setStep({ name: "view" })}
          />
        )}

        {step.name === "confirm" && (
          <ChangeReview>
            <PanelHeader>
              <DelegationTitle>Confirm the change</DelegationTitle>
              <SheetDescription>
                {proxy ? <PausedTopicNotice name={personName(directory, proxy)} />
                  : "The change applies to open votes. Closed votes stay as they were."}
              </SheetDescription>
            </PanelHeader>
            <div className="@container">
              <div className="grid items-center gap-2 @min-[36rem]:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)]">
                <Handover directory={directory} category={current.category} delegate={current.delegate} />
                <ArrowRight className="mx-auto size-4 rotate-90 text-muted-foreground @min-[36rem]:rotate-0" aria-label="changes to" />
                <Handover directory={directory} category={step.held.category} delegate={step.held.delegate} />
              </div>
            </div>
            <DelegationNotes
              held={step.held}
              others={others}
              live={scenario.live_judgments}
            />
            <BacktestPanel
              before={delegations}
              beforeProxy={proxy}
              afterProxy={proxy}
              exercise={experiment === "silent" && !proxy && !preview && current.delegate === preset?.silent &&
                current.category === "all things taxes" && step.held.category === current.category ? "silent" : undefined}
              training={training ? { previewSeen, next: () => setPreviewSeen(true), back: backFromReview } : undefined}
              after={delegations.map((held, position) =>
                position === index ? step.held : held,
              )}
            />
            <CategoryScores review={step.review} />
            {categoryKey(current.category) !== categoryKey(step.held.category) && (
              <Button variant="outline" type="button" onClick={() => setStep({ name: "delegate", text: step.held.category })}>
                Compare delegates for this wording
              </Button>
            )}
            <PanelFooter className="sticky bottom-0 border-t bg-story-surface py-3">
              <Button variant="ghost" onClick={backFromReview}>
                {preview ? "Back to preview" : "Back"}
              </Button>
              <Button
                data-training={training ? "tax-confirm" : undefined}
                disabled={training && !previewSeen}
                onClick={() => {
                  replace(index, step.held);
                  (preview?.onApplied ?? onClose)();
                }}
              >
                {proxy ? "Save paused delegate" : "Confirm"}
              </Button>
            </PanelFooter>
          </ChangeReview>
        )}

        {step.name === "remove" && (
          <ChangeReview>
            <PanelHeader>
              <DelegationTitle>
                Remove this delegation?
              </DelegationTitle>
              <SheetDescription>
                Another matching category can still take over. If none applies, your district
                representative can cover questions you skip. Your votes and abstentions stay in place.
              </SheetDescription>
            </PanelHeader>
            <Handover
              directory={directory}
              category={current.category}
              delegate={current.delegate}
            />
            <BacktestPanel before={delegations} after={others} />
            <PanelFooter className="sticky bottom-0 border-t bg-story-surface py-3">
              <Button variant="ghost" onClick={() => setStep(step.fromComparison ? { name: "delegate" } : { name: "view" })}>
                Back
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  remove(index);
                  onClose();
                }}
              >
                Remove
              </Button>
            </PanelFooter>
          </ChangeReview>
        )}

        {step.name === "refused" && (
          <div className="space-y-4">
            <PanelHeader>
              <DelegationTitle>
                Couldn’t make this change
              </DelegationTitle>
              <SheetDescription>Your delegation is unchanged.</SheetDescription>
            </PanelHeader>
            <Rejected check={step.check} />
            <PanelFooter>
              <Button
                variant="outline"
                onClick={preview ? onClose : () =>
                  setStep(
                    step.text === current.category
                      ? current.judged || fromNew ? { name: "delegate" } : { name: "view" }
                      : { name: "category", text: step.text },
                  )
                }
              >
                {preview ? "Back to preview" : "Back"}
              </Button>
            </PanelFooter>
          </div>
        )}
      </fieldset>
  );
  if (fromNew) return editor;
  return (
    <AppSheet open onClose={onClose} wide={!!preview || step.name === "delegate" || step.name === "confirm" || step.name === "remove"}>
      {editor}
    </AppSheet>
  );
}

// ---------------------------------------------------------------------------
// A new delegation
// ---------------------------------------------------------------------------

type AddStep =
  | { name: "choice" }
  | { name: "person" | "category"; text: string }
  | { name: "existing"; index: number }
  | { name: "compare"; text: string; person?: string }
  | { name: "confirm"; held: HeldDelegation; review: CategoryJudgmentsResponse }
  | {
      name: "refused";
      delegate: string;
      text: string;
      check: Exclude<DelegationCheck, { status: "ok" }>;
    };

/** Start with a person or a category. Both paths review the same proposed change. */
export function AddDelegateSheet({
  startWith,
  onClose,
}: {
  startWith: "choice" | "category" | "person";
  onClose: () => void;
}) {
  const { scenario, directory, delegations, proxy, check, add } = useAccount();
  const fieldId = useId();
  const [pickedPerson, setPickedPerson] = useState<string>();
  const [step, setStep] = useState<AddStep>(
    startWith === "choice" ? { name: "choice" } : { name: startWith, text: "" },
  );
  const [pending, setPending] = useState(false);

  const full = delegations.length >= MAX_VIEWER_DELEGATIONS;
  const existingIndex = step.name === "category"
    ? delegations.findIndex((held) => categoryKey(held.category) === categoryKey(step.text))
    : -1;
  const existing = delegations[existingIndex];

  function backFromTopic(text: string) {
    if (pickedPerson) setStep({ name: "person", text });
    else if (startWith === "choice") setStep({ name: "choice" });
    else onClose();
  }

  function backToSelection(delegate: string, text: string) {
    setStep({ name: "compare", person: delegate, text });
  }

  async function review(delegate: string, text: string) {
    setPending(true);
    const result = await check(text, delegate);
    setPending(false);
    setStep(
      result.status === "ok"
        ? { name: "confirm", held: result.held, review: result.review }
        : { name: "refused", delegate, text, check: result },
    );
  }

  // Keep the same dialog and opener while reviewing a replacement. Reuse
  // the existing editor so validation, previews and Undo all behave alike.
  if (step.name === "existing") {
    const held = delegations[step.index];
    return (
      <AppSheet open onClose={onClose} wide>
        <ManageDelegationSheet
          index={step.index}
          onClose={onClose}
          fromNew={{
            candidate: pickedPerson === held.delegate ? undefined : pickedPerson,
            onBack: () => setStep({ name: "category", text: held.category }),
          }}
        />
      </AppSheet>
    );
  }

  return (
    <AppSheet open onClose={onClose} wide={step.name === "compare" || step.name === "confirm"}>
      <fieldset disabled={pending} className="min-w-0 space-y-5">
        {pending && <ReviewStatus />}
        {step.name === "choice" ? (
          <>
            <PanelHeader>
              <DelegationTitle>New delegation</DelegationTitle>
              <SheetDescription>
                Choose a topic and someone you trust. You can review the effects before you decide.
              </SheetDescription>
            </PanelHeader>
            <div className="space-y-3">
              {([
                ["category", Layers, "Start with a topic", "See which questions match, then compare delegates."],
                ["person", UserRound, "Start with a person", "Find someone you trust, then choose what they cover."],
              ] as const).map(([name, Icon, title, detail]) => (
                <button
                  key={name}
                  type="button"
                  className="liquid-panel flex w-full items-center gap-3 p-4 text-left text-sm transition-colors hover:border-story-axis hover:bg-accent"
                  onClick={() => { setPickedPerson(undefined); setStep({ name, text: "" }); }}
                >
                  <Icon className="size-5 shrink-0 text-story-accent" aria-hidden />
                  <span className="min-w-0 flex-1">
                    <span className="block font-semibold">{title}</span>
                    <span className="mt-1 block text-muted-foreground">{detail}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-story-accent" aria-hidden />
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            {step.name === "person" && (
              <div className="space-y-4">
                <PanelHeader>
                  {startWith === "choice" && (
                    <button
                      type="button"
                      className="inline-flex min-h-7 items-center gap-1 text-sm text-story-accent hover:underline"
                      onClick={() => setStep({ name: "choice" })}
                    >
                      <ArrowLeft className="size-4" aria-hidden /> Back
                    </button>
                  )}
                  <DelegationTitle>Start with a person</DelegationTitle>
                  <SheetDescription>Find someone you trust. They can live in any district, or outside the city.</SheetDescription>
                </PanelHeader>
                <PersonSearch
                  directory={directory}
                  onPick={(delegate) => {
                    setPickedPerson(delegate);
                    setStep({ name: "category", text: step.text });
                  }}
                />
              </div>
            )}

            {step.name === "compare" && (
              <DelegatePicker
                category={step.text}
                initialChoice={step.person}
                pending={pending}
                onReview={(person) => void review(person, step.text)}
                onBack={() => setStep({ name: "category", text: step.text })}
              />
            )}

            {step.name === "category" && (
              <div className="space-y-4">
                <PanelHeader>
                  <DelegationTitle>
                    {pickedPerson ? "What should they cover?" : "Start with a topic"}
                  </DelegationTitle>
                  <SheetDescription>
                    {pickedPerson
                      ? "Pick one of their topics or choose your own."
                      : "Check which questions match, then compare delegates by their past votes."}
                  </SheetDescription>
                </PanelHeader>
                {pickedPerson && (
                  <div className="liquid-panel p-3">
                    <PersonLine directory={directory} id={pickedPerson} />
                  </div>
                )}
                <CategoryField
                  id={fieldId}
                  value={step.text}
                  includeAssigned
                  onChange={(text) => setStep({ ...step, text })}
                />
                {pickedPerson && !step.text.trim() && (
                  <HandedOver
                    directory={directory}
                    delegate={pickedPerson}
                    onPick={(text, index) => setStep(index >= 0 ? { name: "existing", index } : { ...step, text })}
                  />
                )}
                {existing || full ? (
                  <>
                    <p className="rounded-md border bg-accent/50 p-3 text-sm" role="status">
                      {existing
                        ? `You already delegate this topic to ${personLabel(directory, existing.delegate)}. You can change your delegate here.`
                        : `You’ve reached the limit of ${MAX_VIEWER_DELEGATIONS} topics. Choose an existing topic to change its delegate, or remove one before adding another.`}
                    </p>
                    <PanelFooter>
                      <Button variant="ghost" type="button" onClick={() => backFromTopic(step.text)}>
                        {startWith === "category" ? "Cancel" : "Back"}
                      </Button>
                      {existing && (
                        <Button type="button" className="h-auto max-w-full whitespace-normal py-2"
                          onClick={() => setStep({ name: "existing", index: existingIndex })}>
                          {pickedPerson && pickedPerson !== existing.delegate
                            ? `Compare ${personLabel(directory, pickedPerson)} with ${personLabel(directory, existing.delegate)}`
                            : "Compare delegates"}
                        </Button>
                      )}
                    </PanelFooter>
                  </>
                ) : (
                  <CategoryCheck
                    key={categoryKey(step.text)}
                    category={step.text}
                    held={delegations.map((held) => held.category)}
                    disabled={!step.text.trim()}
                    backLabel={startWith === "category" ? "Cancel" : "Back"}
                    nextLabel="Compare delegates"
                    onBack={() => backFromTopic(step.text)}
                    onContinue={() => setStep({ name: "compare", text: step.text.trim(), person: pickedPerson })}
                  />
                )}
              </div>
            )}

            {step.name === "confirm" && (
              <ChangeReview>
                <PanelHeader>
                  <DelegationTitle>
                    Confirm the delegation
                  </DelegationTitle>
                  <SheetDescription>
                    {proxy ? <PausedTopicNotice name={personName(directory, proxy)} />
                      : "This applies to open votes. You can still vote yourself on any question."}
                  </SheetDescription>
                </PanelHeader>
                <Handover
                  directory={directory}
                  category={step.held.category}
                  delegate={step.held.delegate}
                />
                <DelegationNotes
                  held={step.held}
                  others={delegations}
                  live={scenario.live_judgments}
                />
                <BacktestPanel
                  before={delegations}
                  beforeProxy={proxy}
                  afterProxy={proxy}
                  after={[...delegations, step.held]}
                />
                <CategoryScores review={step.review} />
                <PanelFooter className="sticky bottom-0 border-t bg-story-surface py-3">
                  <Button
                    variant="ghost"
                    disabled={pending}
                    onClick={() => backToSelection(step.held.delegate, step.held.category)}
                  >
                    Back
                  </Button>
                  <Button
                    disabled={pending}
                    onClick={() => {
                      add(step.held);
                      onClose();
                    }}
                  >
                    {proxy ? "Save paused delegate" : "Confirm"}
                  </Button>
                </PanelFooter>
              </ChangeReview>
            )}

            {step.name === "refused" && (
              <div className="space-y-4">
                <PanelHeader>
                  <DelegationTitle>
                    Couldn’t add this delegation
                  </DelegationTitle>
                  <SheetDescription>Nothing was added.</SheetDescription>
                </PanelHeader>
                <Handover
                  directory={directory}
                  category={step.text}
                  delegate={step.delegate}
                />
                <Rejected check={step.check} />
                <PanelFooter>
                  <Button
                    variant="outline"
                    onClick={() => {
                      if (!pickedPerson && step.check.status === "error")
                        setStep({ name: "category", text: step.text });
                      else backToSelection(step.delegate, step.text);
                    }}
                  >
                    Back
                  </Button>
                </PanelFooter>
              </div>
            )}
          </>
        )}
      </fieldset>
    </AppSheet>
  );
}

/** What people already hand a person, as one-click suggestions. */
function HandedOver({
  directory,
  delegate,
  onPick,
}: {
  directory: Directory;
  delegate: string;
  onPick: (text: string, existingIndex: number) => void;
}) {
  const { delegations } = useAccount();
  // What other people already hand this person, wordings of one thing together
  const trusted = directory.groups.all
    .flatMap((group) => {
      const entry = group.trusted.find((item) => item.person === delegate);
      if (!entry) return [];
      const index = delegations.findIndex((held) => categoryKey(held.category) === categoryKey(group.label));
      return [{ text: group.label, count: entry.delegators, index }];
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  if (trusted.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">
        Topics others delegate to {personName(directory, delegate)}
      </p>
      <div className="divide-y rounded-md border px-2">
        {trusted.map(({ text, count, index }) => (
          <button
            key={text}
            type="button"
            onClick={() => onPick(text, index)}
            className="flex w-full items-center justify-between gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-accent"
          >
            <span className="min-w-0">
              {text}
              <span className="ml-1.5 text-xs text-muted-foreground">· {count} {count === 1 ? "person" : "people"}</span>
              {index >= 0 && (
                <span className="block text-xs font-medium text-story-accent">
                  {delegate === delegations[index].delegate
                    ? "Already your delegate · Compare others"
                    : `Compare with your delegate, ${personLabel(directory, delegations[index].delegate)}`}
                </span>
              )}
            </span>
            <ArrowRight className="size-4 shrink-0 text-story-accent" aria-hidden />
          </button>
        ))}
      </div>
    </div>
  );
}
