import Stripe from "stripe";

let stripeSingleton: Stripe | null = null;

export function isStripeConfigured() {
  return Boolean(process.env.STRIPE_SECRET_KEY?.trim());
}

export function getStripe(): Stripe | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  if (!stripeSingleton) {
    stripeSingleton = new Stripe(key, {
      apiVersion: "2026-12-16.endive",
      typescript: true,
    });
  }
  return stripeSingleton;
}

export function getMembershipPriceId(tier: "insider" | "vip") {
  if (tier === "insider") {
    return (
      process.env.STRIPE_INSIDER_PRICE_ID?.trim() ||
      process.env.STRIPE_PRICE_INSIDER?.trim() ||
      ""
    );
  }
  return (
    process.env.STRIPE_VIP_PRICE_ID?.trim() ||
    process.env.STRIPE_PRICE_VIP?.trim() ||
    ""
  );
}

export function getSiteUrl(request: Request) {
  const configured = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  if (configured) return configured.replace(/\/$/, "");
  const origin = request.headers.get("origin");
  if (origin) return origin.replace(/\/$/, "");
  const host = request.headers.get("x-forwarded-host") || request.headers.get("host");
  const proto = request.headers.get("x-forwarded-proto") || "http";
  if (host) return `${proto}://${host}`.replace(/\/$/, "");
  return "http://localhost:3000";
}

export function dollarsToCents(amount: number) {
  return Math.round(amount * 100);
}

/** Stripe metadata values max out at 500 characters. */
export function truncateStripeMeta(value: string, max = 490) {
  const text = value.trim();
  if (text.length <= max) return text;
  return `${text.slice(0, max - 1)}…`;
}

export type StripePublicError = {
  status: number;
  /** Safe for the browser */
  error: string;
  /** Detailed message for server logs */
  log: string;
  code?: string;
};

export function mapStripeError(err: unknown, context: string): StripePublicError {
  if (err instanceof Stripe.errors.StripeError) {
    const code = err.code || err.type;
    const log = `[stripe:${context}] ${err.type}${code ? `/${code}` : ""}: ${err.message}`;
    console.error(log, {
      statusCode: err.statusCode,
      requestId: err.requestId,
      param: err.param,
    });

    if (err.type === "StripeAuthenticationError" || code === "api_key_expired") {
      return {
        status: 503,
        error: "Checkout is temporarily unavailable. The studio is refreshing Stripe keys — try again shortly.",
        log,
        code: code || "authentication_error",
      };
    }
    if (err.type === "StripeInvalidRequestError") {
      return {
        status: 400,
        error: "Checkout could not start with the selected items. Check your cart and try again.",
        log,
        code: code || "invalid_request",
      };
    }
    if (err.type === "StripeRateLimitError") {
      return {
        status: 429,
        error: "Checkout is busy. Wait a moment and try again.",
        log,
        code: code || "rate_limit",
      };
    }
    return {
      status: err.statusCode && err.statusCode >= 400 ? err.statusCode : 502,
      error: "Could not start Stripe checkout. Try again in a moment.",
      log,
      code: code || "stripe_error",
    };
  }

  const message = err instanceof Error ? err.message : String(err);
  const log = `[stripe:${context}] unexpected: ${message}`;
  console.error(log);
  return {
    status: 500,
    error: "Could not start checkout. Try again in a moment.",
    log,
  };
}
