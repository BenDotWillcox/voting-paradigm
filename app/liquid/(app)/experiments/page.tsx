import type { Metadata } from "next";
import { Experiments } from "@/components/liquid/presets";

export const metadata: Metadata = { title: "Experiments · Liquid democracy" };

export default function ExperimentsPage() {
  return <Experiments />;
}
