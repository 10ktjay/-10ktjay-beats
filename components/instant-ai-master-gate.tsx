"use client";

import { useSearchParams } from "next/navigation";
import { InstantAiMaster } from "@/components/instant-ai-master";

export function InstantAiMasterGate() {
  const searchParams = useSearchParams();
  return <InstantAiMaster initialJobId={searchParams.get("masterJob") || ""} />;
}
