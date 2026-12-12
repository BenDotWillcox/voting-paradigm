import styles from "./margin-drips.module.css";

// Position in the margin, relative size, period, head start, tint.
const streams = [
  [[24, 1, 22, 7, "ice"], [70, 0.62, 29, 23, "lilac"], [48, 0.34, 18, 1, "sky"]],
  [[76, 0.65, 25, 2, "sand"], [35, 0.9, 32, 17, "sky"], [58, 0.39, 19, 12, "ice"]],
] as const;

export function MarginDrips({ paused }: { paused: boolean }) {
  return (
    <div className={styles.drips} data-paused={paused} aria-hidden="true">
      {streams.map((edge, side) => (
        <div key={side} className={styles.edge}>
          {edge.map(([x, size, period, phase, tint]) => (
            <div
              key={x}
              className={styles.stream}
              style={{
                left: `${x}%`,
                fontSize: `${size}em`,
                color: `var(--${tint})`,
                animationDuration: `${period}s`,
                animationDelay: `-${phase}s`,
              }}
            >
              <div className={styles.fall}>
                <svg viewBox="0 0 32 300" fill="currentColor">
                  <path d="M16 0 C25 74 6 137 16 207 C20 237 10 271 16 285 Q18 293 21 299 H11 C17 286 12 275 13 261 C18 219 9 180 14 145 Q21 72 16 0Z" />
                </svg>
                <span className={styles.bead} />
              </div>
              <span className={styles.bead} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}
