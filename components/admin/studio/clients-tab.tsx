"use client";

import { useId, useState } from "react";
import { cx } from "@/lib/format";
import { usd } from "@/lib/studio/client";
import type { AdminClient } from "@/lib/studio/types";
import { PaymentBadge } from "@/components/studio/shared";
import { StudioOrderAdmin } from "@/components/admin/studio/studio-order-admin";
import {
  AdminLink,
  bookingHref,
  Check,
  Loading,
  muted,
  Pill,
  Section,
  smallButton,
  stamp,
  TextInput,
  useResource,
  type StudioTabProps,
} from "@/components/admin/studio/studio-admin-ui";

const PAGE = 50;

export function ClientsTab({ has, navigate }: StudioTabProps) {
  const { data, error, reload } = useResource<{ clients: AdminClient[] }>("/api/admin/studio/clients");
  const [query, setQuery] = useState("");
  const [bookedOnly, setBookedOnly] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  const [open, setOpen] = useState<string | null>(null);

  if (!data) return <Loading error={error} label="clients" onRetry={() => void reload()} />;

  const q = query.trim().toLowerCase();
  const digits = q.replace(/\D/g, "");
  const matches = data.clients.filter((c) => {
    if (bookedOnly && !c.orders) return false;
    if (!q) return true;
    if ([c.name, c.email, c.phone, c.platform, ...c.bookings.map((b) => b.title)].some((v) => v.toLowerCase().includes(q))) return true;
    return digits.length >= 3 && /^[\d\s()+.-]+$/.test(q) && c.phone.replace(/\D/g, "").includes(digits);
  });

  return (
    <Section
      title="Clients"
      description={`${matches.length} of ${data.clients.length} clients`}
      actions={
        <button type="button" className={smallButton} onClick={() => void reload()}>
          Refresh
        </button>
      }
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <TextInput
          className="flex-1"
          label="Search clients"
          type="search"
          placeholder="Name, email, phone, or project"
          value={query}
          onChange={(v) => {
            setQuery(v);
            setLimit(PAGE);
          }}
        />
        <Check label="Only clients with bookings" checked={bookedOnly} onChange={setBookedOnly} />
      </div>
      {!matches.length ? <p className={muted}>{data.clients.length ? "No clients match your search." : "No clients yet."}</p> : null}
      <ul className="space-y-2">
        {matches.slice(0, limit).map((c) => (
          <ClientRow
            key={c.key}
            client={c}
            open={open === c.key}
            onToggle={() => setOpen(open === c.key ? null : c.key)}
            canManage={has("promos_orders")}
            navigate={navigate}
            onChanged={() => void reload()}
          />
        ))}
      </ul>
      {matches.length > limit ? (
        <button type="button" className={smallButton} onClick={() => setLimit((n) => n + PAGE)}>
          Show more ({matches.length - limit} left)
        </button>
      ) : null}
    </Section>
  );
}

function ClientRow({
  client: c,
  open,
  onToggle,
  canManage,
  navigate,
  onChanged,
}: {
  client: AdminClient;
  open: boolean;
  onToggle: () => void;
  canManage: boolean;
  navigate: (href: string) => void;
  onChanged: () => void;
}) {
  const id = useId();
  const [booking, setBooking] = useState<string | null>(null);
  return (
    <li className={cx("min-w-0 rounded-xl border bg-black/25", open ? "border-[#E11D2E]/50" : "border-white/[0.08]")}>
      <button type="button" aria-expanded={open} aria-controls={id} onClick={onToggle} className="flex w-full flex-wrap items-center gap-x-4 gap-y-2 p-3 text-left sm:p-4">
        <span className="block min-w-0 flex-1 basis-52">
          <span className="flex flex-wrap items-center gap-2">
            <span className="min-w-0 text-sm font-semibold break-words text-white">{c.name || c.email || "Unnamed client"}</span>
            <Pill tone={c.hasAccount ? "ok" : "muted"}>{c.hasAccount ? "Account" : "Guest"}</Pill>
          </span>
          {c.name && c.email ? <span className="block text-xs break-all text-[#A1A1AA]">{c.email}</span> : null}
        </span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#D4D4D8]">
          <span>
            {c.orders} {c.orders === 1 ? "booking" : "bookings"}
          </span>
          <span>{usd(c.paidCents)} paid</span>
          {c.balanceCents > 0 ? <span className="text-amber-200">{usd(c.balanceCents)} due</span> : null}
          <span className="font-semibold text-[#FF8FA3]">{open ? "Close" : "Details"}</span>
        </span>
      </button>
      <div id={id} hidden={!open} className="space-y-3 border-t border-white/10 p-2 sm:p-4">
        {open ? (
          <>
            <dl className="grid grid-cols-1 gap-3 p-1 sm:grid-cols-2 lg:grid-cols-4">
              {[
                ["Email", c.email ? <a key="e" href={`mailto:${c.email}`} className="break-all text-[#FF8FA3] underline underline-offset-2">{c.email}</a> : "—"],
                ["Phone", c.phone ? <a key="p" href={`tel:${c.phone.replace(/[^\d+]/g, "")}`} className="text-[#FF8FA3] underline underline-offset-2">{c.phone}</a> : "—"],
                ["Preferred platform", c.platform || "—"],
                ["Last booking", stamp(c.lastOrderAt) || "—"],
                ["Joined", stamp(c.joinedAt) || "—"],
              ].map(([label, value]) => (
                <div key={String(label)} className="min-w-0">
                  <dt className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase">{label}</dt>
                  <dd className="mt-0.5 text-sm break-words text-white">{value}</dd>
                </div>
              ))}
            </dl>
            {c.bookings.length ? (
              <ul className="space-y-2">
                {c.bookings.map((b) => (
                  <li key={b.id} className="min-w-0 rounded-xl border border-white/[0.08] p-2 sm:p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="flex min-w-0 flex-1 basis-48 flex-wrap items-center gap-2">
                        <span className="min-w-0 text-sm font-semibold break-words text-white">{b.title || "Untitled"}</span>
                        <PaymentBadge status={b.status} />
                      </span>
                      {canManage ? (
                        <span className="flex flex-wrap gap-2">
                          <button type="button" className={smallButton} aria-expanded={booking === b.id} onClick={() => setBooking(booking === b.id ? null : b.id)}>
                            {booking === b.id ? "Close" : "Manage"}
                          </button>
                          <AdminLink href={bookingHref(b.id)} navigate={navigate}>
                            Open in Bookings
                          </AdminLink>
                        </span>
                      ) : null}
                    </div>
                    {canManage && booking === b.id ? (
                      <div className="mt-3">
                        <StudioOrderAdmin
                          key={b.id}
                          orderId={b.id}
                          onChanged={(o) => {
                            if (o.paymentStatus !== b.status) onChanged();
                          }}
                        />
                      </div>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className={cx(muted, "px-1")}>No bookings yet.</p>
            )}
            {c.orders > c.bookings.length ? <p className="px-1 text-xs text-[#A1A1AA]">Showing the latest {c.bookings.length} of {c.orders} bookings.</p> : null}
          </>
        ) : null}
      </div>
    </li>
  );
}
