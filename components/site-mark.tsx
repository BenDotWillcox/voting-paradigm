import { cn } from "@/lib/utils";

/** Two ballot choices with the first filled in. The header supplies the colors. */
export function SiteMark({ className }: { className?: string }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-7 flex-none place-items-center rounded-lg bg-site-navy text-white",
        className
      )}
    >
      <svg viewBox="0 0 32 32" className="size-full" fill="currentColor">
        <ellipse cx="10.5" cy="12" rx="3.6" ry="2.7" />
        <rect x="16.5" y="11" width="9" height="2" rx="1" opacity="0.9" />
        <ellipse cx="10.5" cy="20" rx="3" ry="2.1" fill="none" stroke="currentColor" strokeWidth="1.4" opacity="0.7" />
        <rect x="16.5" y="19" width="6" height="2" rx="1" opacity="0.55" />
      </svg>
    </span>
  );
}
