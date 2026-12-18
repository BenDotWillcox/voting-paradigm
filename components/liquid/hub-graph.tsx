"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowLeftRight, Minus, Plus, Scan } from "lucide-react";
import { cn } from "@/lib/utils";
import { AppLink as Link } from "./app-link";
import { personLabel, profileHref, type Directory } from "./people";
import { PersonAvatar } from "./person-bits";

export type IncomingEdge = { person: string; category: string };
export type OutgoingEdge = { category: string; delegate: string; flagged?: boolean };
export type HubSelection = { side: "in" | "out"; index: number } | null;

type Props = {
  directory: Directory;
  /** The person at the centre. */
  owner: string;
  /** Categories other people have handed to the owner. */
  incoming: IncomingEdge[];
  /** Categories the owner has handed to other people. */
  outgoing: OutgoingEdge[];
  /** With these, nodes are buttons that select; without, they link to profiles. */
  selected?: HubSelection;
  onSelect?: (selection: HubSelection) => void;
  /** With this, the outgoing side ends in a node for adding a delegation. */
  onAdd?: () => void;
};

// The graph's own coordinates, in pixels at 100% zoom, with the hub at (0, 0).
const NODE_W = 250;
const NODE_H = 56;
const PITCH = 64; // one node and the gap under it
const ROWS = 10; // nodes in a column before the next column starts further out
const COLUMN_GAP = 70;
const HUB_W = 174;
const HUB_H = 168;
const HUB_GAP = 96;
const MARGIN = 40;
const CONTROLS = 52; // height of the frame's bottom strip, in screen pixels

const MIN_ZOOM = 0.05;
const MAX_ZOOM = 1.6;
// How much a node shows depends on how large it is on screen.
const CARD_FROM = 0.6; // category and name
const CHIP_FROM = 0.33; // avatar and name; below this, the avatar alone

type Slot = { x: number; y: number; inner: number };
type View = { x: number; y: number; k: number };

/** Where each node of one side sits: columns of ROWS, stepping away from the hub. */
function slots(count: number, side: "in" | "out"): Slot[] {
  return Array.from({ length: count }, (_, index) => {
    const column = Math.floor(index / ROWS);
    const inColumn = Math.min(ROWS, count - column * ROWS);
    const y = ((index % ROWS) - (inColumn - 1) / 2) * PITCH;
    const near = HUB_W / 2 + HUB_GAP + column * (NODE_W + COLUMN_GAP);
    return side === "out"
      ? { x: near, y, inner: near }
      : { x: -near - NODE_W, y, inner: -near };
  });
}

/** Where each of `count` lines meets the hub's side, spread around its middle. */
function ports(count: number): number[] {
  const spread = Math.min(12, (HUB_H - 48) / Math.max(count, 1));
  return Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * spread);
}

const clamp = (value: number, low: number, high: number) => Math.min(high, Math.max(low, value));

/**
 * A person as the hub of their delegations, on a canvas that can be moved
 * and zoomed. Read left to right: who hands them a category, the person,
 * who they hand categories to. It opens fitted to the whole graph; zoomed
 * in, a node shows its category and delegate, and further out it shrinks to
 * a name and then to a dot, so a graph of any size stays readable. On a
 * narrow screen the same edges run vertically through the owner.
 */
