"use client";

import * as React from "react";
import { ArrowUpRight, ChevronDown, Droplet } from "lucide-react";

import { AppLink } from "./app-link";
import { MotionButton, SectionLink } from "./liquid-motion";
import styles from "./essay.module.css";

interface ContentsEntry {
  id: string;
  title: string;
}

export function EssayContents({ entries }: { entries: ContentsEntry[] }) {
  const [current, setCurrent] = React.useState(0);
  const list = React.useRef<HTMLOListElement>(null);
  const mobile = React.useRef<HTMLDetailsElement>(null);

  React.useEffect(() => {
    const targets = entries.map(({ id }) => document.getElementById(id));
    function update() {
      const line = window.innerHeight / 3;
      let reached = 0;
      for (const [index, target] of targets.entries()) {
        if (target && target.getBoundingClientRect().top <= line) reached = index;
      }
      setCurrent(reached);
    }

    // The charts acquire their heights after the server HTML arrives.
    const observer = new ResizeObserver(update);
    for (const target of targets) if (target) observer.observe(target);
    update();
    window.addEventListener("scroll", update, { passive: true });
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("scroll", update);
      window.removeEventListener("resize", update);
    };
  }, [entries]);

  React.useEffect(() => {
    // On short screens, scroll just the list. The document stays at the reader's place.
    const menu = list.current;
    const item = menu?.children[current] as HTMLElement | undefined;
    if (!menu || !item || !menu.clientHeight) return;
    const top = item.offsetTop;
    const bottom = top + item.offsetHeight;
    if (top < menu.scrollTop) menu.scrollTop = top;
    if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
  }, [current]);

  const closeMenu = () => {
    if (mobile.current) mobile.current.open = false;
  };
  const app = (
    <AppLink className={styles.contentsApp} onClick={closeMenu}>
      <Droplet aria-hidden size={16} fill="currentColor" />
      Try the app
      <ArrowUpRight aria-hidden size={16} />
    </AppLink>
  );
  const items = entries.map(({ id, title }, index) => (
    <li key={id}>
      <SectionLink
        sectionId={id}
        aria-current={index === current ? "location" : undefined}
        onClick={closeMenu}
      >
        <span aria-hidden>{String(index).padStart(2, "0")}</span>
        {title}
      </SectionLink>
    </li>
  ));

  return (
    <nav className={styles.contents} aria-label="Contents">
      <div className={styles.desktop}>
        <p>Contents</p>
        {app}
        <ol ref={list}>{items}</ol>
      </div>
      <details
        ref={mobile}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.open = false;
            event.currentTarget.querySelector("summary")?.focus();
          }
        }}
        onBlur={(event) => {
          if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
            event.currentTarget.open = false;
          }
        }}
      >
        <summary>
          Contents <span>{entries[current]?.title}</span> <ChevronDown size={16} aria-hidden />
        </summary>
        <div className={styles.menu}>
          {app}
          <ol>{items}</ol>
        </div>
      </details>
      <MotionButton />
    </nav>
  );
}
