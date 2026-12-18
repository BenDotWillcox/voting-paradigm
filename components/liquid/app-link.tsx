import type { ComponentProps } from "react";
import Link from "next/link";

/** AppShell manages screen changes inside its own scroll area. */
export function AppLink(props: ComponentProps<typeof Link>) {
  return <Link scroll={false} {...props} />;
}

export const HUB_HREF = "/liquid/hub";
