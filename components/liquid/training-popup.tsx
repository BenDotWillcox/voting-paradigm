"use client";

import { useEffect, useLayoutEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ChevronDown, ChevronUp, GraduationCap } from "lucide-react";
import { cn } from "@/lib/utils";
import { useAppWindow } from "./app-window";
import { promptKey, promptLines, promptSpacing } from "./training-copy";
import { useTrainingCard } from "./training-grip";
import { besideSheet, besideTarget, inset } from "./training-position";
import { QuestionFocus } from "./training-spotlight";

type Props = {
  root: HTMLElement;
  target?: HTMLElement | null;
  question?: boolean;
  progress: ReactNode;
  title: string;
  children: ReactNode;
  action?: ReactNode;
  controls?: ReactNode;
};

/** A route can publish several provisional steps before its controls exist.
 * Don't mount an overlay or resize the scroll area during that handoff.
 * Leave a way to exit if the screen takes unusually long to load. */
export function TrainingWait({ root, controls }: Pick<Props, "root" | "controls">) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  if (!slow) return null;
  return createPortal(
    <div className="fixed inset-x-2 top-2 z-[60] mx-auto flex w-fit max-w-[calc(100%-1rem)] flex-wrap items-center justify-center gap-x-3 rounded-lg border border-story-rule bg-story-surface px-3 py-1 text-xs font-semibold text-story-accent shadow-md">
      <span role="status" className="py-2 font-medium text-story-ink">Loading training step…</span>
      {controls}
    </div>, root,
  );
}

/** A non-modal coach card. Keep it still while the reader scrolls and let
 * the page scroll past it. Only quizzes limit focus to the answer area. */
