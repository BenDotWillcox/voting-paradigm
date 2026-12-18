import type { Metadata } from "next";
import { Suspense } from "react";
import { RoutingTracer } from "@/components/liquid/routing-tracer";

export const metadata: Metadata = { title: "Explore vote tracing · Liquid democracy" };

export default function TracePage() {
  return <Suspense fallback={null}><RoutingTracer /></Suspense>;
}
