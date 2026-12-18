"use client";

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { useTrainingCard } from "./training-grip";
import { besideSheet, besideTarget, gap, inset } from "./training-position";

/** The guide and the actual answer controls share a keyboard scope. */
function isolate(root: HTMLElement, guide: HTMLElement, control: HTMLElement) {
  const blocked: HTMLElement[] = [];
  for (let node = control; node !== root && root.contains(node); node = node.parentElement!) {
    for (const sibling of Array.from(node.parentElement!.children)) {
      if (sibling instanceof HTMLElement && sibling !== node && sibling !== guide && !sibling.inert) {
        sibling.inert = true;
        blocked.push(sibling);
      }
    }
  }
  return () => blocked.forEach((element) => { element.inert = false; });
}

/** Limit quiz focus to the pop-out and the real chart or voting chain. */
export function QuestionFocus({ root, guide, target }: {
  root: HTMLElement;
  guide: HTMLElement;
  target: HTMLElement;
}) {
  useLayoutEffect(() => {
    const restore = isolate(root, guide, target);
    target.setAttribute("data-training-answer", "");
    if (!target.contains(document.activeElement)) target.querySelector("button")?.focus({ preventScroll: true });
    return () => {
      target.removeAttribute("data-training-answer");
      restore();
    };
  }, [root, guide, target]);
  return null;
}

/** Position within the app frame, even when the real button lives inside a
 * scrollable Radix dialog. Portal into that dialog to share its focus scope. */
