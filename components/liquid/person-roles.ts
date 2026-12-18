/** Relationship colors always describe the current viewer’s account. */
export const personTones = {
  viewer: "bg-story-ink text-[var(--ice)]",
  representative: "bg-[#e5cbb2] text-[#633913]",
  delegate: "bg-[#d7e8ff] text-[#174881]",
  proxy: "bg-[#ffdfbd] text-[#8f390a]",
  resident: "bg-[#e6e8ed] text-[#48515e]",
} as const;

type Relationships = {
  scenario: { viewer: string; viewer_representative?: string };
  proxy: string | null;
  delegations: readonly { delegate: string }[];
};

/** A proxy pauses saved assignments. Keep them recognizable while paused. */
export function personRole(id: string, { scenario, proxy, delegations }: Relationships): keyof typeof personTones {
  if (id === scenario.viewer) return "viewer";
  if (id === scenario.viewer_representative) return "representative";
  if (id === proxy) return "proxy";
  if (delegations.some(({ delegate }) => delegate === id)) return "delegate";
  return "resident";
}
