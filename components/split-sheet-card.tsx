"use client";

import { useState } from "react";
import {
  BEFORE_RELEASE_CHECKLIST,
  buildSplitSheet,
  formatPublishDate,
  splitSheetPlainText,
  type SplitSheet,
} from "@/lib/rights";
import { cx } from "@/lib/format";
import type { OrderRecord } from "@/lib/account-data";
import { ghostButton, primaryButton } from "@/components/ui";

export function SplitSheetCard({
  order,
  artistName,
  defaultOpen = false,
}: {
  order: OrderRecord;
  artistName?: string;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const [copied, setCopied] = useState(false);
  const sheet = buildSplitSheet({ order, artistName });

  async function onCopy() {
    try {
      await navigator.clipboard.writeText(splitSheetPlainText(sheet));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  }

  function onPrint() {
    const text = splitSheetPlainText(sheet);
    const popup = window.open("", "_blank", "noopener,noreferrer,width=720,height=900");
    if (!popup) return;
    popup.document.write(
      `<!doctype html><html><head><title>${escapeHtml(sheet.orderId)} Split Sheet</title>
      <style>
        body{font-family:ui-sans-serif,system-ui,sans-serif;padding:32px;color:#111;line-height:1.5;white-space:pre-wrap}
        h1{font-size:18px;margin:0 0 16px}
      </style></head><body><h1>Split Sheet & License Summary</h1><pre>${escapeHtml(text)}</pre></body></html>`,
    );
    popup.document.close();
    popup.focus();
    popup.print();
  }

  return (
    <div className="rounded-2xl border border-line bg-panel print:border-black print:bg-white print:text-black">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-3">
        <div>
          <p className="text-xs font-semibold tracking-wide text-gold uppercase">Split Sheet & License Summary</p>
          <p className="mt-1 text-sm text-secondary">
            {sheet.title} · {sheet.licenseName}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" className={ghostButton} onClick={() => setOpen((value) => !value)}>
            {open ? "Hide" : "View"}
          </button>
          <button type="button" className={ghostButton} onClick={() => void onCopy()}>
            {copied ? "Copied" : "Copy"}
          </button>
          <button type="button" className={cx(primaryButton, "h-9 px-3")} onClick={onPrint}>
            Print
          </button>
        </div>
      </div>

      {open ? <SplitSheetBody sheet={sheet} /> : null}
    </div>
  );
}

function SplitSheetBody({ sheet }: { sheet: SplitSheet }) {
  return (
    <div className="space-y-5 px-4 py-4 text-sm">
      <div className="grid gap-3 sm:grid-cols-2">
        <Meta label="Order" value={sheet.orderId} />
        <Meta label="Order / upload date" value={sheet.orderDate} />
        {sheet.publishedAt ? (
          <Meta label="Beat first published" value={formatPublishDate(sheet.publishedAt)} />
        ) : null}
        <Meta label="Required credit" value={sheet.credit} />
        <Meta label="Advance / lease fee" value={sheet.advance} />
        <Meta label="Master royalty / points" value={sheet.masterRoyalty} />
      </div>

      <p className="text-xs leading-5 text-muted">
        Publication trail: the order/upload timestamp above is a store record only — not a substitute for U.S. Copyright
        Office registration.
      </p>

      <div className="grid gap-4 lg:grid-cols-2">
        <ShareTable title="Master (sound recording)" rows={sheet.master} />
        <ShareTable title="Composition (song)" rows={sheet.composition} />
      </div>

      <div>
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Usage caps</h3>
        <ul className="mt-2 space-y-1.5 border border-line bg-canvas px-3 py-3">
          {sheet.usage.map((spec) => (
            <li key={spec.label} className="flex justify-between gap-3 text-secondary">
              <span>{spec.label}</span>
              <span className="text-right text-foreground">{spec.value}</span>
            </li>
          ))}
        </ul>
      </div>

      <div>
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">Before you release</h3>
        <ol className="mt-2 list-decimal space-y-2 border border-line bg-canvas px-8 py-3 text-secondary">
          {BEFORE_RELEASE_CHECKLIST.map((item) => (
            <li key={item} className="leading-6">
              {item}
            </li>
          ))}
        </ol>
      </div>

      {sheet.exclusiveNote ? (
        <p className="border border-gold/40 bg-canvas px-3 py-3 text-xs leading-5 text-secondary">{sheet.exclusiveNote}</p>
      ) : null}

      <p className="text-[11px] leading-5 text-muted">
        Educational summary and template only — not legal advice. Lock signed paper before you distribute.
      </p>
    </div>
  );
}

function ShareTable({
  title,
  rows,
}: {
  title: string;
  rows: SplitSheet["master"];
}) {
  const total = rows.reduce((sum, row) => sum + row.percent, 0);
  return (
    <div>
      <div className="mb-2 flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold tracking-wide text-muted uppercase">{title}</h3>
        <span className={cx("text-xs font-semibold", total === 100 ? "text-gold" : "text-studio")}>{total}%</span>
      </div>
      <ul className="space-y-2 border border-line bg-canvas px-3 py-3">
        {rows.map((row) => (
          <li key={`${row.side}-${row.name}-${row.role}`} className="flex justify-between gap-3">
            <span>
              <span className="font-semibold text-foreground">{row.name}</span>
              <span className="mt-0.5 block text-xs text-muted">{row.role}</span>
            </span>
            <span className="font-semibold text-gold">{row.percent}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Meta({ label, value }: { label: string; value: string }) {
  return (
    <div className="border border-line bg-canvas px-3 py-2">
      <p className="text-[11px] tracking-wide text-muted uppercase">{label}</p>
      <p className="mt-1 text-sm leading-5 text-foreground">{value}</p>
    </div>
  );
}

function escapeHtml(value: string) {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}
