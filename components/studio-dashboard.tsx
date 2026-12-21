"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ACCOUNT_TIERS,
  MOCK_HISTORY,
  MOCK_LIBRARY,
  MOCK_MIX_BOOKINGS,
  MOCK_ORDERS,
  MOCK_REACT_SUBMISSIONS,
  type HistoryKind,
  type MixBooking,
  type OrderRecord,
  type ReactSubmission,
} from "@/lib/account-data";
import { cx, money } from "@/lib/format";
import { useAuth } from "@/components/auth-provider";
import { CoverArt } from "@/components/cover-art";
import { SignInGate } from "@/components/sign-in-gate";
import { Banner, ghostButton, primaryButton } from "@/components/ui";
import { SplitSheetCard } from "@/components/split-sheet-card";
import { fetchBookings, fetchOrders, fetchReactions } from "@/lib/supabase/studio";
import { createClientOrNull } from "@/utils/supabase/client";

const TABS = [
  { id: "library", label: "Library" },
  { id: "orders", label: "Orders" },
  { id: "submissions", label: "Submissions" },
  { id: "history", label: "History" },
  { id: "account", label: "Account details" },
] as const;

type TabId = (typeof TABS)[number]["id"];

const HISTORY_FILTERS: { id: "all" | HistoryKind; label: string }[] = [
  { id: "all", label: "All" },
  { id: "order", label: "Orders" },
  { id: "download", label: "Downloads" },
  { id: "submission", label: "Submissions" },
  { id: "booking", label: "Bookings" },
  { id: "account", label: "Account" },
  { id: "contact", label: "Contact" },
];

function parseTab(value: string | null): TabId {
  if (value && TABS.some((tab) => tab.id === value)) return value as TabId;
  return "library";
}

export function StudioDashboard() {
  return (
    <SignInGate
      title="Sign in to access your profile & settings"
      description="Track purchases, downloads, Listen & React submissions, mix bookings, and activity history after you sign in."
    >
      <StudioDashboardSignedIn />
    </SignInGate>
  );
}

