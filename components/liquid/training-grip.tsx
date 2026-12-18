"use client";

import { useCallback, useRef } from "react";
import { GripHorizontal } from "lucide-react";
import { constrain, inset } from "./training-position";

type Point = { left: number; top: number };

/** Keep manual placement independent of scroll, remeasurement and React
 * renders. A new step or window size starts with automatic placement. */
export function useTrainingCard() {
  const card = useRef<HTMLDivElement>(null);
  const automatic = useRef<Point>({ left: 0, top: 0 });
  const pinned = useRef<{ point: Point; width: number; height: number } | null>(null);
  const drag = useRef<{ id: number; x: number; y: number; start: Point; moved: boolean } | null>(null);

  const move = useCallback((point: Point, manual = false) => {
    const el = card.current!;
    const frame = el.parentElement!;
    const width = frame.clientWidth;
    const height = frame.clientHeight;
    if (manual) pinned.current = { point, width, height };
    else automatic.current = point;
    const pin = pinned.current;
    if (pin && (pin.width !== width || pin.height !== height)) pinned.current = null;
    const next = constrain({ width, height }, { width: el.offsetWidth, height: el.offsetHeight },
      pinned.current?.point ?? point);
    el.style.left = Math.round(next.left) + "px";
    el.style.top = Math.round(next.top) + "px";
  }, []);

  const reset = useCallback(() => {
    pinned.current = null;
    move(automatic.current);
  }, [move]);

  const grip = (
    <button type="button" data-training-grip aria-label="Move training card"
      title="Drag to move, click to switch sides, or use arrow keys. Home resets."
      className="h-8 w-10 shrink-0 touch-none cursor-grab select-none place-items-center rounded-md hover:bg-current/10 active:cursor-grabbing focus-visible:outline-current"
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return;
        const el = card.current!;
        event.currentTarget.setPointerCapture(event.pointerId);
        drag.current = { id: event.pointerId, x: event.clientX, y: event.clientY,
          start: { left: el.offsetLeft, top: el.offsetTop }, moved: false };
      }}
      onPointerMove={(event) => {
        const last = drag.current;
        if (!last || last.id !== event.pointerId || !event.currentTarget.hasPointerCapture(last.id)) return;
        const dx = event.clientX - last.x;
        const dy = event.clientY - last.y;
        if (!last.moved && Math.hypot(dx, dy) < 4) return;
        last.moved = true;
        move({ left: last.start.left + dx, top: last.start.top + dy }, true);
      }}
      onPointerCancel={() => { drag.current = null; }}
      onClick={(event) => {
        if (event.detail && drag.current?.moved) return;
        const el = card.current!;
        const room = el.parentElement!.clientWidth - el.offsetWidth;
        move({ left: el.offsetLeft > room / 2 ? inset : room - inset, top: el.offsetTop }, true);
      }}
      onKeyDown={(event) => {
        const el = card.current!;
        const step = event.shiftKey ? 64 : 16;
        const { offsetLeft: left, offsetTop: top } = el;
        switch (event.key) {
          case "Home": reset(); break;
          case "ArrowUp": move({ left, top: top - step }, true); break;
          case "ArrowDown": move({ left, top: top + step }, true); break;
          case "ArrowLeft": move({ left: left - step, top }, true); break;
          case "ArrowRight": move({ left: left + step, top }, true); break;
          default: return;
        }
        event.preventDefault();
      }}>
      <GripHorizontal className="size-5" aria-hidden />
    </button>
  );
  return { card, move, grip, reset };
}
