"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { AppLink } from "@/components/liquid/app-link";

const destination = "/liquid/training#more-exercises";

// The account shell restores the current workspace before mounting its page.
// Navigate after that restoration so older bookmarks reach the same grid.
export default function ExperimentsPage() {
  const router = useRouter();
  useEffect(() => { router.replace(destination, { scroll: false }); }, [router]);
  return <AppLink href={destination}>Open more exercises</AppLink>;
}
