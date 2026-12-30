/** Normalize Supabase Auth / PostgREST / unknown throwables into a user-facing string. */
export function formatAuthError(err: unknown, fallback = "Could not authenticate."): string {
  if (err == null) return fallback;

  if (typeof err === "string" && err.trim()) return err.trim();

  if (err instanceof Error && err.message.trim()) {
    return friendlyAuthMessage(err.message);
  }

  if (typeof err === "object") {
    const record = err as {
      message?: unknown;
      error_description?: unknown;
      msg?: unknown;
      code?: unknown;
      status?: unknown;
    };
    const raw =
      (typeof record.message === "string" && record.message) ||
      (typeof record.error_description === "string" && record.error_description) ||
      (typeof record.msg === "string" && record.msg) ||
      "";
    if (raw.trim()) return friendlyAuthMessage(raw);
  }

  return fallback;
}

export function friendlyAuthMessage(message: string): string {
  const normalized = message.trim();
  const lower = normalized.toLowerCase();

  if (
    lower.includes("already registered") ||
    lower.includes("already been registered") ||
    lower.includes("user already exists") ||
    lower.includes("email address is already")
  ) {
    return "An account with this email already exists—try signing in.";
  }

  if (lower.includes("invalid login credentials") || lower.includes("invalid email or password")) {
    return "Wrong email or password. Try again or reset your password.";
  }

  if (lower.includes("email not confirmed") || lower.includes("not confirmed")) {
    return "Confirm your email from the link we sent, then sign in.";
  }

  if (lower.includes("rate limit") || lower.includes("too many requests") || lower.includes("over_email_send_rate_limit")) {
    return "Too many attempts. Wait a minute and try again.";
  }

  // Remap only a true 8-character minimum. weak_password / "at least 12
  // characters" / complexity rules must keep the original Auth message.
  if (
    lower.includes("password") &&
    /\b8\s*characters\b/.test(lower) &&
    /(at least|minimum|too short|short)/.test(lower) &&
    !/\b(?:[679]|\d{2,})\s*characters\b/.test(lower) &&
    !/(contain at least one character|character of each)/.test(lower)
  ) {
    return "Password must be at least 8 characters.";
  }

  if (lower.includes("signup is disabled") || lower.includes("signups not allowed")) {
    return "New signups are temporarily closed. Email support if you need an account.";
  }

  // PostgREST / RLS failures after auth — keep readable, not opaque.
  if (lower.includes("row-level security") || lower.includes("violates row-level security")) {
    return "Account was created, but saving your profile was blocked. Try signing in—if it fails, contact support.";
  }

  return normalized || "Could not authenticate.";
}

export class EmailConfirmRequiredError extends Error {
  readonly email: string;

  constructor(email: string) {
    super("Check your email to confirm your account, then sign in.");
    this.name = "EmailConfirmRequiredError";
    this.email = email;
  }
}
