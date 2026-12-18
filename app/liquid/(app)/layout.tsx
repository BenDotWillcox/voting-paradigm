import type { Metadata } from "next";
import { ArrowLeft } from "lucide-react";
import { BackToEssay } from "@/components/liquid/essay/app-link";
import { storyMono, storySerif } from "@/lib/story/fonts";
import { TitleArtwork } from "@/components/liquid/essay/liquid-motion";
import { AccountProvider } from "@/components/liquid/account-provider";
import { AppShell } from "@/components/liquid/app-shell";
import { getDelegationScenario } from "@/lib/delegation-api";
import type { DelegationScenario } from "@/types/delegation";

export const metadata: Metadata = {
  title: "Liquid democracy",
  description:
    "An account in a city that votes by liquid democracy: hand categories of decisions, in your own words, to people you trust, see whose votes reach you, and read anyone's record.",
};

// The network is rebuilt by the Python service on request, never at build time.
export const dynamic = "force-dynamic";

async function loadScenario(): Promise<DelegationScenario | null> {
  try {
    return await getDelegationScenario();
  } catch (error) {
    console.error("Error loading the liquid democracy scenario:", error);
    return null;
  }
}

/** The hub and every account screen share one set of votes and delegations. */
export default async function LiquidAppLayout({ children }: { children: React.ReactNode }) {
  const scenario = await loadScenario();

  return (
    <main className={`story liquid-theme liquid-app flex h-[calc(100dvh-var(--demo-header-height))] min-h-80 flex-col pb-2 sm:pb-4 ${storySerif.variable} ${storyMono.variable}`}>
      <header className="liquid-masthead shrink-0">
        <div className="liquid-masthead-art">
          <div><TitleArtwork still /></div>
        </div>
        <div className="relative mx-auto max-w-7xl px-4 py-2 sm:px-6 sm:py-3">
          <div className="liquid-label mb-1.5 flex items-center gap-3">
            <BackToEssay className="inline-flex items-center gap-2 text-story-ink hover:underline hover:underline-offset-4">
              <ArrowLeft aria-hidden size={16} />
              Back to the essay
            </BackToEssay>
            <span className="h-px w-6 bg-story-axis sm:w-11" aria-hidden />
            <span>Simulation</span>
          </div>
          <h1 className="font-story-serif text-[clamp(1.35rem,2.6vw,2.25rem)] leading-[1.1] font-[440] tracking-[-0.034em] text-balance">
            Liquid democracy{scenario && <em className="font-normal tracking-tight"> in {scenario.city}</em>}
          </h1>
        </div>
      </header>

      <div className="mx-auto min-h-0 w-full max-w-7xl flex-1 px-2 sm:px-6">
        {scenario ? (
          <AccountProvider scenario={scenario}>
            <AppShell>{children}</AppShell>
          </AccountProvider>
        ) : (
          <div className="max-w-3xl rounded-lg border p-5 text-sm leading-relaxed text-muted-foreground">
            <p className="font-medium text-foreground">The delegation service is not reachable.</p>
            <p>
              This demo resolves every vote through the Python service, which is not answering
              right now. Please try again shortly.
            </p>
          </div>
        )}
      </div>
    </main>
  );
}
