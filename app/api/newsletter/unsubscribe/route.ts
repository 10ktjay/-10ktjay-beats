import { BRAND_NAME } from "@/lib/brand";
import { markUnsubscribedByToken } from "@/lib/newsletter-subscribers";
import { getConfiguredSiteUrl } from "@/lib/site-url";

function page(title: string, body: string, status = 200) {
  const siteUrl = getConfiguredSiteUrl();
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8"/>
  <meta name="viewport" content="width=device-width, initial-scale=1"/>
  <title>${title} · ${BRAND_NAME}</title>
</head>
<body style="margin:0;background:#0D0D0D;color:#E5E7EB;font-family:Arial,Helvetica,sans-serif;">
  <main style="max-width:480px;margin:64px auto;padding:24px;border:1px solid #2A2A2A;background:#121212;">
    <p style="margin:0 0 12px;font-size:14px;font-weight:700;letter-spacing:0.04em;color:#E11D2E;">${BRAND_NAME}</p>
    <h1 style="margin:0 0 12px;font-size:22px;color:#FFFFFF;">${title}</h1>
    <p style="margin:0 0 20px;line-height:1.6;color:#D1D5DB;">${body}</p>
    <a href="${siteUrl}" style="color:#E11D2E;">Back to site</a>
  </main>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" },
  });
}

async function handleUnsubscribe(token: string | null) {
  if (!token || token === "test") {
    return page("Unsubscribe", "This was a test link. No subscriber was changed.", 200);
  }
  const result = await markUnsubscribedByToken(token);
  if (!result.ok) {
    return page("Unsubscribe", result.error, 400);
  }
  return page("You’re unsubscribed", "You won’t receive future newsletter broadcasts from this list.");
}

export async function GET(request: Request) {
  const token = new URL(request.url).searchParams.get("token");
  return handleUnsubscribe(token);
}

export async function POST(request: Request) {
  const contentType = request.headers.get("content-type") || "";
  let token: string | null = null;
  if (contentType.includes("application/json")) {
    const body = (await request.json().catch(() => null)) as { token?: unknown } | null;
    token = typeof body?.token === "string" ? body.token : null;
  } else {
    const form = await request.formData().catch(() => null);
    const value = form?.get("token");
    token = typeof value === "string" ? value : null;
  }
  if (!token) {
    token = new URL(request.url).searchParams.get("token");
  }
  return handleUnsubscribe(token);
}
