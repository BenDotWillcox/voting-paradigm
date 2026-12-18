"use client";

import { useSearchParams } from "next/navigation";

/** Keep list settings in the current history entry so Back can restore the
 * same rows without adding a browser navigation for every expansion. */
export function updateView(changes: Record<string, string | null>) {
  const url = new URL(window.location.href);
  for (const [name, value] of Object.entries(changes)) {
    if (value === null) url.searchParams.delete(name);
    else url.searchParams.set(name, value);
  }
  window.history.replaceState(null, "", url);
}

export function useListLimit(batch: number, targetIndex = -1) {
  const requested = Number(useSearchParams().get("count"));
  const initial = Math.max(1, Math.ceil((targetIndex + 1) / batch)) * batch;
  const limit = Number.isSafeInteger(requested) ? Math.max(initial, requested) : initial;
  return { limit, showMore: () => updateView({ count: String(limit + batch), at: null }) };
}
