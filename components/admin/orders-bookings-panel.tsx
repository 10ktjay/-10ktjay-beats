"use client";

import { useCallback, useEffect, useState } from "react";
import { ADMIN_ACCENT, ADMIN_GLASS } from "@/lib/admin-ui";
import { cx } from "@/lib/format";
import { Banner, inputClass } from "@/components/ui";
import { BookingsPanel } from "@/components/admin/bookings-panel";

type AdminOrder = {
  id: string;
  orderNumber: string;
  items: string[];
  total: string;
  status: string;
  createdAt: string | null;
  customerEmail: string | null;
};

const ORDER_STATUSES = ["pending", "paid", "fulfilled", "refunded", "cancelled"] as const;

function statusTone(status: string) {
  const value = status.toLowerCase();
  if (value.includes("deliver") || value.includes("fulfill") || value.includes("complete")) {
    return "border-emerald-500/40 text-emerald-300";
  }
  if (value.includes("progress") || value.includes("paid") || value.includes("revision")) {
    return "border-[#E11D2E]/45 text-[#FCA5A5]";
  }
  if (value.includes("cancel") || value.includes("refund")) {
    return "border-white/20 text-[#A1A1AA]";
  }
  return "border-amber-500/40 text-amber-200";
}

export function OrdersBookingsPanel({ onNavigate }: { onNavigate?: (href: string) => void } = {}) {
  // /admin?tab=orders&booking=<id> puts the bookings section first.
  const [linkedBooking] = useState(() =>
    typeof window === "undefined" ? null : new URLSearchParams(window.location.search).get("booking") || null,
  );
  const [orders, setOrders] = useState<AdminOrder[]>([]);
  const [error, setError] = useState("");
  const [pendingId, setPendingId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setError("");
    try {
      const response = await fetch("/api/admin/orders");
      const data = (await response.json().catch(() => null)) as {
        ok?: boolean;
        orders?: AdminOrder[];
        error?: string;
      } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not load orders.");
        return;
      }
      setOrders(data.orders ?? []);
    } catch {
      setError("Orders request failed.");
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function setOrderStatus(id: string, status: string) {
    setPendingId(id);
    setError("");
    try {
      const response = await fetch("/api/admin/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || !data?.ok) {
        setError(data?.error ?? "Could not update order.");
        return;
      }
      await load();
    } catch {
      setError("Order update failed.");
    } finally {
      setPendingId(null);
    }
  }

  const bookings = (
    <section id="admin-bookings" key="bookings">
      <BookingsPanel linkedId={linkedBooking} onNavigate={onNavigate} />
    </section>
  );

  return (
    <div className="space-y-8">
      {linkedBooking ? bookings : null}
      <section className="space-y-4">
        <div>
          <h2 className="font-display text-xl font-semibold text-white">Beat orders</h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            Quick status pills plus customer email. Stripe receipts live on the owner copy emails.
          </p>
        </div>
        {error ? <Banner tone="error">{error}</Banner> : null}
        <ul className="space-y-3">
          {orders.length === 0 ? (
            <li className={`${ADMIN_GLASS} px-4 py-8 text-center text-sm text-[#A1A1AA]`}>No orders yet.</li>
          ) : (
            orders.map((order) => (
              <li key={order.id} className={`${ADMIN_GLASS} p-4`}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-semibold text-white">{order.orderNumber}</p>
                    <p className="mt-1 text-xs text-[#A1A1AA]">
                      {(order.createdAt ?? "").slice(0, 10)} · {order.total}
                    </p>
                    <p className="mt-1 text-xs text-[#71717A]">{order.items.join(" · ") || "—"}</p>
                  </div>
                  <span
                    className={cx(
                      "rounded-full border px-2.5 py-0.5 text-[11px] font-semibold capitalize",
                      statusTone(order.status),
                    )}
                  >
                    {order.status}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  {order.customerEmail ? (
                    <a
                      href={`mailto:${order.customerEmail}`}
                      className="text-sm font-semibold hover:underline"
                      style={{ color: ADMIN_ACCENT }}
                    >
                      {order.customerEmail}
                    </a>
                  ) : (
                    <span className="text-xs text-[#71717A]">No customer email on file</span>
                  )}
                </div>
                <label className="mt-3 block text-xs font-semibold tracking-wide text-[#71717A] uppercase">
                  Update status
                  <select
                    className={cx(inputClass, "mt-1")}
                    value={order.status}
                    disabled={pendingId === order.id}
                    onChange={(event) => void setOrderStatus(order.id, event.target.value)}
                  >
                    {[order.status, ...ORDER_STATUSES.filter((item) => item !== order.status.toLowerCase())].map(
                      (status) => (
                        <option key={status} value={status}>
                          {status}
                        </option>
                      ),
                    )}
                  </select>
                </label>
              </li>
            ))
          )}
        </ul>
      </section>

      {linkedBooking ? null : bookings}
    </div>
  );
}