export function TrainingPopup({ root, target, question, progress, title, children, action, controls }: Props) {
  const { card, move, grip, reset } = useTrainingCard();
  const [collapsed, setCollapsed] = useState(false);
  const [scope, setScope] = useState<HTMLDivElement | null>(null);

  useLayoutEffect(() => {
    if (!scope) return;
    const frame = scope;
    const popup = card.current!;
    const dialog = root.hasAttribute("data-training-panel");
    const panel = dialog ? root : root.querySelector<HTMLElement>('[aria-label="Account content"]');
    if (!panel) return;
    const area = panel;
    area.classList.add("liquid-training-scroll");

    // Reviews and previews load their evidence after the sheet opens.
    const evidence = () => dialog
      ? Array.from(area.querySelectorAll<HTMLElement>("[data-training-evidence]")).find((el) => el.getClientRects().length)
      : undefined;
    let review = evidence();

    // A short screen may fit either the wording or the submit button.
    // Start with the question, then reveal the action after the user chooses.
    const ballot = target?.matches("form") ? target : null;
    const wording = ballot?.closest("article")?.querySelector("[data-training-wording]");
    const submit = ballot?.querySelector('button[type="submit"]')?.parentElement;
    const revealAction = () => {
      if (!submit) return;
      const bottom = area.getBoundingClientRect().bottom - inset;
      const dock = getComputedStyle(frame).getPropertyValue("--training-dock");
      const limit = dock ? bottom : Math.min(bottom, popup.getBoundingClientRect().top - inset);
      area.scrollTop += Math.max(0, submit.getBoundingClientRect().bottom - limit);
    };
    ballot?.addEventListener("change", revealAction);

    function place() {
      const box = frame.getBoundingClientRect();
      const size = { width: popup.offsetWidth, height: popup.offsetHeight };
      const room = size.height + inset * 2;
      area.style.setProperty("--training-room", room + "px");
      const viewport = area.getBoundingClientRect();
      const arrangement = getComputedStyle(frame).getPropertyValue("--training-dock");
      const dock = arrangement === "bottom";
      const gutter = (dialog || arrangement === "side") && !dock && besideSheet(box, size, viewport);
      const bottom = box.height - size.height - inset;
      const right = box.width - size.width - inset;
      const centered = (box.width - size.width) / 2;
      if (collapsed) return move(gutter || { left: right, top: bottom });

      const anchor = review ?? (target?.getClientRects().length ? target : null);
      // Leave the whole relevant chart or table row clear, including its label.
      const row = anchor?.closest<HTMLElement>("tr, [data-training-context], li");
      const context = row && row.offsetHeight <= viewport.height - 2 * inset ? row : anchor;
      const sticky = anchor?.closest(".sticky");
      if (!context || ballot || sticky) {
        if (ballot && wording && submit) {
          const top = viewport.top + inset;
          const limit = dock || gutter ? viewport.bottom - inset : box.bottom - room;
          const overflow = submit.getBoundingClientRect().bottom - limit;
          if (overflow > 0) area.scrollTop += Math.max(0, Math.min(overflow, wording.getBoundingClientRect().top - top));
        }
        return move(gutter || { left: dock || sticky ? centered : right, top: bottom });
      }

      const top = viewport.top + inset;
      const footer = review && area.querySelector<HTMLElement>(".sticky:not([hidden])");
      const end = viewport.bottom - inset - (footer?.offsetHeight ?? 0);
      const rect = context.getBoundingClientRect();
      const nearby = !dock && besideTarget(box, size, rect);
      const limit = gutter || nearby || dock ? end : Math.min(end, box.bottom - room - inset);
      // Keep tall quizzes scrollable, preserving the reader's position on a retry.
      if (review && rect.bottom > limit && rect.top > top) {
        area.scrollTop += rect.top - top;
      } else if (rect.top < top || rect.bottom > limit) {
        const spare = limit - top - rect.height;
        if (spare >= 0 || rect.top > top || rect.bottom < limit) {
          area.scrollTop += rect.top - top - Math.max(0, spare) / 2;
        }
      }
      const visible = context.getBoundingClientRect();
      const next = !dock && besideTarget(box, size, visible);
      move(gutter || next || { left: dock ? centered : (viewport.left + viewport.right - size.width) / 2 - box.left, top: bottom });
    }

    place();
    const resize = new ResizeObserver(place);
    resize.observe(frame);
    resize.observe(popup);
    resize.observe(area);
    if (target) resize.observe(target);
    const updates = new MutationObserver(() => {
      const next = evidence();
      if (next === review) return;
      review = next;
      place();
    });
    if (dialog) updates.observe(area, { subtree: true, childList: true });
    // App navigation and chart selection can restore scroll on the first frame.
    const id = requestAnimationFrame(place);
    return () => {
      cancelAnimationFrame(id);
      resize.disconnect();
      updates.disconnect();
      ballot?.removeEventListener("change", revealAction);
      area.classList.remove("liquid-training-scroll");
      area.style.removeProperty("--training-room");
    };
  }, [root, target, collapsed, scope, card, move]);

  return createPortal(
    <div ref={setScope}
      data-training-overlay className="pointer-events-none fixed inset-0 z-[35]">
      {question && target && scope && <QuestionFocus root={root} guide={scope} target={target} />}
      <div ref={card} role="region" aria-label="Training"
        className={cn("liquid-training-pop pointer-events-auto absolute overflow-auto overscroll-contain rounded-xl border border-story-ink/20 bg-story-surface text-sm text-story-ink",
          collapsed ? "w-max max-w-[calc(100%-18px)]" : "w-[min(27rem,calc(100%-18px))]")}>
        <div className="sticky top-0 flex items-center justify-between gap-2 bg-story-ink pl-3 pr-1 text-white">
          <span className="inline-flex items-center gap-1.5 font-mono text-[0.65625rem] font-medium uppercase tracking-[0.035em] text-[var(--ice)] tabular-nums">
            <GraduationCap aria-hidden className="size-4" /> {progress}
          </span>
          <div className="flex items-center">
            {grip}
            <button type="button" aria-label={collapsed ? "Expand training" : "Minimize training"}
              aria-expanded={!collapsed} onClick={() => { reset(); setCollapsed(!collapsed); }}
              className="grid size-8 place-items-center rounded-lg hover:bg-white/15 focus-visible:outline-white">
              {collapsed ? <ChevronUp aria-hidden className="size-4" /> : <ChevronDown aria-hidden className="size-4" />}
            </button>
          </div>
        </div>
        {!collapsed && <div className="@container/prompt px-3.5 pt-2 pb-1.5">
          {/* Keep the last instruction clear of the development badge on phones. */}
          <div aria-live="polite" aria-atomic="true"
            className={process.env.NODE_ENV === "development" && !controls ? "max-sm:@max-[25rem]/prompt:pb-10" : undefined}>
            <h3 className="text-balance font-story-serif text-[1.3125rem] font-medium leading-tight tracking-tight">{title}</h3>
            <div className={cn("mt-1 text-pretty max-sm:text-[0.8125rem] leading-snug text-story-ink-2", promptSpacing)}>{children}</div>
          </div>
          {(controls || action) && <div className="mt-2 flex flex-wrap items-center justify-end gap-x-3 gap-y-0.5 border-t border-story-grid pt-1.5 @max-[22rem]/prompt:flex-col @max-[22rem]/prompt:items-end">
            {action}
            <div className="flex flex-wrap items-center justify-end gap-x-3 text-xs font-semibold text-story-accent @max-[18rem]/prompt:gap-x-1.5 @min-[23rem]/prompt:ml-auto">
              {controls}
            </div>
          </div>}
        </div>}
      </div>
    </div>, root,
  );
}

/** In a comparison sheet the real controls already provide Back and Confirm. */
export function SheetPrompt({ title, children, step }: { title: string; children: ReactNode; step: string }) {
  const { host } = useAppWindow();
  const [panel, setPanel] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => {
    setPanel(host?.querySelector<HTMLElement>('[data-training-panel][data-state="open"]') ?? null);
  }, [host]);
  if (!panel) return null;
  return (
    <TrainingPopup key={promptKey(children)} root={panel} progress={"Training · " + step} title={title}>
      {promptLines(children)}
    </TrainingPopup>
  );
}
