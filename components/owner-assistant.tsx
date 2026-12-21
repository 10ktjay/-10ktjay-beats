"use client";

import { useState } from "react";
import { primaryButton } from "@/components/ui";

type Proposal = { action: string; summary: string; payload: unknown };

const CHIPS = [
  "Summarize today's orders and tips.",
  "Draft a 24-hour promo and a short newsletter. Do not send it.",
  "Review pending Listen & React submissions.",
  "Write a description for the latest beat or pack.",
];

export function OwnerAssistant() {
  const [message, setMessage] = useState("");
  const [reply, setReply] = useState("");
  const [proposals, setProposals] = useState<Proposal[]>([]);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  async function ask(text: string) {
    const prompt = text.trim();
    if (prompt.length < 2) return;
    setPending(true);
    setError("");
    setNote("");
    try {
      const response = await fetch("/api/owner/assistant", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ message: prompt }),
      });
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        reply?: string;
        proposals?: Proposal[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error || "The assistant could not answer.");
        return;
      }
      setReply(data.reply || "");
      setProposals(Array.isArray(data.proposals) ? data.proposals : []);
    } catch {
      setError("The assistant could not be reached.");
    } finally {
      setPending(false);
    }
  }

  async function approve(proposal: Proposal) {
    setPending(true);
    setError("");
    setNote("");
    try {
      const response = await fetch("/api/owner/assistant/confirm", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: proposal.action, payload: proposal.payload }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; message?: string; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error || "Could not apply that change.");
        return;
      }
      setNote(data.message || "Applied.");
      setProposals((rows) => rows.filter((row) => row !== proposal));
    } catch {
      setError("Could not apply that change.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-[#D1D5DB]">
        Reads studio data directly. Price, promo, refund, delete, role, and email changes stay as proposals until you
        approve them.
      </p>
      <div className="flex flex-wrap gap-2">
        {CHIPS.map((chip) => (
          <button
            key={chip}
            type="button"
            className="rounded-full border border-white/15 bg-black/30 px-3 py-1.5 text-left text-xs text-[#F8FAFC] hover:border-[#E11D2E]"
            disabled={pending}
            onClick={() => {
              setMessage(chip);
              void ask(chip);
            }}
          >
            {chip}
          </button>
        ))}
      </div>
      <textarea
        className="min-h-28 w-full rounded-xl border border-white/12 bg-black/40 px-3 py-2 text-sm text-white"
        value={message}
        onChange={(event) => setMessage(event.target.value)}
        placeholder="Ask about orders, bookings, tips, or draft a change."
      />
      <button type="button" className={primaryButton} disabled={pending} onClick={() => void ask(message)}>
        {pending ? "Working…" : "Ask"}
      </button>
      {error ? <p className="text-sm text-[#E11D2E]">{error}</p> : null}
      {note ? <p className="text-sm text-emerald-300">{note}</p> : null}
      {reply ? <p className="whitespace-pre-wrap text-sm leading-6 text-[#E5E7EB]">{reply}</p> : null}
      {proposals.map((proposal, index) => (
        <div key={`${proposal.action}-${index}`} className="rounded-xl border border-white/10 bg-black/30 p-3">
          <p className="text-sm font-semibold text-white">{proposal.summary}</p>
          <pre className="mt-2 max-h-40 overflow-auto text-xs text-[#D1D5DB]">
            {JSON.stringify(proposal.payload, null, 2)}
          </pre>
          <button type="button" className={`${primaryButton} mt-3`} disabled={pending} onClick={() => void approve(proposal)}>
            Approve & Apply
          </button>
        </div>
      ))}
    </div>
  );
}
