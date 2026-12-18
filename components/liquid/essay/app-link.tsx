"use client";

import Link from "next/link";
import { useLayoutEffect, type ComponentPropsWithoutRef, type MouseEvent } from "react";

const key = "liquid:essay-position";
type LinkProps = Omit<ComponentPropsWithoutRef<"a">, "href">;
type Position = { block: number; offset: number; y: number; returning?: boolean };

// Record the paragraph or figure at the reading line, even when the link
// is in the sticky contents menu. Earlier charts can change height on return.
function blocks() {
  return Array.from(document.querySelectorAll<HTMLElement>(
    "header#title, article > section[id] > :is(h2, figure, aside, div), " +
    "article > section[id] > div > :is(h3, p, ul, ol, blockquote), article aside [data-app-link]"
  ));
}

function position(link: HTMLAnchorElement): Position {
  const items = blocks();
  // Keep an inline invitation in view if the reader rotates their phone.
  let block = items.indexOf(link);
  if (block < 0) {
    block = 0;
    while (items[block + 1]?.getBoundingClientRect().top <= window.innerHeight / 3) block++;
  }
  const offset = (items[block]?.getBoundingClientRect().top ?? 0) / window.innerHeight;
  return { block, offset, y: window.scrollY };
}

function read(): Position | null {
  try {
    const point = JSON.parse(sessionStorage.getItem(key) ?? "null");
    return Number.isInteger(point?.block) && Number.isFinite(point.offset) && Number.isFinite(point.y) ? point : null;
  } catch { return null; }
}

function write(point: Position | null) {
  try {
    if (point) sessionStorage.setItem(key, JSON.stringify(point));
    else sessionStorage.removeItem(key);
  } catch { /* Both links still work without browser storage. */ }
}

function sameTab(event: MouseEvent<HTMLAnchorElement>) {
  return !event.defaultPrevented && event.button === 0 && !event.altKey && !event.metaKey &&
    !event.ctrlKey && !event.shiftKey && (!event.currentTarget.target || event.currentTarget.target === "_self");
}

export function AppLink({ onClick, ...props }: LinkProps) {
  return (
    <Link {...props} data-app-link href="/liquid/votes" prefetch={false} onClick={(event) => {
      onClick?.(event);
      if (sameTab(event)) write(position(event.currentTarget));
    }} />
  );
}

export function BackToEssay({ onClick, ...props }: LinkProps) {
  return (
    <Link {...props} href="/liquid" scroll={false} onClick={(event) => {
      onClick?.(event);
      const point = read();
      if (point && sameTab(event)) write({ ...point, returning: true });
    }} />
  );
}

/** Only the explicit return link should move the page. Normal visits,
 * deep links to sections and browser history keep their own positions. */
export function RestoreEssayPosition() {
  useLayoutEffect(() => {
    const point = read();
    if (!point?.returning || location.hash) return;
    const anchor = blocks()[point.block];
    const align = () => {
      const top = anchor ? window.scrollY + anchor.getBoundingClientRect().top - point.offset * window.innerHeight : point.y;
      window.scrollTo({ top, behavior: "instant" });
    };
    align();
    const frame = requestAnimationFrame(() => {
      write(null);
      align();
      if (anchor?.hasAttribute("data-app-link")) anchor.focus({ preventScroll: true });
    });

    // Follow charts as they settle, but never pull someone back after
    // they've started reading, scrolling or interacting with a figure.
    const observer = new ResizeObserver(align);
    document.querySelectorAll("header#title, article > section[id]").forEach((item) => observer.observe(item));
    const controller = new AbortController();
    const stop = () => {
      observer.disconnect();
      controller.abort();
    };
    for (const type of ["wheel", "touchstart", "pointerdown", "keydown"]) {
      window.addEventListener(type, stop, { signal: controller.signal, passive: true });
    }
    return () => {
      cancelAnimationFrame(frame);
      stop();
    };
  }, []);
  return null;
}
