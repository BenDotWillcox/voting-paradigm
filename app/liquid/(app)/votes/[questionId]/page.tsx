import type { Metadata } from "next";
import { VoteDetail } from "@/components/liquid/vote-detail";

export const metadata: Metadata = { title: "Vote · Liquid democracy" };

export default async function LiquidVotePage({
  params,
  searchParams,
}: {
  params: Promise<{ questionId: string }>;
  searchParams: Promise<{ show?: string }>;
}) {
  const [{ questionId }, { show }] = await Promise.all([params, searchParams]);
  return <VoteDetail questionId={questionId} show={show} />;
}
