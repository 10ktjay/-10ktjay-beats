"use client";

import { useCallback, useEffect, useState } from "react";
import { ghostButton, inputClass } from "@/components/ui";

type AuditRow = {
  id: string;
  created_at: string;
  actor_email: string | null;
  actor_role: string | null;
  action: string;
  target_type: string | null;
  target_id: string | null;
  ip_address: string | null;
};

export function OwnerAuditLogs() {
  const [q, setQ] = useState("");
  const [action, setAction] = useState("");
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const params = new URLSearchParams();
    if (q.trim()) params.set("q", q.trim());
    if (action.trim()) params.set("action", action.trim());
    const response = await fetch(`/api/owner/audit-logs?${params.toString()}`);
    const data = (await response.json().catch(() => null)) as { ok?: boolean; logs?: AuditRow[]; error?: string } | null;
    if (!response.ok || !data?.ok) {
      setError(data?.error || "Could not load audit logs.");
      setRows([]);
      return;
    }
    setError("");
    setRows(data.logs ?? []);
  }, [q, action]);

  useEffect(() => {
    void load();
  }, [load]);

  function download() {
    const params = new URLSearchParams({ format: "csv" });
    if (q.trim()) params.set("q", q.trim());
    if (action.trim()) params.set("action", action.trim());
    window.location.href = `/api/owner/audit-logs?${params.toString()}`;
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <input className={inputClass} value={q} onChange={(event) => setQ(event.target.value)} placeholder="Search email, action, target" />
        <input className={inputClass} value={action} onChange={(event) => setAction(event.target.value)} placeholder="Action filter" />
        <button type="button" className={ghostButton} onClick={download}>
          Download CSV
        </button>
      </div>
      {error ? <p className="text-sm text-[#E11D2E]">{error}</p> : null}
      <ul className="space-y-2">
        {rows.map((row) => (
          <li key={row.id} className="rounded-xl border border-white/10 bg-black/25 px-3 py-2 text-sm">
            <p className="font-medium text-white">{row.action}</p>
            <p className="text-xs text-[#D1D5DB]">
              {new Date(row.created_at).toLocaleString()} · {row.actor_email || "system"} · {row.target_type || "—"}{" "}
              {row.target_id || ""}
            </p>
          </li>
        ))}
        {!rows.length && !error ? <li className="text-sm text-[#D1D5DB]">No audit rows yet.</li> : null}
      </ul>
    </div>
  );
}