export function HubGraph({
  directory,
  owner,
  incoming,
  outgoing,
  selected = null,
  onSelect,
  onAdd,
}: Props) {
  const inSlots = useMemo(() => slots(incoming.length, "in"), [incoming.length]);
  const outSlots = useMemo(
    () => slots(outgoing.length + (onAdd ? 1 : 0), "out"),
    [outgoing.length, onAdd]
  );
  const inPorts = useMemo(() => ports(inSlots.length), [inSlots.length]);
  const outPorts = useMemo(() => ports(outSlots.length), [outSlots.length]);

  const bounds = useMemo(() => {
    const all = [...inSlots, ...outSlots];
    const left = Math.min(-HUB_W / 2, ...all.map((slot) => slot.x));
    const right = Math.max(HUB_W / 2, ...all.map((slot) => slot.x + NODE_W));
    const reach = Math.max(HUB_H / 2, ...all.map((slot) => Math.abs(slot.y) + NODE_H / 2));
    return { left: left - MARGIN, right: right + MARGIN, top: -reach - MARGIN, bottom: reach + MARGIN };
  }, [inSlots, outSlots]);

  const frame = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [view, setView] = useState<View>({ x: 0, y: 0, k: 1 });
  // Until the reader moves or zooms, the graph keeps itself fitted.
  const touched = useRef(false);

  const fit = useCallback(
    (width: number, fullHeight: number): View => {
      // Keep clear of the strip along the bottom that holds the controls.
      const height = Math.max(fullHeight - CONTROLS, 1);
      const k = clamp(
        Math.min(width / (bounds.right - bounds.left), height / (bounds.bottom - bounds.top)),
        MIN_ZOOM,
        1
      );
      return {
        k,
        x: width / 2 - (k * (bounds.left + bounds.right)) / 2,
        y: height / 2 - (k * (bounds.top + bounds.bottom)) / 2,
      };
    },
    [bounds]
  );

  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    // Measure now as well as on change: an observer's first report can be
    // late, or never come while the page is not being painted.
    setSize({ width: element.clientWidth, height: element.clientHeight });
    const observer = new ResizeObserver(([entry]) => {
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (size.width > 0 && !touched.current) setView(fit(size.width, size.height));
  }, [size, fit]);

  /** Zoom to `k`, keeping the canvas point under (px, py) where it is. */
  const zoomTo = useCallback((k: number, px: number, py: number) => {
    touched.current = true;
    setView((current) => {
      const next = clamp(k, MIN_ZOOM, MAX_ZOOM);
      const ratio = next / current.k;
      return { k: next, x: px - (px - current.x) * ratio, y: py - (py - current.y) * ratio };
    });
  }, []);

  // Ctrl or Cmd with the wheel zooms (a trackpad pinch arrives the same way).
  // A plain wheel is left alone, so the page still scrolls past the graph.
  useEffect(() => {
    const element = frame.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      if (!event.ctrlKey && !event.metaKey) return;
      event.preventDefault();
      const box = element.getBoundingClientRect();
      setView((current) => {
        touched.current = true;
        const next = clamp(current.k * Math.exp(-event.deltaY * 0.01), MIN_ZOOM, MAX_ZOOM);
        const ratio = next / current.k;
        const px = event.clientX - box.left;
        const py = event.clientY - box.top;
        return { k: next, x: px - (px - current.x) * ratio, y: py - (py - current.y) * ratio };
      });
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  // Dragging moves the canvas. A press that travels is a drag, not a click.
  const drag = useRef<{ x: number; y: number; view: View; moved: boolean } | null>(null);
  const dragged = useRef(false);
  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0) return;
    drag.current = { x: event.clientX, y: event.clientY, view, moved: false };
    dragged.current = false;
  };
  const onPointerMove = (event: React.PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (!start.moved && Math.hypot(dx, dy) < 4) return;
    if (!start.moved) {
      start.moved = true;
      dragged.current = true;
      touched.current = true;
      event.currentTarget.setPointerCapture(event.pointerId);
    }
    setView({ k: start.view.k, x: start.view.x + dx, y: start.view.y + dy });
  };
  const onPointerUp = () => {
    drag.current = null;
  };
  /** Wrap a node's action so the click that ends a drag does nothing. */
  const unlessDragged = (action: () => void) => (event: React.MouseEvent) => {
    if (dragged.current) {
      event.preventDefault();
      dragged.current = false;
      return;
    }
    action();
  };

  const level = view.k >= CARD_FROM ? "card" : view.k >= CHIP_FROM ? "chip" : "dot";
  const stroke = 1.5 / view.k;
  const viewerOwns = owner === directory.viewer;
  // The two directions can cover unrelated topics. Connect by person, without
  // implying a vote travelled in a loop or changing which edge opens on click.
  const mutual = useMemo(() => {
    const topics = new Map<string, { in: string[]; out: string[] }>();
    for (const { person, category } of incoming) {
      const pair = topics.get(person) ?? { in: [], out: [] };
      pair.in.push(category);
      topics.set(person, pair);
    }
    for (const { delegate, category } of outgoing) topics.get(delegate)?.out.push(category);
    for (const [person, pair] of topics) if (!pair.out.length) topics.delete(person);
    return topics;
  }, [incoming, outgoing]);
  const [inspecting, setInspecting] = useState<string | null>(null);
  const personAt = (side: "in" | "out", index: number) =>
    side === "in" ? incoming[index]?.person : outgoing[index]?.delegate;
  const highlight = selected ? personAt(selected.side, selected.index) : inspecting;
  const dimmed = (side: "in" | "out", index: number) =>
    !!highlight && personAt(side, index) !== highlight;

  // ---- nodes -------------------------------------------------------------

  const shell = (accent: "in" | "out", flagged: boolean, faded: boolean, active: boolean) =>
    cn(
      "flex h-14 w-full items-center text-left transition-[opacity,border-color,background-color] focus-visible:outline-2 focus-visible:outline-primary",
      level === "dot"
        ? cn("rounded-full", accent === "in" ? "justify-end" : "justify-start")
        : cn(
            "liquid-panel gap-2.5 px-2.5 hover:border-primary hover:bg-accent",
            accent === "in"
              ? "border-r-2 border-r-liquid-incoming"
              : "border-l-2 border-l-liquid-outgoing",
            flagged && "border-l-liquid-warning"
          ),
      faded && "opacity-35",
      active && level !== "dot" && "liquid-node-focus"
    );

  const contents = (person: string, category: string, flagged: boolean, active: boolean, list: boolean, otherSide: string) => {
    if (!list && level === "dot") {
      return (
        <PersonAvatar
          directory={directory}
          id={person}
          size="lg"
          className={cn("h-14 w-14", active && "liquid-node-focus", flagged && "ring-2 ring-liquid-warning")}
        />
      );
    }
    if (!list && level === "chip") {
      return (
        <>
          <PersonAvatar directory={directory} id={person} />
          <span className="min-w-0 flex-1 truncate text-[1.35rem] font-medium leading-none">
            {personLabel(directory, person)}
          </span>
          {otherSide && <ArrowLeftRight className="size-6 shrink-0 text-liquid-incoming" aria-hidden />}
        </>
      );
    }
    return (
      <>
        <PersonAvatar directory={directory} id={person} size="sm" />
        <span className="min-w-0 flex-1">
          <span className="line-clamp-2 text-[0.8125rem] font-medium leading-[1.2] [overflow-wrap:anywhere]">{category}</span>
          <span className="block truncate text-xs text-muted-foreground">
            {personLabel(directory, person)}
          </span>
          {list && otherSide && (
            <span className="mt-1 flex items-start gap-1 text-xs text-liquid-incoming [overflow-wrap:anywhere]">
              <ArrowLeftRight className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              {otherSide}
            </span>
          )}
        </span>
        {!list && otherSide && <ArrowLeftRight className="size-4 shrink-0 text-liquid-incoming" aria-hidden />}
        {flagged && (
          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-liquid-warning" aria-label="needs a look" />
        )}
      </>
    );
  };

  const node = (side: "in" | "out", index: number, list: boolean) => {
    const person = personAt(side, index);
    const category = side === "in" ? incoming[index].category : outgoing[index].category;
    const flagged = side === "out" && Boolean(outgoing[index].flagged);
    const active = selected?.side === side && selected.index === index;
    const pair = mutual.get(person);
    const counterpart = side === "in" ? pair?.out : pair?.in;
    const direction = !viewerOwns ? "In the other direction" : side === "in" ? "You chose them for" : "They chose you for";
    const otherSide = counterpart ? `${direction} “${counterpart.join("”, “")}”` : "";
    const description =
      side === "in"
        ? `${personLabel(directory, person)} hands over ${category}`
        : `${category}, handed to ${personLabel(directory, person)}`;
    const nodeProps = {
      "aria-label": otherSide ? `${description}. ${otherSide}` : description,
      title: [category, personLabel(directory, person), otherSide].filter(Boolean).join(" · "),
      onMouseEnter: () => setInspecting(pair ? person : null),
      onMouseLeave: () => setInspecting(null),
      onFocus: () => setInspecting(pair ? person : null),
      onBlur: () => setInspecting(null),
    };
    const lit = person === highlight;
    // In the list there is no zoom: always the full card.
    const classes = list
      ? cn(
          "liquid-panel flex min-h-14 w-full items-center gap-2.5 px-2.5 py-1.5 text-left text-foreground hover:border-primary hover:bg-accent",
          side === "in"
            ? "border-r-2 border-r-liquid-incoming"
            : "border-l-2 border-l-liquid-outgoing",
          flagged && "border-l-liquid-warning",
          lit && "liquid-node-focus"
        )
      : shell(side, flagged, dimmed(side, index), lit);
    const body = contents(person, category, flagged, lit, list, otherSide);
    const pick = () => onSelect?.(active ? null : { side, index });
    return onSelect ? (
      <button
        type="button"
        {...nodeProps}
        aria-pressed={active}
        className={classes}
        onClick={list ? pick : unlessDragged(pick)}
      >
        {body}
      </button>
    ) : (
      <Link
        href={profileHref(directory, person)}
        {...nodeProps}
        className={classes}
        draggable={false}
        onClick={list ? undefined : unlessDragged(() => undefined)}
      >
        {body}
      </Link>
    );
  };

  const addNode = (list: boolean) =>
    onAdd && (
      <button
        type="button"
        title="New delegation"
        onClick={list ? onAdd : unlessDragged(onAdd)}
        className={cn(
          "flex h-14 items-center gap-2.5 text-primary transition-colors",
          !list && level === "dot"
            ? "w-14 justify-center rounded-full border border-dashed border-primary/60 hover:bg-primary/10"
            : "w-full rounded-lg border border-dashed border-story-accent px-2.5 text-sm font-medium hover:bg-primary/10"
        )}
      >
        <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-dashed border-current">
          <Plus className="h-4 w-4" aria-hidden="true" />
        </span>
        {(list || level !== "dot") && (
          <span className={cn(!list && level === "chip" && "text-[1.35rem] leading-none")}>
            New delegation
          </span>
        )}
      </button>
    );

  const branch = "relative pl-4 before:absolute before:top-1/2 before:left-0 before:w-4 before:border-t before:border-current/50";
  const control =
    "flex h-8 min-w-8 items-center justify-center rounded-md px-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";

  return (
    <>
      {/* Wide screens: the canvas */}
      <div
        ref={frame}
        className="liquid-panel liquid-dots relative hidden h-[clamp(18rem,calc(100cqh-7rem),43.75rem)] cursor-grab touch-none select-none overflow-hidden active:cursor-grabbing lg:block"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <div
          className="absolute left-0 top-0 origin-top-left will-change-transform"
          style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}
        >
          <svg className="absolute left-0 top-0 overflow-visible" width="1" height="1" aria-hidden="true">
            {inSlots.map((slot, index) => {
              const d = `M ${slot.inner} ${slot.y} C ${slot.inner + HUB_GAP / 2} ${slot.y}, ${-HUB_W / 2 - HUB_GAP / 2} ${inPorts[index]}, ${-HUB_W / 2} ${inPorts[index]}`;
              return (
                <g key={`in-${index}`} opacity={dimmed("in", index) ? 0.15 : 1} fill="none">
                  <path d={d} stroke="var(--lq-incoming)" strokeOpacity={level === "card" ? 0.35 : 0.6} strokeWidth={stroke} />
                  {level === "card" && (
                    <path d={d} className="liquid-flow" stroke="var(--lq-incoming)" strokeWidth={stroke} />
                  )}
                </g>
              );
            })}
            {outSlots.map((slot, index) => {
              const d = `M ${HUB_W / 2} ${outPorts[index]} C ${HUB_W / 2 + HUB_GAP / 2} ${outPorts[index]}, ${slot.inner - HUB_GAP / 2} ${slot.y}, ${slot.inner} ${slot.y}`;
              const adding = index >= outgoing.length;
              const faded = adding ? !!highlight : dimmed("out", index);
              return (
                <g key={`out-${index}`} opacity={faded ? 0.15 : adding ? 0.5 : 1} fill="none">
                  <path
                    d={d}
                    stroke="var(--lq-outgoing)"
                    strokeOpacity={level === "card" ? 0.35 : 0.6}
                    strokeWidth={stroke}
                    strokeDasharray={adding ? `${3 / view.k} ${5 / view.k}` : undefined}
                  />
                  {level === "card" && !adding && (
                    <path d={d} className="liquid-flow" stroke="var(--lq-outgoing)" strokeWidth={stroke} />
                  )}
                </g>
              );
            })}
          </svg>

          {incoming.map((edge, index) => (
            <div
              key={`${edge.person}-${edge.category}`}
              className="absolute"
              style={{ left: inSlots[index].x, top: inSlots[index].y - NODE_H / 2, width: NODE_W }}
            >
              {node("in", index, false)}
            </div>
          ))}

          <div
            className="absolute"
            style={{ left: -HUB_W / 2, top: -HUB_H / 2, width: HUB_W, height: HUB_H }}
          >
            {level === "card" ? (
              <div className="liquid-panel liquid-node-focus flex h-full flex-col items-center justify-center gap-1.5 px-2 text-center">
                <PersonAvatar directory={directory} id={owner} size="lg" />
                <span className="max-w-full truncate text-sm font-semibold">
                  {personLabel(directory, owner)}
                </span>
                <span className="flex gap-3 font-mono text-[0.65rem]">
                  <span className="text-liquid-incoming">IN {incoming.length}</span>
                  <span className="text-liquid-outgoing">OUT {outgoing.length}</span>
                </span>
              </div>
            ) : (
              <div className="flex h-full items-center justify-center" title={personLabel(directory, owner)}>
                <PersonAvatar
                  directory={directory}
                  id={owner}
                  size="lg"
                  className="liquid-node-focus h-36 w-36 text-5xl"
                />
              </div>
            )}
          </div>

          {outgoing.map((edge, index) => (
            <div
              key={`${edge.category}-${edge.delegate}`}
              className="absolute"
              style={{ left: outSlots[index].x, top: outSlots[index].y - NODE_H / 2, width: NODE_W }}
            >
              {node("out", index, false)}
            </div>
          ))}
          {onAdd && (
            <div
              className="absolute"
              style={{
                left: outSlots[outgoing.length].x,
                top: outSlots[outgoing.length].y - NODE_H / 2,
                width: NODE_W,
              }}
            >
              {addNode(false)}
            </div>
          )}
        </div>

        {/* Fixed to the frame, not the canvas */}
        <p className="liquid-label pointer-events-none absolute left-4 top-3">
          <span className="text-liquid-incoming">●</span> Handed to {viewerOwns ? "you" : "them"} ·{" "}
          {incoming.length}
        </p>
        {mutual.size > 0 && (
          <p className="pointer-events-none absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-story-surface/90 px-2 text-xs font-medium text-liquid-incoming">
            <ArrowLeftRight className="size-3.5" aria-hidden /> Both directions
          </p>
        )}
        <p className="liquid-label pointer-events-none absolute right-4 top-3">
          <span className="text-liquid-outgoing">●</span> {viewerOwns ? "You hand" : "They hand"}{" "}
          over · {outgoing.length}
        </p>
        <p className="liquid-label pointer-events-none absolute bottom-4 left-4 !normal-case !tracking-normal">
          Drag to move · Ctrl + scroll to zoom
        </p>
        <div
          className="absolute bottom-3 right-3 flex items-center gap-0.5 rounded-lg border bg-popover/90 p-1 shadow-sm"
          onPointerDown={(event) => event.stopPropagation()}
        >
          <button
            type="button"
            className={control}
            aria-label="Zoom out"
            onClick={() => zoomTo(view.k / 1.25, size.width / 2, size.height / 2)}
          >
            <Minus className="h-4 w-4" aria-hidden="true" />
          </button>
          <button
            type="button"
            className={cn(control, "w-14 font-mono tabular-nums")}
            aria-label={`Zoom ${Math.round(view.k * 100)} percent; set to 100 percent`}
            title="Set to 100%"
            onClick={() => zoomTo(1, size.width / 2, size.height / 2)}
          >
            {Math.round(view.k * 100)}%
          </button>
          <button
            type="button"
            className={control}
            aria-label="Zoom in"
            onClick={() => zoomTo(view.k * 1.25, size.width / 2, size.height / 2)}
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
          </button>
          <span className="mx-1 h-5 w-px bg-border" aria-hidden="true" />
          <button
            type="button"
            className={cn(control, "gap-1.5")}
            title="Center the graph and fit all of it"
            onClick={() => {
              touched.current = false;
              setView(fit(size.width, size.height));
            }}
          >
            <Scan className="h-4 w-4" aria-hidden="true" />
            Center
          </button>
        </div>
      </div>

      {/* Narrow screens keep the full-size interactive cards on a vertical path. */}
      <div className="liquid-panel liquid-dots p-3 lg:hidden">
        <p className="liquid-label pb-3">
          <span className="text-liquid-incoming">●</span> Handed to {viewerOwns ? "you" : "them"} · {incoming.length}
        </p>
        <ul className="ml-4 space-y-2 border-l border-liquid-incoming/50 pb-3 text-liquid-incoming">
          {incoming.length === 0 && <li className={cn(branch, "text-sm")}>Nobody yet</li>}
          {incoming.map((edge, index) => (
            <li key={`${edge.person}-${edge.category}`} className={branch}>
              {node("in", index, true)}
            </li>
          ))}
        </ul>
        <div className="flex items-center gap-3">
          <PersonAvatar directory={directory} id={owner} className="size-8" />
          <span className="font-medium">{personLabel(directory, owner)}</span>
        </div>
        <div className="ml-4 border-l border-liquid-outgoing/50">
          <p className="liquid-label p-3">
            <span className="text-liquid-outgoing">●</span> {viewerOwns ? "You hand" : "They hand"} over · {outgoing.length}
          </p>
          <ul className="space-y-2 text-liquid-outgoing">
            {outgoing.map((edge, index) => (
              <li key={`${edge.category}-${edge.delegate}`} className={branch}>
                {node("out", index, true)}
              </li>
            ))}
            {onAdd && <li className={branch}>{addNode(true)}</li>}
          </ul>
        </div>
      </div>
    </>
  );
}
