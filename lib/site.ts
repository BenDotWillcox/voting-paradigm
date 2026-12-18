/**
 * The site's name and palette. The name appears in the demo header, on the
 * home page and in the tab title, so a rename is this one line.
 *
 * This palette belongs to the home page and its voting-history scene.
 * Each demo carries its own colors through the header. app/globals.css
 * mirrors the site palette as `--color-site-*` tokens.
 */
export const SITE_NAME = "Future Democratic Systems Lab";

/** Stable navigation order, independent of how the homepage previews are sorted. */
export const DEMO_NAV = [
  { id: "methods", label: "Methods" },
  { id: "preferences", label: "Preferences" },
  { id: "districts", label: "Districts" },
  { id: "apportionment", label: "Apportionment" },
  { id: "liquid", label: "Liquid" },
  { id: "expressive", label: "Expressive" },
  { id: "capabilities", label: "Capabilities" },
] as const;

export const SITE_PALETTE = {
  navy: "#0d1726",
  mist: "#f3f6fd",
  blue: "#2f6bff",
  aqua: "#1ec8d8",
  rose: "#e2457e",
  sun: "#ffb547",
  /** A fifth accent, so each future branch in the scene has its own color. */
  violet: "#7c5cff",
} as const;
