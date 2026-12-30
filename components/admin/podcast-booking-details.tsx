import type { ReactNode } from "react";
import { cx } from "@/lib/format";
import type { PodcastBookingSummary } from "@/lib/podcast";

export function PodcastBookingTag() {
  return (
    <span className="mb-1 inline-flex rounded-full bg-[#E11D2E]/20 px-2 py-0.5 text-[10px] font-bold tracking-wide text-[#FF8FA3] uppercase">
      Podcast Editing
    </span>
  );
}

export function PodcastBookingDetails({
  summary,
  clientName,
  clientEmail,
}: {
  summary: PodcastBookingSummary;
  clientName?: string | null;
  clientEmail?: string | null;
}) {
  const linkClass = "break-all font-semibold text-[#FF5C7C] hover:underline";
  const rows: Array<[string, ReactNode]> = [
    ["Service", summary.groupLabel],
    [
      "Payment",
      <span key="pay" className={cx("font-semibold", summary.paid ? "text-emerald-300" : "text-amber-200")}>
        {summary.paymentStatus}
        {summary.balanceDue ? ` · ${summary.balanceDue} balance due` : ""}
      </span>,
    ],
    [
      "Contact",
      <span key="contact">
        {clientName || "Client"}
        {clientEmail ? (
          <>
            {" · "}
            <a href={`mailto:${clientEmail}`} className={linkClass}>
              {clientEmail}
            </a>
          </>
        ) : null}
      </span>,
    ],
    [
      "Files",
      summary.filesUrl ? (
        <span key="files" className="block space-y-1">
          <a href={summary.filesUrl} target="_blank" rel="noreferrer" className={cx("block", linkClass)}>
            {summary.filesLabel}
          </a>
          {summary.extraLink ? (
            <a href={summary.extraLink} target="_blank" rel="noreferrer" className={cx("block", linkClass)}>
              {summary.extraLink}
            </a>
          ) : null}
        </span>
      ) : (
        "No files yet"
      ),
    ],
    ["Add-ons", summary.addons.length ? summary.addons.join(" · ") : "None"],
  ];
  if (summary.turnaround) rows.push(["Turnaround", summary.turnaround]);
  if (summary.revisions) rows.push(["Revisions", summary.revisions]);
  if (summary.desiredDate) rows.push(["Delivery date", summary.desiredDate]);

  return (
    <dl className="mt-3 grid gap-x-4 gap-y-1.5 rounded-xl border border-white/10 bg-black/25 p-3 text-sm sm:grid-cols-[8rem_minmax(0,1fr)]">
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-xs font-semibold tracking-wide text-[#A1A1AA] uppercase sm:pt-0.5">{label}</dt>
          <dd className="mb-1.5 min-w-0 text-[#F3F4F6] sm:mb-0">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
