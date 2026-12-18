"use client";

import * as React from "react";
import { Pause, Play } from "lucide-react";

import { useReducedMotion } from "@/components/story/chart";
import { createGlass, drops, strands } from "./liquid-glass";
import { MarginDrips } from "./margin-drips";
import styles from "./essay.module.css";

const Motion = React.createContext({ paused: false, reduced: false, toggle: () => {} });

export function LiquidMotion({ children }: { children: React.ReactNode }) {
  const [paused, setPaused] = React.useState(false);
  const reduced = useReducedMotion();

  return (
    <Motion.Provider value={{ paused, reduced, toggle: () => setPaused(!paused) }}>
      <MarginDrips paused={paused || reduced} />
      {children}
    </Motion.Provider>
  );
}

type SectionLinkProps = Omit<React.ComponentPropsWithoutRef<"a">, "href"> & { sectionId: string };

export function SectionLink({ sectionId, onClick, ...props }: SectionLinkProps) {
  const { paused, reduced } = React.useContext(Motion);

  function navigate(event: React.MouseEvent<HTMLAnchorElement>) {
    onClick?.(event);
    if (paused || reduced || event.defaultPrevented || event.button !== 0 ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;

    const section = document.getElementById(sectionId);
    if (!section) return;
    event.preventDefault();
    // Keep the anchor URL and Back behavior without jumping ahead of the scroll.
    const { hash } = event.currentTarget;
    if (location.hash !== hash) history.pushState(null, "", hash);
    section.focus({ preventScroll: true });
    section.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return <a {...props} href={`#${sectionId}`} onClick={navigate} />;
}

export function MotionButton() {
  const { paused, reduced, toggle } = React.useContext(Motion);
  const label = paused ? "Play animation" : "Pause animation";
  if (reduced) return null;
  return (
    <button type="button" className={styles.motion} title={label} aria-label={label} onClick={toggle}>
      {paused ? <Play size={15} fill="currentColor" /> : <Pause size={14} fill="currentColor" />}
    </button>
  );
}

// Ink filaments behind the glass, plus a complete vector rendition for
// browsers without graphics acceleration and the first server render.
function Filaments() {
  return (
    <svg viewBox="0 0 1000 700" preserveAspectRatio="none" focusable="false">
      <defs>
        <radialGradient id="bead" cx=".33" cy=".26" r=".79">
          <stop stopColor="white" />
          <stop offset=".18" stopColor="var(--ice)" />
          <stop offset=".57" stopColor="var(--sky)" />
          <stop offset=".81" stopColor="var(--lilac)" />
          <stop offset=".94" stopColor="var(--story-ink)" />
          <stop offset="1" stopColor="var(--ice)" />
        </radialGradient>
      </defs>
      <g fill="none" stroke="currentColor" strokeWidth=".55" opacity=".26">
        {Array.from({ length: 7 }, (_, i) => (
          <path key={i} d={`
            M -60 ${410 + i * 7} C ${165 + i * 7} ${400 - i * 9}, ${25 - i * 9} ${78 + i * 13}, 260 ${80 + i * 4} S 350 9 490 -60
            M -20 ${360 - i * 6} C ${250 - i * 11} 372, ${103 + i * 15} ${633 - i * 11}, ${304 + i * 18} 651 S 345 780 690 726
            M ${610 + i * 16} -15 C 715 ${224 - i * 8}, ${985 - i * 16} 21, 902 320 S 1004 476 1090 ${319 + i * 14}
            M 561 754 Q 610 ${599 + i * 6} 739 ${600 + i * 5} C ${953 + i * 7} 591, ${680 + i * 19} ${411 - i * 16}, 1040 ${340 + i * 13}
          `} />
        ))}
      </g>
      <g fill="url(#bead)">
        {[[186,212,6],[249,44,8],[292,120,4],[163,273,12],[210,531,5],
          [254,603,9],[60,415,6],[142,651,14],[336,593,4],[405,675,7],
          [649,69,6],[786,58,4],[812,296,9],[916,91,7],[865,419,13],
          [931,396,4],[736,552,6],[617,646,11],[652,617,4],[808,652,8]]
          .map(([x,y,r]) => <circle key={x} cx={x} cy={y} r={r} />)}
      </g>
      <g className={styles.fallback}>
        {strands.map(([a,b,r]) => (
          <line key={`${a}-${b}`} x1={drops[a][0]} y1={drops[a][1]} x2={drops[b][0]} y2={drops[b][1]}
            stroke="var(--lilac)" strokeWidth={r * 2} />
        ))}
        {drops.map(([x,y,r]) => <circle key={x} cx={x} cy={y} r={r} fill="url(#bead)" />)}
      </g>
    </svg>
  );
}

/** The account masthead uses a still detail of the essay cover. */
export function TitleArtwork({ still = false }: { still?: boolean }) {
  const canvas = React.useRef<HTMLCanvasElement>(null);
  const { paused, reduced } = React.useContext(Motion);
  const clock = React.useRef(still ? 3 : 0);
  const playing = React.useRef(false);
  const refresh = React.useRef<(() => void) | null>(null);

  React.useEffect(() => {
    const element = canvas.current;
    if (!element) return;
    // The account hides its artwork on narrow screens. Wait for a visible
    // canvas before allocating a WebGL context or compiling the shaders.
    let glass: ReturnType<typeof createGlass> | undefined;

    let frame = 0;
    let last = 0;
    let visible = element.getBoundingClientRect().bottom > 0;
    const draw = () => {
      if (!glass) return;
      const { clientWidth: w, clientHeight: h } = element;
      if (!w || !h) return;
      const ratio = Math.min(Math.max(1.25, window.devicePixelRatio), 2, Math.sqrt(1_900_000 / (w * h)));
      const width = Math.round(w * ratio), height = Math.round(h * ratio);
      if (element.width !== width) element.width = width;
      if (element.height !== height) element.height = height;
      glass.draw(clock.current);
      if (!element.dataset.ready) element.dataset.ready = "true";
    };

    const tick = (now: number) => {
      if (now - last >= 1000 / 30) {
        if (last) clock.current += Math.min(100, now - last) / 1000;
        last = now;
        draw();
      }
      frame = requestAnimationFrame(tick);
    };

    const update = () => {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && glass === undefined) {
        glass = createGlass(element);
      }
      if (!visible || document.hidden || !glass) {
        last = 0;
        return;
      }
      draw();
      if (playing.current) frame = requestAnimationFrame(tick);
      else last = 0;
    };
    refresh.current = update;
    const lost = (event: Event) => {
      event.preventDefault();
      glass = null;
      delete element.dataset.ready;
      update();
    };
    const restored = () => {
      glass = createGlass(element);
      update();
    };
    // Only the cover can run off the top of the page. Use its actual lower
    // edge here, including when a browser is resizing or restoring a hash.
    const onScroll = () => {
      const inView = element.getBoundingClientRect().bottom > 0;
      if (inView === visible) return;
      visible = inView;
      update();
    };
    const resize = new ResizeObserver(() => {
      visible = element.getBoundingClientRect().bottom > 0;
      update();
    });
    resize.observe(element);
    window.addEventListener("scroll", onScroll, { passive: true });
    element.addEventListener("webglcontextlost", lost);
    element.addEventListener("webglcontextrestored", restored);
    document.addEventListener("visibilitychange", update);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("scroll", onScroll);
      resize.disconnect();
      element.removeEventListener("webglcontextlost", lost);
      element.removeEventListener("webglcontextrestored", restored);
      document.removeEventListener("visibilitychange", update);
      refresh.current = null;
      glass?.dispose();
    };
  }, []);

  React.useEffect(() => {
    if (reduced) clock.current = 3;
    playing.current = !still && !reduced && !paused;
    refresh.current?.();
  }, [paused, reduced, still]);

  return (
    <div className={styles.art} aria-hidden>
      <Filaments />
      <canvas ref={canvas} />
    </div>
  );
}
