import { useEffect, useRef } from "react";
import { rainOnGlass } from "./rain-on-glass";
import styles from "./margin-drips.module.css";

export function MarginDrips({ paused }: { paused: boolean }) {
  const margins = useRef<HTMLDivElement>(null);
  const time = useRef(0);
  const refresh = useRef<(() => void) | null>(null);

  useEffect(() => {
    const root = margins.current;
    if (!root) return;
    const panes = Array.from(root.querySelectorAll("canvas"));
    const article = root.closest("main")?.querySelector("article");
    let draw: ReturnType<typeof rainOnGlass>[] = [];
    let visible = !article;
    let frame = 0;
    let last = 0;

    function paint() {
      for (const pane of draw) pane(time.current);
    }
    function tick(now: number) {
      if (now - last >= 1000 / 24) {
        time.current += Math.min(now - last, 90) / 1000;
        last = now;
        paint();
      }
      frame = requestAnimationFrame(tick);
    }
    function update() {
      cancelAnimationFrame(frame);
      if (visible && !document.hidden && root?.dataset.paused === "false") {
        last = performance.now();
        frame = requestAnimationFrame(tick);
      }
    }
    refresh.current = update;
    const resize = new ResizeObserver(() => {
      draw = panes.map((pane, i) => rainOnGlass(pane, i === 1));
      paint();
    });
    panes.forEach(pane => resize.observe(pane));
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    }, { rootMargin: "100px 0px" });
    if (article) observer.observe(article);
    document.addEventListener("visibilitychange", update);
    update();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      document.removeEventListener("visibilitychange", update);
      refresh.current = null;
    };
  }, []);

  useEffect(() => { refresh.current?.(); }, [paused]);

  return (
    <div className={styles.drips} ref={margins} data-paused={paused} aria-hidden="true">
      <canvas />
      <canvas />
    </div>
  );
}
