import type { Metadata } from "next";
import { Scorecard } from "@/components/liquid/scorecard";

export const metadata: Metadata = { title: "My Representation · Liquid democracy" };

export default function RepresentationPage() {
  return (
    <div className="space-y-3">
      <header className="space-y-1">
        <p className="liquid-label liquid-label-rule">My Representation</p>
        <h2>How well are you represented?</h2>
      </header>
      <Scorecard />
    </div>
  );
}
