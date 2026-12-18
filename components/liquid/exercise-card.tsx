import { ArrowRight, Check, RotateCcw, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

type Props = {
  icon: LucideIcon;
  title: string;
  teaser: string;
  number: number;
  action: string;
  onStart: () => void;
  done?: boolean;
  recommended?: boolean;
  disabled?: boolean;
};

export function ExerciseCard({ icon: Icon, title, teaser, number, action, onStart, done, recommended, disabled }: Props) {
  return (
    <li>
      <button type="button" disabled={disabled} onClick={onStart}
        className={cn("liquid-panel group flex h-full w-full flex-col gap-2 p-4 text-left transition-colors disabled:opacity-60",
          done ? "border-liquid-success/40 bg-liquid-success/5 hover:border-liquid-success hover:bg-liquid-success/10" :
            recommended ? "border-story-accent bg-accent/50 hover:bg-accent" : "hover:border-story-accent hover:bg-accent/50")}>
        <span className="flex w-full items-center gap-2.5">
          <span className={cn("grid size-8 shrink-0 place-items-center rounded-full",
            done ? "bg-liquid-success text-white" : recommended ? "bg-story-ink text-[var(--ice)]" : "bg-[var(--ice)]/45 text-story-accent")}>
            {done ? <><Check className="size-5" aria-hidden /><span className="sr-only">Completed</span></> :
              <Icon className="size-[1.125rem]" aria-hidden />}
          </span>
          <span className={cn("font-story-serif text-[1.3125rem] font-medium leading-tight tracking-tight", done && "text-liquid-success")}>{title}</span>
          <span className="liquid-label ml-auto" aria-hidden>{String(number).padStart(2, "0")}</span>
        </span>
        <span className="flex-1 text-sm leading-snug text-story-ink-2">{teaser}</span>
        <span className={cn("inline-flex items-center gap-1.5 text-[0.8125rem] font-semibold",
          done ? "text-liquid-success" : "text-story-accent")}>
          {done && <RotateCcw className="size-3.5" aria-hidden />}
          {action}
          {!done && <ArrowRight className="size-4 transition-transform motion-safe:group-hover:translate-x-1" aria-hidden />}
        </span>
      </button>
    </li>
  );
}

export const exerciseGrid = "grid gap-3 @min-[38rem]:grid-cols-2";
