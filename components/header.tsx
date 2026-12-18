"use client";

import { Bot, ChevronDown, Droplet, GitBranch } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";

import { SiteMark } from "@/components/site-mark";
import { SITE_NAME } from "@/lib/site";
import { hemicycleLayout } from "@/lib/story/hemicycle";
import { cn } from "@/lib/utils";
import styles from "./header.module.css";

const demos = [
  { id: "methods", label: "Methods" },
  { id: "preferences", label: "Preferences" },
  { id: "districts", label: "Districts" },
  { id: "apportionment", label: "Apportionment" },
  { id: "liquid", label: "Liquid" },
  { id: "expressive", label: "Expressive" },
  { id: "capabilities", label: "Capabilities" },
] as const;

type Demo = (typeof demos)[number];

function CurrentMark({ demo }: { demo: Demo["id"] }) {
  switch (demo) {
    case "methods":
      return <span aria-hidden className={styles.prompt}>&gt;&gt;&gt;</span>;
    case "preferences":
      return <Bot aria-hidden size={16} />;
    case "apportionment":
      return (
        <svg aria-hidden width="23" height="13" viewBox="-12 -12 24 14" fill="currentColor">
          {hemicycleLayout(18).slots.map(({ x, y }, i) => (
            <circle key={i} cx={x * 10} cy={-y * 10} r="1.25" />
          ))}
        </svg>
      );
    case "liquid":
      return <Droplet aria-hidden size={15} fill="currentColor" />;
    case "capabilities":
      return <GitBranch aria-hidden size={16} />;
    // Every Districts and Expressive link has its own indicator.
    default:
      return null;
  }
}

function DemoNav({ current }: { current?: Demo }) {
  const [open, setOpen] = React.useState(false);
  const navRef = React.useRef<HTMLElement>(null);
  const toggle = React.useRef<HTMLButtonElement>(null);
  const listId = React.useId();
  const demo = current?.id;
  const link = cn(styles.link, demo === "districts" && "dd-segment");
  const selected = cn(styles.selected, demo === "districts" && "dd-segment-selected");

  React.useEffect(() => {
    if (!open) return;
    function dismiss(event: Event) {
      if (!navRef.current?.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("pointerdown", dismiss);
    document.addEventListener("focusin", dismiss);
    return () => {
      document.removeEventListener("pointerdown", dismiss);
      document.removeEventListener("focusin", dismiss);
    };
  }, [open]);

  return (
    <nav
      ref={navRef}
      aria-label="Demos"
      className={styles.nav}
      onKeyDown={(event) => {
        if (open && event.key === "Escape") {
          setOpen(false);
          toggle.current?.focus();
        }
      }}
    >
      <button
        ref={toggle}
        type="button"
        aria-expanded={open}
        aria-controls={listId}
        className={cn(link, styles.toggle, selected)}
        onClick={() => setOpen(!open)}
      >
        {demo && <CurrentMark demo={demo} />}
        <span className={styles.label}>{current?.label ?? "Demos"}</span>
        <ChevronDown size={16} aria-hidden className={styles.chevron} />
      </button>
      <ul id={listId} className={cn(styles.list, demo === "districts" && "dd-segmented")}>
        {demos.map(({ id, label }) => (
          <li key={id}>
            <Link
              href={`/${id}`}
              aria-current={demo === id ? "page" : undefined}
              className={cn(link, id === demo && selected)}
              onClick={() => setOpen(false)}
            >
              {demo === id && <CurrentMark demo={id} />}
              <span className={styles.label}>{label}</span>
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}

// The demos pin their own controls. This header scrolls away with the cover.
export default function Header() {
  const pathname = usePathname();
  if (pathname === "/") return null;
  const segment = pathname.split("/")[1];
  const current = demos.find(({ id }) => id === segment);
  const demo = current?.id;

  return (
    <header
      className={cn(
        styles.header,
        demo && styles[demo],
        demo === "methods" && "methods-instrument",
        demo === "districts" && "districts-ui",
        demo === "apportionment" && "story"
      )}
      data-story-theme={demo === "apportionment" ? demo : undefined}
      data-cover={pathname === "/liquid" || pathname === "/expressive" || undefined}
    >
      <div className={cn(styles.bar, demo === "methods" && "mi-island")}>
        <div className={styles.inner}>
          <Link href="/" className={styles.brand}>
            <SiteMark className={styles.mark} />
            <span>{SITE_NAME}</span>
          </Link>
          <DemoNav key={pathname} current={current} />
        </div>
      </div>
    </header>
  );
}
