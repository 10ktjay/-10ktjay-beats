import { AGREEMENT_TITLE, BALANCE_POLICY, DEPOSIT_POLICY } from "@/lib/studio/config";

export type ServiceAgreement = { version: string; title: string; body: string; effectiveAt: string };

export const DEFAULT_AGREEMENT: ServiceAgreement = {
  version: "1.0",
  title: AGREEMENT_TITLE,
  effectiveAt: "2026-12-30T05:00:00.000Z",
  body: `This agreement is between you ("Client") and 10K UNDERGROUNDMIX ("Studio") for the studio service you book on 10kundergroundmix.com.

## 1. Deposits are non-refundable
Every Video & clips, Mixing & mastering, and Podcast Editing booking requires a 50% deposit at checkout. You may choose to pay in full instead. ${DEPOSIT_POLICY} If you pay in full, the first 50% is treated as the deposit and is equally non-refundable. The unearned half is returned if you cancel at least 72 hours before the booked date and work has not started. Rush fees are refundable when the Studio misses the rush window.

## 2. Balance due before release
${BALANCE_POLICY} The Studio may hold final files until the balance is paid in full.

## 3. Preview-only streaming
Before the balance is paid, the Studio may share a preview for streaming only. You may not download, record, copy, publish, or distribute a preview. Rights to use the final files begin only after full payment.

## 4. Client footage and files
You supply all audio, stems, footage, and other source material. Video and podcast services edit client-supplied footage only and do not include on-location filming. Turnaround begins once the deposit is paid and all required files have arrived. Keep your own backup of everything you send.

## 5. Podcast turnaround
Standard turnaround is up to 5–10 business days across all Podcast Editing tiers (audio-only, video-only, and bundles). Turnaround for other services is shown on each package at booking.

## 6. Revisions
Each package includes the number of revisions shown at booking. Send all notes for a round together through your booking page. Extra revisions are +$25.00 each, or the price shown at booking. New material or a change of direction after work starts may be quoted as a new project.

## 7. Queue Skip vs. Rush
Queue Skip moves your files to the front of the intake queue only and does not shorten the turnaround clock on its own. Rush Turnaround is a separate add-on for faster delivery. Select both for front-of-line intake and faster delivery.

## 8. 30-day file retention
Final files are retained in R2 storage for 30 days after full payment. Download and back them up within that window. The Studio is not responsible for files that are no longer available afterward.

## 9. Scheduling and calls
Session times are in Eastern Time (America/New_York). Calls are optional. The Studio may reschedule a session with notice when needed.

## 10. Client rights and licensing warranty
You warrant that you own or have licensed all music, samples, beats, footage, images, logos, voices, and likenesses in the material you provide, and that you have permission from everyone who appears or is heard in it. Studio services do not include copyright or sample clearance. You are responsible for claims arising from material you supply.

## 11. Electronic signature
By checking the agreement box and typing your full legal name, you sign this agreement electronically. The Studio records the agreement version, your name, email, the time, your IP address, and your browser details as proof of acceptance.`,
};

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " ", mdash: "—", ndash: "–" };

/**
 * Normalize agreement source to plain Markdown. HTML is reduced to text and
 * Markdown structure, and the renderer never injects raw HTML.
 */
export function sanitizeAgreementBody(input: string) {
  let text = input.replace(/\r\n?/g, "\n");
  text = text.replace(/<!--[\s\S]*?(-->|$)/g, "");
  text = text.replace(/<(script|style|iframe|object|embed|svg|math|template|noscript|textarea|title)\b[\s\S]*?(<\/\1\s*>|$)/gi, "");
  text = text
    .replace(/<h[1-6]\b[^>]*>([\s\S]*?)<\/h[1-6]\s*>/gi, "\n\n## $1\n\n")
    .replace(/<li\b[^>]*>/gi, "\n- ")
    .replace(/<\/?(strong|b)\b[^>]*>/gi, "**")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|ul|ol|section|article|blockquote|tr)\s*>/gi, "\n\n")
    .replace(/<a\b[^>]*href\s*=\s*["']([^"']*)["'][^>]*>([\s\S]*?)<\/a\s*>/gi, (_, href: string, label: string) =>
      safeAgreementHref(href) ? `[${label}](${href})` : label,
    );
  let previous = "";
  while (previous !== text) {
    previous = text;
    text = text.replace(/<\/?[a-z!/?][^>]*>?/gi, "");
  }
  text = text.replace(/&(amp|lt|gt|quot|#39|apos|nbsp|mdash|ndash);/gi, (_, e: string) => ENTITIES[e.toLowerCase()] ?? "");
  text = text.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (whole, label: string, href: string) => (safeAgreementHref(href) ? whole : label));
  return text.replace(/\n{3,}/g, "\n\n").trim();
}

export function safeAgreementHref(href: string) {
  const value = href.trim();
  if (/^\/(?!\/)[^\s\\]*$/.test(value)) return value;
  if (/^mailto:[^\s<>"]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export type AgreementBlock = { kind: "h" | "p"; text: string } | { kind: "ul"; items: string[] };

export function parseAgreement(body: string): AgreementBlock[] {
  const blocks: AgreementBlock[] = [];
  let para: string[] = [];
  let list: string[] = [];
  const flush = () => {
    if (para.length) blocks.push({ kind: "p", text: para.join(" ") });
    if (list.length) blocks.push({ kind: "ul", items: list });
    para = [];
    list = [];
  };
  for (const raw of sanitizeAgreementBody(body).split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const item = /^[-*]\s+(.*)$/.exec(line);
    if (heading) {
      flush();
      blocks.push({ kind: "h", text: heading[1] });
    } else if (item) {
      if (para.length) flush();
      list.push(item[1]);
    } else {
      if (list.length) flush();
      para.push(line);
    }
  }
  flush();
  return blocks;
}

export function nextAgreementVersion(current: string) {
  const m = /^(\d+)\.(\d+)$/.exec(current);
  if (m) return `${m[1]}.${Number(m[2]) + 1}`;
  const n = /^(\d+)$/.exec(current);
  return n ? `${Number(n[1]) + 1}` : `${current}.1`;
}