export function Spotlight({ root, target, interactive, header, children }: {
  root: HTMLElement;
  target: HTMLElement | null;
  interactive: boolean;
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  const layer = useRef<HTMLDivElement>(null);
  const ring = useRef<HTMLDivElement>(null);
  const { card, grip, move } = useTrainingCard();

  useLayoutEffect(() => {
    const overlay = layer.current!;
    const outline = ring.current!;
    const coach = card.current!;
    const panel = target?.closest<HTMLElement>('[aria-label="Account content"], [role="dialog"], nav');

    const restore = isolate(root, overlay, (interactive && target) || overlay);

    const sheet = root.hasAttribute("data-training-panel") ? root : null;
    let docked = false;
    let side = false;

    function bounds(element: HTMLElement) {
      // Highlight the wording as well as the controls when both can fit.
      const row = element.matches("[data-training=read],[data-training=tax-compare]")
        ? element.closest("li") : null;
      const rect = (row ?? element).getBoundingClientRect();
      const start = element.dataset.training === "options"
        ? element.closest("article")?.querySelector("[data-training-wording]") : null;
      const sibling = element.nextElementSibling;
      const end = element.querySelector("[data-training-end]") ??
        (element.dataset.training && sibling?.getAttribute("data-training-end") === element.dataset.training ? sibling : null);
      const top = start?.getBoundingClientRect().top ?? rect.top;
      const bottom = end?.getBoundingClientRect().bottom ?? rect.bottom;
      // On a short phone the context can push the clickable part out of view.
      if (panel && (row || start || (end && sibling === end)) && bottom - top > panel.clientHeight - 24) {
        return element.getBoundingClientRect();
      }
      return { left: rect.left, right: rect.right, top, bottom };
    }

    function place() {
      const frame = overlay.getBoundingClientRect();
      const size = { width: coach.offsetWidth, height: coach.offsetHeight };
      const center = (frame.width - size.width) / 2;
      if (!target?.isConnected) {
        move({ left: center, top: (frame.height - size.height) / 2 });
        return;
      }
      const rect = bounds(target);
      const padding = 5;
      Object.assign(outline.style, {
        left: (rect.left - frame.left - padding) + "px",
        top: (rect.top - frame.top - padding) + "px",
        width: (rect.right - rect.left + 2 * padding) + "px",
        height: (rect.bottom - rect.top + 2 * padding) + "px",
      });
      const beside = sheet ?? (side ? panel : null);
      const gutter = beside && !docked && besideSheet(frame, size, beside.getBoundingClientRect());
      // Navigation can sit near the bottom of the menu. Keep its link exposed.
      const adjacent = (!docked || !panel || panel.matches("nav")) && besideTarget(frame, size, rect);
      const above = !docked && rect.top - frame.top > frame.bottom - rect.bottom;
      move(gutter || adjacent || { left: center, top: above ? inset : frame.height - size.height - inset });
    }

    function reveal() {
      const frame = overlay.getBoundingClientRect();
      const dock = getComputedStyle(overlay).getPropertyValue("--training-dock");
      docked = !!target && dock === "bottom";
      side = dock === "side";
      coach.style.maxHeight = (docked ? frame.height / 2 : frame.height - inset * 2) + "px";
      if (panel) {
        panel.classList.toggle("liquid-training-scroll", docked || side);
        panel.style.setProperty("--training-room", coach.offsetHeight + inset * 2 + "px");
      }
      if (target && panel && !target.closest(".sticky")) {
        const rect = bounds(target);
        const area = panel.getBoundingClientRect();
        const footer = panel.querySelector<HTMLElement>(".sticky.bottom-0");
        const top = area.top + 12;
        const bottom = area.bottom - (footer?.offsetHeight ?? 0) - 12;
        const beside = Math.max(rect.left - frame.left, frame.right - rect.right);
        // Narrow layouts already reserve room below the scrollable panel.
        const space = gap + inset;
        const need = ((docked || side) && !panel.matches("nav")) || beside >= coach.offsetWidth + space
          ? 0 : coach.offsetHeight + space;
        if (rect.top < top || rect.bottom > bottom ||
            Math.max(rect.top - frame.top, frame.bottom - rect.bottom) < need) {
          // Compare the reachable positions near either end of a scrollable list.
          const height = rect.bottom - rect.top;
          const first = Math.max(top, rect.top + panel.scrollTop - (panel.scrollHeight - panel.clientHeight));
          const last = Math.min(bottom - height, rect.top + panel.scrollTop);
          const above = last - frame.top;
          const below = frame.bottom - first - height;
          const desired = need === 0 ? (first + last) / 2
            : above > below ? last - Math.max(0, above - need) / 2 : first + Math.max(0, below - need) / 2;
          panel.scrollTop += rect.top - Math.max(first, Math.min(last, desired));
        }
      }
      place();
    }

    reveal();
    const control = interactive && target
      ? target.matches("a,button,input") ? target
        : target.querySelector<HTMLElement>("input:checked") ?? target.querySelector<HTMLElement>("button,input")
      : null;
    (control ?? coach.querySelector<HTMLButtonElement>("button:not([data-training-grip])"))?.focus({ preventScroll: true });
    const resize = new ResizeObserver(reveal);
    resize.observe(overlay);
    if (target) resize.observe(target);
    resize.observe(coach);
    root.addEventListener("scroll", place, true);
    root.addEventListener("animationend", reveal);
    // Screen navigation and the comparison sheet also restore scroll on mount.
    const frame = requestAnimationFrame(reveal);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      root.removeEventListener("scroll", place, true);
      root.removeEventListener("animationend", reveal);
      panel?.classList.remove("liquid-training-scroll");
      panel?.style.removeProperty("--training-room");
      restore();
    };
  }, [root, target, interactive, card, move]);

  return createPortal(
    <div ref={layer} data-training-overlay data-summary={!target || undefined} className="pointer-events-none fixed inset-0 z-[60]">
      <div ref={ring} className={target
        ? "liquid-training-focus absolute rounded-lg shadow-[0_0_0_3px_var(--ice),0_0_0_200vmax_rgb(13_16_50/40%)]"
        : "liquid-training-focus absolute inset-0 bg-[#0d1032]/40"} />
      <div ref={card} role="region" aria-label="Training" aria-live="polite"
        className="liquid-training-card pointer-events-auto absolute w-[min(23rem,calc(100%-20px))] overflow-auto overscroll-contain rounded-xl border border-story-axis/50 border-t-4 border-t-liquid-incoming bg-story-surface px-4 pb-2 pt-3 text-sm shadow-xl max-sm:text-[0.8125rem]">
        <div className="flex items-center gap-1 text-story-accent">
          {header}
          <div className="-my-2 sm:-mr-2">{grip}</div>
        </div>
        {children}
      </div>
    </div>,
    root,
  );
}
