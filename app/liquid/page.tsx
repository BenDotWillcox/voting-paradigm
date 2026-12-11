import type { Metadata } from "next";

import { EssayPage } from "@/components/liquid/essay/essay-page";
import { loadEssay } from "@/lib/liquid/essay/content";

export async function generateMetadata(): Promise<Metadata> {
  const { meta } = await loadEssay();
  return { title: `${meta.title} · Liquid democracy`, description: meta.subtitle };
}

/**
 * Demo 5's essay. Its text lives in content/liquid-essay/, one Markdown file
 * per section; its outline is prompts/demo-5-essay.md.
 */
export default async function LiquidEssayPage() {
  const essay = await loadEssay();
  return <EssayPage essay={essay} />;
}