function StudioDashboardSignedIn() {
  const { user, signOut, activityLog } = useAuth();
  const searchParams = useSearchParams();
  const router = useRouter();
  const tab = parseTab(searchParams.get("tab"));
  const checkoutSuccess = searchParams.get("checkout") === "success";
  const [libraryQuery, setLibraryQuery] = useState("");
  const [librarySort, setLibrarySort] = useState<"newest" | "az">("newest");
  const [historyQuery, setHistoryQuery] = useState("");
  const [historyFilter, setHistoryFilter] = useState<"all" | HistoryKind>("all");
  const [orders, setOrders] = useState<OrderRecord[]>(MOCK_ORDERS);
  const [bookings, setBookings] = useState<MixBooking[]>(MOCK_MIX_BOOKINGS);
  const [reactions, setReactions] = useState<ReactSubmission[]>(MOCK_REACT_SUBMISSIONS);

  useEffect(() => {
    const client = createClientOrNull();
    if (!client || !user?.id) {
      setOrders(MOCK_ORDERS);
      setBookings(MOCK_MIX_BOOKINGS);
      setReactions(MOCK_REACT_SUBMISSIONS);
      return;
    }
    let active = true;
    Promise.all([
      fetchOrders(client, user.id).catch(() => MOCK_ORDERS),
      fetchBookings(client, user.id).catch(() => MOCK_MIX_BOOKINGS),
      fetchReactions(client, user.id).catch(() => MOCK_REACT_SUBMISSIONS),
    ]).then(([nextOrders, nextBookings, nextReactions]) => {
      if (!active) return;
      setOrders(nextOrders.length ? nextOrders : MOCK_ORDERS);
      setBookings(nextBookings.length ? nextBookings : MOCK_MIX_BOOKINGS);
      setReactions(nextReactions.length ? nextReactions : MOCK_REACT_SUBMISSIONS);
    });
    return () => {
      active = false;
    };
  }, [user?.id]);

  function setTab(next: TabId) {
    const params = new URLSearchParams(searchParams.toString());
    if (next === "library") params.delete("tab");
    else params.set("tab", next);
    const query = params.toString();
    router.replace(query ? `/studio?${query}` : "/studio");
  }

  const library = useMemo(() => {
    const needle = libraryQuery.trim().toLowerCase();
    const filtered = MOCK_LIBRARY.filter((item) => {
      if (!needle) return true;
      return `${item.title} ${item.license}`.toLowerCase().includes(needle);
    });
    return [...filtered].sort((a, b) => {
      if (librarySort === "az") return a.title.localeCompare(b.title);
      return b.addedAt.localeCompare(a.addedAt);
    });
  }, [libraryQuery, librarySort]);

  const featured = library[0] ?? MOCK_LIBRARY[0];

  const history = useMemo(() => {
    const needle = historyQuery.trim().toLowerCase();
    const source = activityLog.length > 0 ? activityLog : MOCK_HISTORY;
    return [...source]
      .sort((a, b) => b.at.localeCompare(a.at))
      .filter((event) => {
        if (historyFilter !== "all" && event.kind !== historyFilter) return false;
        if (!needle) return true;
        return `${event.title} ${event.detail}`.toLowerCase().includes(needle);
      });
  }, [activityLog, historyFilter, historyQuery]);

  if (!user) return null;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-semibold text-foreground">Your studio</h1>
          <p className="mt-1 text-sm text-muted">
            {MOCK_LIBRARY.length} items. With us since {user.sinceYear}.
          </p>
        </div>
        <div className="flex flex-wrap gap-3 text-sm">
          <button type="button" className="text-secondary hover:text-foreground" onClick={() => setTab("orders")}>
            Orders
          </button>
          <Link href="/account" className="text-secondary hover:text-foreground">
            Account details
          </Link>
          <button type="button" className="text-secondary hover:text-foreground" onClick={() => void signOut()}>
            Sign out
          </button>
        </div>
      </div>

      <div className="mt-6 flex gap-2 overflow-x-auto border-b border-line pb-px">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={cx(
              "-mb-px shrink-0 border-b-2 px-3 py-2 text-sm font-semibold transition",
              tab === item.id
                ? "border-gold text-foreground"
                : "border-transparent text-secondary hover:text-foreground",
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "library" ? (
        <div className="mt-6 space-y-8">
          {featured ? (
            <div className="grid gap-5 rounded-2xl border border-line bg-panel p-5 md:grid-cols-[220px_1fr]">
              <CoverArt title={featured.title} gradient={featured.gradient} className="aspect-square w-full rounded-xl" />
              <div className="flex flex-col justify-center">
                <p className="text-xs font-semibold tracking-[0.16em] text-gold uppercase">Newest download</p>
                <h2 className="mt-2 font-display text-2xl font-semibold text-foreground">{featured.title}</h2>
                <p className="mt-2 text-sm text-secondary">
                  Added {featured.addedAt} · {featured.downloadsLeft} downloads left · {featured.daysLeft} days remaining
                </p>
                <p className="mt-1 text-sm text-muted">
                  {featured.license} ·{" "}
                  {featured.license.toLowerCase().includes("basic")
                    ? "Untagged MP3 delivery"
                    : "Pro Tools–ready 24-bit WAV + stems"}
                </p>
                <button type="button" className={cx(primaryButton, "mt-5 w-fit bg-white text-ink hover:bg-white/90")}>
                  Download again
                </button>
              </div>
            </div>
          ) : null}

          <div>
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-xl font-semibold text-foreground">Your library</h2>
              <div className="flex flex-wrap items-center gap-2">
                <input
                  value={libraryQuery}
                  onChange={(event) => setLibraryQuery(event.target.value)}
                  placeholder="Search library"
                  className="h-10 w-48 rounded-full border border-line bg-canvas px-3 text-sm outline-none focus:border-gold"
                />
                <div className="inline-flex rounded-full border border-line bg-canvas p-0.5">
                  {(["newest", "az"] as const).map((sort) => (
                    <button
                      key={sort}
                      type="button"
                      onClick={() => setLibrarySort(sort)}
                      className={cx(
                        "rounded-full px-3 py-1.5 text-xs font-semibold",
                        librarySort === sort ? "bg-gold text-white" : "text-secondary",
                      )}
                    >
                      {sort === "newest" ? "Newest" : "A to Z"}
                    </button>
                  ))}
                </div>
              </div>
            </div>
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {library.map((item) => (
                <li key={item.id} className="rounded-2xl border border-line bg-panel p-4">
                  <CoverArt title={item.title} gradient={item.gradient} className="aspect-square w-full rounded-xl" />
                  <p className="mt-3 text-sm font-semibold text-foreground">{item.title}</p>
                  <p className="text-xs text-muted">{item.license}</p>
                  <button
                    type="button"
                    aria-label={`Download ${item.title}`}
                    className="mt-3 grid h-10 w-10 place-items-center rounded-full border border-line bg-canvas text-gold transition hover:border-gold"
                  >
                    ↓
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <SupportCards />
        </div>
      ) : null}

      {tab === "orders" ? (
        <div className="mt-6 space-y-4">
          <p className="text-sm text-secondary">
            Receipts for every checkout, plus a copyable Split Sheet & License Summary. Licensed files also appear under
            Library for re-download.
          </p>
          {checkoutSuccess ? (
            <Banner tone="ok">
              Checkout complete. Review your Split Sheet below before you upload to a distributor — lock credits and
              PRO/MLC/SoundExchange registrations first.
            </Banner>
          ) : null}
          <ul className="space-y-4">
            {orders.map((order, index) => (
              <li key={order.id} className="space-y-3 rounded-2xl border border-line bg-panel p-4">
                <div>
                  <p className="font-semibold text-foreground">{order.id}</p>
                  <p className="mt-1 text-sm text-muted">
                    Ordered / uploaded {order.date} · {order.itemCount} item
                    {order.itemCount === 1 ? "" : "s"} · {money(order.total)}
                  </p>
                  <p className="mt-1 text-xs text-secondary">{order.items.join(" · ")}</p>
                  <p className="mt-2 text-[11px] leading-5 text-muted">
                    Upload timestamp is a publication trail only — not a substitute for Copyright Office registration.
                  </p>
                </div>
                <SplitSheetCard
                  order={order}
                  artistName={user?.artistName ?? user?.displayName}
                  defaultOpen={checkoutSuccess && index === 0}
                />
              </li>
            ))}
          </ul>
          <SupportCards />
        </div>
      ) : null}

      {tab === "submissions" ? (
        <div className="mt-6 space-y-8">
          <section>
            <h2 className="font-display text-xl font-semibold text-foreground">Listen & React Submissions</h2>
            <ul className="mt-4 space-y-3">
              {reactions.map((item) => (
                <li key={item.id} className="rounded-2xl border border-line bg-panel p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-foreground">{item.trackTitle}</p>
                      <p className="mt-1 text-sm text-muted">Submitted {item.submittedAt}</p>
                      <p className="mt-1 text-sm text-secondary">
                        Consent: {item.consent === "public" ? "Public / Map Pin" : "Private Email"}
                      </p>
                    </div>
                    <StatusBadge status={item.status} />
                  </div>
                  {item.feedback ? <p className="mt-3 text-sm leading-6 text-secondary">{item.feedback}</p> : null}
                  <div className="mt-3">
                    {item.consent === "public" ? (
                      <Link href="/react" className="text-sm font-semibold text-gold hover:underline">
                        View on React map
                      </Link>
                    ) : (
                      <span className="text-sm text-muted">Private feedback notes above</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>

          <section>
            <h2 className="font-display text-xl font-semibold text-foreground">Studio Bookings</h2>
            <p className="mt-2 text-sm text-muted">
              Upload 24-bit WAV stems or share Drive / Dropbox / WeTransfer. Delivered masters land here as downloadable
              WAV.
            </p>
            <ul className="mt-4 space-y-3">
              {bookings.map((item) => (
                <li key={item.id} className="rounded-2xl border border-line bg-panel p-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-semibold text-foreground">{item.projectTitle}</p>
                      <p className="mt-1 text-sm text-secondary">
                        {item.packageName}
                        {item.rush ? " · Rush" : ""}
                      </p>
                      <p className="mt-1 text-sm text-muted">
                        Payment: {item.payment === "deposit" ? "50% Deposit Paid" : "Paid in Full"}
                      </p>
                    </div>
                    <MixStatusBadge status={item.status} />
                  </div>
                  {item.notes ? (
                    <p className="mt-3 text-sm leading-6 text-secondary">
                      <span className="font-semibold text-foreground">Mixing notes: </span>
                      {item.notes}
                    </p>
                  ) : null}
                  {item.editingNotes ? (
                    <p className="mt-2 text-sm leading-6 text-secondary">
                      <span className="font-semibold text-foreground">Editing notes: </span>
                      {item.editingNotes}
                    </p>
                  ) : null}
                  {item.referenceUrl ? (
                    <p className="mt-2 text-sm">
                      <span className="font-semibold text-foreground">Reference: </span>
                      <a
                        href={item.referenceUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="break-all font-semibold text-gold hover:underline"
                      >
                        {item.referenceUrl}
                      </a>
                    </p>
                  ) : null}
                  <div className="mt-3 flex flex-wrap gap-3">
                    {item.masterHref ? (
                      <a href={item.masterHref} className={cx(primaryButton, "h-9 px-3")} download>
                        Download master
                      </a>
                    ) : (
                      <span className={cx(ghostButton, "pointer-events-none opacity-70")}>In queue</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          </section>
        </div>
      ) : null}

      {tab === "history" ? (
        <div className="mt-6 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <input
              value={historyQuery}
              onChange={(event) => setHistoryQuery(event.target.value)}
              placeholder="Search activity"
              className="h-10 min-w-[12rem] flex-1 rounded-full border border-line bg-canvas px-3 text-sm outline-none focus:border-gold"
            />
          </div>
          <div className="flex gap-2 overflow-x-auto pb-1">
            {HISTORY_FILTERS.map((filter) => (
              <button
                key={filter.id}
                type="button"
                onClick={() => setHistoryFilter(filter.id)}
                className={cx(
                  "shrink-0 rounded-full border px-3 py-1.5 text-xs font-semibold",
                  historyFilter === filter.id
                    ? "border-gold bg-gold text-white"
                    : "border-line bg-panel text-secondary hover:text-foreground",
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>
          <ul className="space-y-2">
            {history.map((event) => (
              <li key={event.id} className="rounded-2xl border border-line bg-panel px-4 py-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-foreground">{event.title}</p>
                  <time className="text-xs text-muted" dateTime={event.at}>
                    {formatStamp(event.at)}
                  </time>
                </div>
                <p className="mt-1 text-sm text-secondary">{event.detail}</p>
                <p className="mt-1 text-[11px] tracking-wide text-muted uppercase">{event.kind}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {tab === "account" ? <StudioAccountPanel /> : null}
    </div>
  );
}

function StudioAccountPanel() {
  const { user, setTier } = useAuth();
  const [tierNote, setTierNote] = useState("");

  if (!user) return null;

  return (
    <div className="mt-6 max-w-xl space-y-5">
      <div className="rounded-2xl border border-line bg-panel p-5">
        <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Profile snapshot</p>
        <p className="mt-2 font-display text-xl font-semibold text-foreground">{user.displayName}</p>
        <p className="mt-1 text-sm text-secondary">
          {user.artistName}
          {user.daw ? ` · ${user.daw}` : ""}
        </p>
        <p className="mt-1 text-sm text-muted">{user.email}</p>
        <Link href="/account" className={cx(primaryButton, "mt-4")}>
          Open Profile & Settings
        </Link>
      </div>

      <div className="rounded-2xl border border-line bg-panel p-5">
        <p className="text-xs font-semibold tracking-[0.16em] text-muted uppercase">Membership tier</p>
        <p className="mt-2 font-display text-xl font-semibold text-foreground">
          {ACCOUNT_TIERS.find((tier) => tier.id === user.tier)?.name ?? "Free"}
        </p>
        <ul className="mt-4 space-y-2">
          {ACCOUNT_TIERS.map((tier) => (
            <li key={tier.id}>
              <button
                type="button"
                disabled={user.tier === tier.id}
                onClick={() => {
                  void setTier(tier.id).then(({ stubCheckout }) => {
                    setTierNote(
                      stubCheckout
                        ? `${tier.name} selected — Stripe stubbed; change logged to History.`
                        : "Switched to Free — logged to History.",
                    );
                  });
                }}
                className={cx(
                  "flex w-full items-center justify-between rounded-xl border px-3 py-3 text-left text-sm disabled:opacity-80",
                  user.tier === tier.id ? "border-gold bg-canvas" : "border-line bg-canvas hover:border-gold/50",
                )}
              >
                <span>
                  <span className="font-semibold text-foreground">{tier.name}</span>
                  <span className="mt-0.5 block text-xs text-muted">{tier.tagline}</span>
                </span>
                <span className="font-semibold text-gold">{tier.price === 0 ? "$0" : `$${tier.price}/mo`}</span>
              </button>
            </li>
          ))}
        </ul>
        {tierNote ? (
          <div className="mt-3">
            <Banner tone="ok">{tierNote}</Banner>
          </div>
        ) : null}
        <Link href="/members" className="mt-4 inline-flex text-sm text-gold hover:underline">
          Compare memberships
        </Link>
      </div>
    </div>
  );
}

function SupportCards() {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="rounded-2xl border border-line bg-panel p-5">
        <h3 className="font-display text-lg font-semibold text-foreground">Getting started</h3>
        <p className="mt-2 text-sm leading-6 text-secondary">
          Library holds your licensed 24-bit WAV (and stems) downloads for Pro Tools, FL Studio, Ableton Live, Logic
          Pro, Studio One, and Cubase. Orders keeps receipts. Submissions tracks Listen & React plus mix bookings.
          History logs every activity.
        </p>
        <Link href="/beats" className="mt-3 inline-flex text-sm font-semibold text-gold hover:underline">
          Browse beats
        </Link>
      </div>
      <div className="rounded-2xl border border-line bg-panel p-5">
        <h3 className="font-display text-lg font-semibold text-foreground">Help with an order</h3>
        <p className="mt-2 text-sm leading-6 text-secondary">
          Missing a WAV download or need a receipt resent? Email 10ktjaybooking@gmail.com within 24 hours for
          corrupt-file replacements, and include your order number. See /refund-policy and /licensing for full terms.
        </p>
        <a href="#contact" className="mt-3 inline-flex text-sm font-semibold text-gold hover:underline">
          Contact support
        </a>
      </div>
    </div>
  );
}

function StatusBadge({ status }: { status: "Queued" | "Live" | "Reviewed" }) {
  const styles =
    status === "Queued"
      ? "border-gold/40 bg-gold/10 text-gold"
      : status === "Live"
        ? "border-studio/50 bg-studio/10 text-studio"
        : "border-line bg-canvas text-muted";
  return <span className={cx("rounded-full border px-2.5 py-1 text-xs font-semibold", styles)}>{status}</span>;
}

function MixStatusBadge({
  status,
}: {
  status: "Awaiting Stems" | "In Progress" | "Revision" | "Delivered";
}) {
  const styles =
    status === "Delivered"
      ? "border-gold/40 bg-gold/10 text-gold"
      : status === "In Progress"
        ? "border-studio/50 bg-studio/10 text-studio"
        : "border-line bg-canvas text-secondary";
  return <span className={cx("rounded-full border px-2.5 py-1 text-xs font-semibold", styles)}>{status}</span>;
}

function formatStamp(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
