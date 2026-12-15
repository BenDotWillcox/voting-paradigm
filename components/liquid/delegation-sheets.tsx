"use client";

import { useId, useLayoutEffect, useRef, useState } from "react";
import {
  Repeat2,
  ArrowRight,
  Ban,
  Loader2,
  Pencil,
  Trash2,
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
import { BacktestPanel } from "./backtest-panel";
import { CategoryHistory } from "./category-history";
import { CategoryCheck, CategoryScores, SavedCategoryScores, ScoringNotice } from "./category-scores";
import type { CategoryJudgmentsResponse } from "@/types/delegation";
import { otherWordings, suggestCategories } from "./categories";
import { categoryKey, personName, type Directory } from "./people";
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
  const reciprocal = held.chain?.length === 3 || scenario.delegations.some(
    (link) => link.delegator === held.delegate && link.delegate === directory.viewer &&
      directory.categoryText.get(link.category) === held.category
  );
  const heldKeys = new Set(others.map((entry) => categoryKey(entry.category)));
  const broader = held.inside
    .map((id) => directory.categoryText.get(id))
    .filter(
      (text): text is string =>
        text !== undefined && heldKeys.has(categoryKey(text)),
    );
  if (!broader.length && held.judged && !reciprocal && !held.chain && !held.warnings.length)
    return null;
  return (
    <div className="space-y-2 text-sm">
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
            : " Choose a recorded category or remove this delegation to resume routing."}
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
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
}) {
  const { directory, scenario, delegations } = useAccount();
  const assigned = new Set(delegations.map((held) => categoryKey(held.category)));
  const typed = categoryKey(value);
  const written = directory.groups.byKey.get(typed);
  // What other people already write that matches, unless this is exactly it
  const similar = suggestCategories(directory.groups, value).filter(
    (group) => group !== written,
  );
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
            ? "In your own words, broad or narrow"
            : "Try “wages and working conditions”"
        }
        autoComplete="off"
        onChange={(event) => onChange(event.target.value)}
      />
      {!scenario.live_judgments && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          {typed && !scenario.categories.some((entry) => categoryKey(entry.text) === typed)
            ? "Live scoring is off. This wording needs existing scores. Try a suggestion or choose from the list."
            : "Live scoring is off. Pick a recorded category or use the exact wording of a suggestion."}
        </p>
      )}
      <select
        aria-label="Available recorded categories"
        className="h-9 w-full min-w-0 rounded-md border bg-background px-2 text-sm"
        value=""
        onChange={(event) => onChange(event.target.value)}
      >
        <option disabled value="">Choose a recorded category…</option>
        {scenario.categories
          .filter(({ text }) => !assigned.has(categoryKey(text)))
          .sort((a, b) => a.text.localeCompare(b.text))
          .map(({ id, text }) => (
            <option key={id} value={text}>{text}</option>
          ))}
      </select>
      {written && (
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
      {!written && similar.length > 0 && (
        <div className="space-y-1">
          <p className="liquid-label">Others write</p>
          <ul className="space-y-1">
            {similar.map((group) => (
              <li key={group.id}>
                <button
                  type="button"
                  onClick={() => onChange(group.label)}
                  className="flex w-full items-baseline justify-between gap-3 rounded-md border border-transparent px-2 py-1.5 text-left text-sm hover:border-border hover:bg-accent"
                >
                  <span className="min-w-0">
                    <span className="font-medium">{group.label}</span>
                    {group.wordings.length > 1 && (
                      <span className="block text-xs text-muted-foreground">
                        also “{otherWordings(group, group.label).join("”, “")}”
                      </span>
                    )}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">
                    {group.holders} {group.holders === 1 ? "person" : "people"}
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

// ---------------------------------------------------------------------------
// An existing delegation
// ---------------------------------------------------------------------------

type ManageStep =
  | { name: "view"; review?: CategoryJudgmentsResponse }
  | { name: "category"; text: string }
  | { name: "delegate"; text?: string; person?: string }
  | { name: "confirm"; held: HeldDelegation; review: CategoryJudgmentsResponse }
  | { name: "remove"; fromComparison?: boolean }
  | { name: "refused"; text: string; check: Exclude<DelegationCheck, { status: "ok" }> };

/** View one of the viewer's delegations, change its delegate or category, or remove it. */
export function ManageDelegationSheet({
  index,
  onClose,
  compare = false,
}: {
  index: number;
  compare?: boolean;
  onClose: () => void;
}) {
  const { scenario, directory, delegations, check, replace, remove } =
    useAccount();
  const fieldId = useId();
  const [step, setStep] = useState<ManageStep>(compare ? { name: "delegate" } : { name: "view" });
  const [pending, setPending] = useState(false);
  const current = delegations[index];

  if (!current) return null;
  const others = delegations.filter((_, position) => position !== index);
  const custom = !directory.groups.byKey.has(categoryKey(current.category));
  const duplicate = step.name === "category" && others.find(
    (held) => categoryKey(held.category) === categoryKey(step.text),
  );

  async function review(category: string, delegate: string, allowLive = false) {
    if (!category.trim()) return;
    setPending(true);
    const result = await check(category, delegate, index, allowLive);
    setPending(false);
    if (result.status === "ok" && category === current.category && delegate === current.delegate) {
      replace(index, result.held);
      setStep({ name: "view", review: result.review });
      return;
    }
    setStep(
      result.status === "ok"
        ? { name: "confirm", held: result.held, review: result.review }
        : { name: "refused", text: category, check: result },
    );
  }

  return (
    <AppSheet open onClose={onClose} wide={step.name === "delegate" || step.name === "confirm" || step.name === "remove"}>
      <fieldset disabled={pending} className="min-w-0 space-y-5">
        {pending && <ReviewStatus />}
        {step.name === "view" && (
          <>
            <PanelHeader>
              <DelegationTitle>{current.category}</DelegationTitle>
              <SheetDescription>
                Your own vote always counts first. Otherwise the first person
                in the chain who has cast a ballot decides for you. If nobody votes,
                your district representative’s ballot counts.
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
                  Edit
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
                You already hand this category to {personName(directory, duplicate.delegate)}.
                Choose a different wording or change that delegation in the Hub.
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
              : compare ? onClose() : setStep({ name: "view" })}
          />
        )}

        {step.name === "confirm" && (
          <div className="space-y-4">
            <PanelHeader>
              <DelegationTitle>Confirm the change</DelegationTitle>
              <SheetDescription>
                The change applies to open votes. Closed votes stay as they were.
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
              <Button
                variant="ghost"
                onClick={() => {
                  const changedCategory = categoryKey(current.category) !== categoryKey(step.held.category);
                  if (current.delegate !== step.held.delegate) {
                    setStep({ name: "delegate", person: step.held.delegate, text: changedCategory ? step.held.category : undefined });
                  } else {
                    setStep({ name: "category", text: step.held.category });
                  }
                }}
              >
                Back
              </Button>
              <Button
                onClick={() => {
                  replace(index, step.held);
                  onClose();
                }}
              >
                Confirm
              </Button>
            </PanelFooter>
          </div>
        )}

        {step.name === "remove" && (
          <div className="space-y-4">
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
          </div>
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
                onClick={() =>
                  setStep(
                    step.text === current.category
                      ? current.judged ? { name: "delegate" } : { name: "view" }
                      : { name: "category", text: step.text },
                  )
                }
              >
                Back
              </Button>
            </PanelFooter>
          </div>
        )}
      </fieldset>
    </AppSheet>
  );
}

// ---------------------------------------------------------------------------
// A new delegation
// ---------------------------------------------------------------------------

type AddStep =
  | { name: "person"; text: string }
  | { name: "compare"; text: string; person?: string }
  | { name: "category"; delegate?: string; text: string }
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
  startWith: "category" | "person";
  onClose: () => void;
}) {
  const { scenario, directory, delegations, check, add } = useAccount();
  const fieldId = useId();
  const categoryFirst = startWith === "category";
  const [step, setStep] = useState<AddStep>(
    categoryFirst ? { name: "category", text: "" } : { name: "person", text: "" },
  );
  const [pending, setPending] = useState(false);

  const full = delegations.length >= MAX_VIEWER_DELEGATIONS;
  const title = categoryFirst ? "Add a category" : "Add a delegate";
  const existing =
    step.name === "category"
      ? delegations.find((held) => categoryKey(held.category) === categoryKey(step.text))
      : undefined;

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

  return (
    <AppSheet open onClose={onClose} wide={step.name === "compare" || step.name === "confirm"}>
      <fieldset disabled={pending} className="min-w-0 space-y-5">
        {pending && <ReviewStatus />}
        {full ? (
          <>
            <PanelHeader>
              <DelegationTitle>{title}</DelegationTitle>
              <SheetDescription>
                This demo stops at {MAX_VIEWER_DELEGATIONS} delegations. Remove
                one first.
              </SheetDescription>
            </PanelHeader>
            <PanelFooter>
              <Button variant="outline" onClick={onClose}>
                Close
              </Button>
            </PanelFooter>
          </>
        ) : (
          <>
            {step.name === "person" && (
              <div className="space-y-4">
                <PanelHeader>
                  <DelegationTitle>{title}</DelegationTitle>
                  <SheetDescription>Find someone you trust. They can live in any district, or outside the city.</SheetDescription>
                </PanelHeader>
                <PersonSearch
                  directory={directory}
                  onPick={(delegate) => setStep({ name: "category", delegate, text: step.text })}
                />
              </div>
            )}

            {step.name === "compare" && (
              <DelegatePicker
                category={step.text}
                initialChoice={step.person}
                pending={pending}
                onReview={(person) => void review(person, step.text)}
                onBack={() => setStep({ name: "category", text: step.text, delegate: categoryFirst ? undefined : step.person })}
              />
            )}

            {step.name === "category" && (
              <div className="space-y-4">
                <PanelHeader>
                  <DelegationTitle>
                    {categoryFirst ? title : "What do you hand over?"}
                  </DelegationTitle>
                  <SheetDescription>
                    {categoryFirst
                      ? scenario.live_judgments
                        ? "Write a topic or choose a recorded one. See open matches before you choose a delegate."
                        : "Choose which decisions to hand over, then compare delegates by their past votes."
                      : "Choose the kind of decision you trust this person with."}
                  </SheetDescription>
                </PanelHeader>
                {step.delegate && (
                  <div className="liquid-panel p-3">
                    <PersonLine directory={directory} id={step.delegate} />
                  </div>
                )}
                <CategoryField
                  id={fieldId}
                  value={step.text}
                  onChange={(text) => setStep({ ...step, text })}
                />
                {existing && (
                  <p className="text-sm text-liquid-warning" role="alert">
                    You already hand this category to {personName(directory, existing.delegate)}.
                    Choose a different wording or change that delegation in the Hub.
                  </p>
                )}
                {step.delegate && (
                  <HandedOver
                    directory={directory}
                    delegate={step.delegate}
                    onPick={(text) => setStep({ ...step, text })}
                  />
                )}
                <CategoryCheck
                  key={categoryKey(step.text)}
                  category={step.text}
                  held={delegations.map((held) => held.category)}
                  disabled={!!existing || !step.text.trim()}
                  backLabel={categoryFirst ? "Cancel" : "Back"}
                  nextLabel="Compare delegates"
                  onBack={() => categoryFirst ? onClose() : setStep({ name: "person", text: step.text })}
                  onContinue={() => {
                    const text = step.text.trim();
                    setStep({ name: "compare", text, person: step.delegate });
                  }}
                />
              </div>
            )}

            {step.name === "confirm" && (
              <div className="space-y-4">
                <PanelHeader>
                  <DelegationTitle>
                    Confirm the delegation
                  </DelegationTitle>
                  <SheetDescription>
                    This applies to open votes. You can still vote yourself on any question.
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
                    Confirm
                  </Button>
                </PanelFooter>
              </div>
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
                      if (categoryFirst && step.check.status === "error")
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
  onPick: (text: string) => void;
}) {
  // What other people already hand this person, wordings of one thing together
  const trusted = directory.groups.all
    .flatMap((group) => {
      const entry = group.trusted.find((item) => item.person === delegate);
      return entry ? [{ text: group.label, count: entry.delegators }] : [];
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);
  if (trusted.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">
        People already hand {personName(directory, delegate)}
      </p>
      <div className="flex flex-wrap gap-1.5">
        {trusted.map(({ text, count }) => (
          <button
            key={text}
            type="button"
            onClick={() => onPick(text)}
            className="rounded-full border px-2.5 py-1 text-xs hover:bg-accent"
          >
            {text}
            {count > 0 && (
              <span className="ml-1.5 text-muted-foreground">{count}</span>
            )}
          </button>
        ))}
      </div>
    </div>
  );
}
