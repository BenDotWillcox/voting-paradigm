import { Suspense } from "react";
import type { Metadata } from "next";
import { HubHome } from "@/components/liquid/hub-home";

export const metadata: Metadata = { title: "Delegation hub · Liquid democracy" };

export default function LiquidHubPage() {
  return (
    <Suspense fallback={null}>
      <HubHome />
    </Suspense>
  );
}
