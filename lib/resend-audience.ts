import { Resend } from "resend";

/** Add a signup to the Resend audience when RESEND_AUDIENCE_ID is set. Never throws. */
export async function addResendAudienceContact(email: string) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const audienceId = process.env.RESEND_AUDIENCE_ID?.trim();
  const normalized = email.trim().toLowerCase();
  if (!normalized) return { ok: false as const, skipped: true as const, error: "Missing email." };
  if (!apiKey || !audienceId) {
    console.info("[resend:audience:stub]", { email: normalized, audience: Boolean(audienceId) });
    return { ok: true as const, stubbed: true as const };
  }
  try {
    const resend = new Resend(apiKey);
    const { error } = await resend.contacts.create({
      email: normalized,
      audienceId,
      unsubscribed: false,
    });
    if (error) {
      if (/already exists|duplicate|conflict/i.test(error.message)) {
        return { ok: true as const, stubbed: false as const, already: true as const };
      }
      console.error("[resend:audience]", error.message);
      return { ok: false as const, stubbed: false as const, error: error.message };
    }
    return { ok: true as const, stubbed: false as const };
  } catch (err) {
    const message = err instanceof Error ? err.message : "Resend audience request failed.";
    console.error("[resend:audience]", message);
    return { ok: false as const, stubbed: false as const, error: message };
  }
}
