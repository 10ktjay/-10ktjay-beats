import { MASTER_OWNER_EMAIL } from "@/lib/auth/master-owner";
import { rateLimit, clientIp } from "@/lib/rate-limit";
import { sendEmail } from "@/lib/resend";

const alerted = new Map<string, number>();

export function ownerAlertEmail() {
  return process.env.OWNER_ALERT_EMAIL?.trim() || MASTER_OWNER_EMAIL;
}

function isPrivateHost(hostname: string) {
  const host = hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return true;
  if (host === "0.0.0.0" || host === "::1" || host === "metadata.google.internal") return true;
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!ipv4) return false;
  const parts = ipv4.slice(1).map(Number);
  if (parts.some((n) => n > 255)) return true;
  const [a, b] = parts;
  if (a === 10 || a === 127 || a === 0) return true;
  if (a === 169 && b === 254) return true;
  if (a === 192 && b === 168) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  return false;
}

/** HTTPS webhooks only. Refuses localhost, link-local, and private addresses. */
export function safeAlertWebhookUrl(raw: string | undefined) {
  const value = raw?.trim();
  if (!value) return null;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  if (url.username || url.password) return null;
  if (isPrivateHost(url.hostname)) return null;
  return url;
}

export async function sendOwnerAlert(input: { kind: string; subject: string; text: string; to?: string }) {
  const to = input.to || ownerAlertEmail();
  await sendEmail({
    to,
    subject: input.subject.slice(0, 180),
    text: input.text.slice(0, 8000),
  }).catch((err) => console.error("[alert:email]", err instanceof Error ? err.message : err));

  const hook = safeAlertWebhookUrl(process.env.OWNER_ALERT_WEBHOOK_URL);
  if (!hook) return;
  await fetch(hook, {
    method: "POST",
    redirect: "manual",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      kind: input.kind,
      subject: input.subject,
      text: input.text.slice(0, 4000),
      at: new Date().toISOString(),
    }),
  }).catch((err) => console.error("[alert:webhook]", err instanceof Error ? err.message : err));
}

/** Alert once per IP per 10 minutes after repeated failed admin/owner auth. */
export async function noteFailedAdminAuth(request: Request | undefined, reason: string) {
  try {
    const ip = request ? clientIp(request) : "unknown";
    const key = `admin-auth-fail:${ip}`;
    const result = rateLimit(key, 5, 10 * 60 * 1000);
    if (result.ok) return;
    const now = Date.now();
    const last = alerted.get(key) ?? 0;
    if (now - last < 10 * 60 * 1000) return;
    alerted.set(key, now);
    await sendOwnerAlert({
      kind: "auth_failures",
      subject: "Repeated failed admin or owner sign-in",
      text: [
        "Several admin or owner API calls failed authentication from the same address.",
        "",
        `Reason: ${reason}`,
        `Address: ${ip}`,
        "No passwords or tokens are included in this alert.",
      ].join("\n"),
    });
  } catch (err) {
    console.error("[alert:auth]", err instanceof Error ? err.message : err);
  }
}

export function digestWindowDays() {
  return process.env.OWNER_DIGEST_CADENCE === "daily" ? 1 : 7;
}
