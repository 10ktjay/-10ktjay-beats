"use client";

import { useCallback, useEffect, useState } from "react";
import { Banner, ghostButton, inputClass, primaryButton } from "@/components/ui";

type QaRow = {
  id: string;
  author_name: string | null;
  topic: string;
  question: string;
  answer: string | null;
  status: string;
  created_at: string;
};

export function QaPanel() {
  const [rows, setRows] = useState<QaRow[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/qa");
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      questions?: QaRow[];
      error?: string;
    } | null;
    if (!response.ok || !data?.ok) {
      setError(data?.error ?? "Could not load Q&A.");
      return;
    }
    setRows(data.questions ?? []);
    const map: Record<string, string> = {};
    for (const row of data.questions ?? []) map[row.id] = row.answer ?? "";
    setAnswers(map);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function save(id: string, status: "answered" | "hidden" | "pending") {
    setError("");
    setNote("");
    const response = await fetch("/api/admin/qa", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, answer: answers[id] ?? "", status }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(data?.error ?? "Update failed.");
      return;
    }
    setNote("Q&A updated.");
    await load();
  }

  async function remove(id: string) {
    const response = await fetch(`/api/admin/qa?id=${encodeURIComponent(id)}`, { method: "DELETE" });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(data?.error ?? "Delete failed.");
      return;
    }
    setNote("Deleted.");
    await load();
  }

  return (
    <div>
      <h2 className="font-display text-2xl font-semibold text-foreground">Q&amp;A Moderation</h2>
      <p className="mt-1 text-sm text-secondary">Answer, publish, hide, or delete submissions.</p>
      {error ? <div className="mt-4"><Banner tone="error">{error}</Banner></div> : null}
      {note ? <div className="mt-4"><Banner tone="ok">{note}</Banner></div> : null}
      <ul className="mt-5 space-y-4">
        {rows.length === 0 ? <li className="text-sm text-muted">No questions yet.</li> : null}
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-line bg-panel p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <p className="text-xs font-semibold tracking-wide text-gold uppercase">
                  {row.topic} · {row.status}
                </p>
                <p className="mt-1 text-sm font-semibold text-foreground">{row.question}</p>
                <p className="mt-1 text-xs text-muted">{row.author_name || "Anonymous"} · {row.created_at?.slice(0, 10)}</p>
              </div>
              <button type="button" className={ghostButton + " h-8 px-3 text-xs"} onClick={() => void remove(row.id)}>
                Delete
              </button>
            </div>
            <textarea
              className={inputClass + " mt-3 min-h-24"}
              value={answers[row.id] ?? ""}
              onChange={(e) => setAnswers((prev) => ({ ...prev, [row.id]: e.target.value }))}
              placeholder="Type an answer…"
            />
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={primaryButton} onClick={() => void save(row.id, "answered")}>
                Publish answer
              </button>
              <button type="button" className={ghostButton} onClick={() => void save(row.id, "hidden")}>
                Hide
              </button>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
