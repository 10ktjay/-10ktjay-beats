"use client";

import { useStudioConfig } from "@/components/studio/use-studio-config";

export function ContactEmailLink({ kind = "contact", className, prefix = "" }: { kind?: "contact" | "support"; className?: string; prefix?: string }) {
  const config = useStudioConfig();
  const email = kind === "support" ? config.supportEmail : config.contactEmail;
  return (
    <a href={`mailto:${email}`} className={className}>
      {prefix}
      {email}
    </a>
  );
}

export function ContactEmailText({ kind = "contact" }: { kind?: "contact" | "support" }) {
  const config = useStudioConfig();
  return <>{kind === "support" ? config.supportEmail : config.contactEmail}</>;
}

export function PolicyText({ kind }: { kind: "deposit" | "balance" | "retention" }) {
  return <>{useStudioConfig().policy[kind]}</>;
}
