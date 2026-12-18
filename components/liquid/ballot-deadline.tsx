import { Clock } from "lucide-react";
import { cn } from "@/lib/utils";

/** Open ballots use the exact number of days left, even for longer votes. */
export function BallotDeadline({ days }: { days: number }) {
  return (
    <span className={cn(
      "inline-flex shrink-0 items-center gap-1.5 text-sm font-bold tabular-nums",
      days <= 1 ? "text-destructive" : days <= 3 ? "text-liquid-warning" : "text-story-ink",
    )}>
      <Clock className="size-4" aria-hidden />
      {days <= 0 ? "Closes today" : days === 1 ? "Closes in 1 day" : `Closes in ${days} days`}
    </span>
  );
}
