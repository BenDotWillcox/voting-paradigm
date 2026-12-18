"use client";

import { useAccount, type OpenVote } from "./account-provider";
import { AppLink as Link } from "./app-link";
import { ballotHref, outcomeCounts, OUTCOMES, type BallotFilter } from "./votes";

export function outcomeLabels(proxy: string | null) {
  return {
    you: "You", delegate: proxy ? "Proxy" : "Delegates", representative: "District rep",
    abstained: "Abstained", uncast: "Uncast",
  };
}

/** The Hub opens a filtered ballot. On the ballot itself, toggle the filter in place. */
export function BallotCoverage({ entries, pending, filter }: {
  entries: OpenVote[];
  pending: boolean;
  filter?: BallotFilter;
}) {
  const { proxy } = useAccount();
  const labels = outcomeLabels(proxy);
  const counts = outcomeCounts(entries);
  const issued = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return (
    <section
      aria-label="If voting closed now"
      className="liquid-panel bg-linear-to-r from-[var(--ice)]/25 to-[var(--sky)]/20 @min-[43rem]:flex @min-[43rem]:items-center"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-x-2 px-3 pt-3 text-sm @min-[43rem]:block @min-[43rem]:shrink-0 @min-[43rem]:px-5 @min-[43rem]:py-3">
        <h3 className="font-medium">If voting closed now</h3>
        <p className="text-xs text-muted-foreground @min-[43rem]:mt-1">
          {pending ? "Updating…" : `${issued} personal ${issued === 1 ? "vote" : "votes"}`}
        </p>
      </div>
      <div className="grid min-w-0 flex-1 grid-cols-[0.72fr_1.18fr_1fr_1.18fr_0.92fr] divide-x divide-story-rule py-2 @min-[23rem]:grid-cols-5">
        {OUTCOMES.map((outcome) => (
          <Link
            key={outcome}
            replace={filter !== undefined}
            href={ballotHref(filter === outcome ? "all" : outcome)}
            aria-current={filter === outcome ? "true" : undefined}
            aria-label={`${outcome === "representative" ? "District representative" : labels[outcome]} · ${pending ? "pending" : counts[outcome]}${filter === outcome ? ", clear filter" : ""}`}
            className="flex min-w-0 flex-col items-center justify-start gap-1 px-0.5 py-1 text-center hover:bg-accent aria-current:bg-story-ink aria-current:text-story-surface"
          >
            <span className="font-story-serif text-2xl font-medium leading-none tabular-nums @min-[35rem]:text-3xl">
              {pending ? "–" : counts[outcome]}
            </span>
            <span className="text-[0.65rem] leading-tight @min-[23rem]:text-xs @min-[43rem]:text-[0.8125rem]">
              {labels[outcome]}
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
