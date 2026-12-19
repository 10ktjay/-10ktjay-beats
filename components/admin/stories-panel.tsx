"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Banner, ghostButton, primaryButton } from "@/components/ui";

type StoryRow = {
  id: string;
  story_text: string;
  location_text: string;
  author_name: string | null;
  show_name: boolean;
  status: string;
  created_at: string;
  lat: number | null;
  lng: number | null;
};

export function StoriesPanel() {
  const [rows, setRows] = useState<StoryRow[]>([]);
  const [error, setError] = useState("");
  const [note, setNote] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/stories");
    const data = (await response.json().catch(() => null)) as {
      ok?: boolean;
      stories?: StoryRow[];
      error?: string;
    } | null;
    if (!response.ok || !data?.ok) {
      setError(data?.error ?? "Could not load stories.");
      return;
    }
    setRows(data.stories ?? []);
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function setStatus(id: string, status: "approved" | "rejected" | "pending") {
    setError("");
    setNote("");
    const response = await fetch("/api/admin/stories", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, status }),
    });
    const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(data?.error ?? "Update failed.");
      return;
    }
    setNote(`Marked ${status}.`);
    await load();
  }

  async function remove(id: string) {
    const response = await fetch(`/api/admin/stories?id=${encodeURIComponent(id)}`, { method: "DELETE" });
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
      <h2 className="font-display text-2xl font-semibold text-foreground">Stories Moderation</h2>
      <p className="mt-1 text-sm text-secondary">Approve stories before they appear on the public map.</p>
      {error ? <div className="mt-4"><Banner tone="error">{error}</Banner></div> : null}
      {note ? <div className="mt-4"><Banner tone="ok">{note}</Banner></div> : null}
      <ul className="mt-5 space-y-4">
        {rows.length === 0 ? <li className="text-sm text-muted">No stories yet.</li> : null}
        {rows.map((row) => (
          <li key={row.id} className="rounded-2xl border border-line bg-panel p-4">
            <p className="text-xs font-semibold tracking-wide text-gold uppercase">
              {row.status} · {row.location_text}
            </p>
            <p className="mt-2 text-sm leading-6 text-secondary">{row.story_text}</p>
            <p className="mt-2 text-xs text-muted">
              {row.show_name && row.author_name ? row.author_name : "Anonymous"} · {row.created_at?.slice(0, 10)}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" className={primaryButton} onClick={() => void setStatus(row.id, "approved")}>
                Approve
              </button>
              <button type="button" className={ghostButton} onClick={() => void setStatus(row.id, "rejected")}>
                Reject
              </button>
              <button type="button" className={ghostButton} onClick={() => void remove(row.id)}>
                Delete
              </button>
              <Link href={`/admin/live-react?story=${row.id}`} className={ghostButton}>
                Open on Live Desk
              </Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
