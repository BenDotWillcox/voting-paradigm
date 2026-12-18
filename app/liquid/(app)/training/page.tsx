import type { Metadata } from "next";
import { TrainingHome } from "@/components/liquid/training";

export const metadata: Metadata = { title: "Training · Liquid democracy" };

export default function TrainingPage() {
  return <TrainingHome />;
}
