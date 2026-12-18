import Link from "next/link";
import { notFound } from "next/navigation";
import { LocalElicitationLab } from "@/components/preferences/local-elicitation-lab";
import { PreferenceDemoLab } from "@/components/preferences/preference-demo-lab";

export const dynamic = "force-dynamic";

// Keep the original replay and the database-backed tools out of the research page.
export default function PreferenceLabPage() {
  if (process.env.NODE_ENV !== "development") notFound();

  const mode = process.env.PREFERENCE_DEMO_MODE === "live" ? "live" : "replay";
  return (
    <main className="container mx-auto max-w-7xl space-y-8 px-4 py-8">
      <Link className="underline underline-offset-4" href="/preferences">Back to research notes</Link>
      <h1 className="text-3xl font-semibold tracking-tight">Local preference lab</h1>
      <PreferenceDemoLab
        configuredMode={mode}
        liveEnabled={mode === "live" && process.env.ENABLE_LIVE_PREFERENCE_LLM === "true"}
        walkthroughVideoSrc={process.env.NEXT_PUBLIC_PREFERENCE_WALKTHROUGH_SRC || null}
      />
      <LocalElicitationLab />
    </main>
  );
}
