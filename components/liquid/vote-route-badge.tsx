"use client";

import { useEffect, useRef, useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { Landmark, Link2 } from "lucide-react";
import { cn } from "@/lib/utils";
import type { DelegationQuestion } from "@/types/delegation";
import { useAccount } from "./account-provider";
import { choiceLabel, type Choice } from "./ballots";
import { useAppWindow } from "./app-window";
import { personName } from "./people";
import { personRole, personTones } from "./person-roles";
import { badgePath, type VoteRoute } from "./votes";

/** The mark is smaller than its 24px button so it never covers the decision. */
export function RouteIcon({ fallback = false }: { fallback?: boolean }) {
  const Icon = fallback ? Landmark : Link2;
  return (
    <span aria-hidden className={cn(
      "inline-flex size-4 items-center justify-center rounded-full text-white ring-1 ring-story-surface",
      fallback ? "bg-[#80502c]" : "bg-[#24599b]",
    )}>
      <Icon className="size-[11px]" strokeWidth={2.4} />
    </span>
  );
}

/** Hover or focus to preview the path. A click or tap pins it. */
function RouteBadge({ path, fallback }: { path: string[]; fallback: boolean }) {
  const { host } = useAppWindow();
  const account = useAccount();
  const { directory } = account;
  const names = path.map((id) => id === directory.viewer ? "You" : personName(directory, id));
  const [mode, setMode] = useState<"preview" | "pinned" | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const preview = () => {
    clearTimeout(timer.current);
    setMode((current) => current ?? "preview");
  };
  const leave = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setMode((current) => current === "preview" ? null : current), 150);
  };
  const title = fallback ? "District representative" : "Delegation chain";
  return (
    <Popover.Root open={mode !== null} onOpenChange={(open) => setMode(open ? "pinned" : null)}>
      <Popover.Trigger
        type="button"
        aria-label={names.join(" → ")}
        className="absolute -right-[11px] -top-[11px] z-[1] inline-flex size-6 cursor-pointer items-center justify-center rounded-full focus-visible:outline-2 focus-visible:outline-offset-1"
        onPointerEnter={(event) => {
          if (event.pointerType === "mouse") preview();
        }}
        onPointerLeave={(event) => {
          if (!event.currentTarget.matches(":focus-visible")) leave();
        }}
        onFocus={(event) => {
          if (event.currentTarget.matches(":focus-visible")) preview();
        }}
        onBlur={() => setMode(null)}
        onClick={(event) => {
          event.preventDefault();
          setMode((current) => current === "pinned" ? null : "pinned");
        }}
      >
        <RouteIcon fallback={fallback} />
      </Popover.Trigger>
      <Popover.Portal container={host}>
        <Popover.Content
          aria-label={title}
          side="top"
          sideOffset={1}
          collisionBoundary={host}
          collisionPadding={8}
          hideWhenDetached
          onOpenAutoFocus={(event) => event.preventDefault()}
          onCloseAutoFocus={(event) => event.preventDefault()}
          onPointerEnter={() => clearTimeout(timer.current)}
          onPointerLeave={leave}
          className="pointer-events-auto z-[60] w-max max-w-[min(32rem,var(--radix-popover-content-available-width))] rounded-lg border border-story-rule bg-story-surface shadow-md"
        >
          <div className="flex max-h-[var(--radix-popover-content-available-height)] flex-wrap items-center justify-center gap-1 overflow-y-auto overscroll-contain p-1.5 text-[0.8125rem] font-medium leading-5">
            {path.map((id, index) => (
              <span key={index} className="inline-flex min-w-0 items-center gap-1">
                {index > 0 && <span className="text-muted-foreground">→</span>}
                <span className={cn("rounded px-1.5 py-0.5 [overflow-wrap:anywhere]", personTones[personRole(id, account)])}>
                  {names[index]}
                </span>
              </span>
            ))}
          </div>
          <Popover.Arrow width={10} height={5} className="fill-story-surface" />
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function VoteDecision({ choice, question, ballot, route }: {
  route?: VoteRoute;
  choice: Choice | null;
  question?: DelegationQuestion;
  compact?: boolean;
  ballot?: boolean;
}) {
  const path = route && badgePath(route);
  const decision = choice?.[0];
  return (
    <span className={cn(
      "relative inline-block max-w-full whitespace-nowrap rounded-md text-[0.8125rem] font-semibold",
      ballot ? "min-h-7 px-2.5 py-1 leading-snug" : "px-2 py-0.5 leading-5",
      !decision && !ballot && "px-1.5 text-xs",
      !decision ? "bg-[#fff1d8] text-liquid-warning" :
      decision === "yes" ? "bg-[#d8f2e6] text-[#0b6144]" : "bg-[#fbe0df] text-[#972f38]",
    )}>
      {ballot && <span className="sr-only">Vote · </span>}
      {choice && decision ? choiceLabel(question, choice) : "Uncast"}
      {path && <RouteBadge path={path} fallback={!!route?.representative} />}
    </span>
  );
}
