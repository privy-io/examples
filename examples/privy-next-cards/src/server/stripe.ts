/**
 * Minimal Stripe REST helper for the demo's route handlers. Server-only: it reads the Stripe
 * **secret** key, which must never reach the browser.
 */
const STRIPE_API = "https://api.stripe.com/v1";

/**
 * Shared Payment Tokens and PaymentMethods from Issuing cards are preview features, so every call
 * pins a preview API version.
 */
export const STRIPE_PREVIEW_VERSION = "2026-06-24.preview";

export type StripeError = {
  type?: string;
  code?: string;
  param?: string;
  message?: string;
  request_log_url?: string;
};

export type StripeResult<T> =
  | { ok: true; status: number; body: T }
  | { ok: false; status: number; error: StripeError };

/**
 * The secret key, if it is a test-mode key. These routes create spend, so refuse anything that
 * could touch real money rather than relying on Stripe to reject it.
 */
export const getTestModeSecretKey = ():
  | { ok: true; key: string }
  | { ok: false; error: string } => {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key) return { ok: false, error: "STRIPE_SECRET_KEY is not set. See the README." };
  if (!/^(sk|rk)_test_/.test(key)) {
    return { ok: false, error: "Refusing to run: STRIPE_SECRET_KEY is not a test-mode key." };
  }
  return { ok: true, key };
};

/**
 * A key for the agent payment routes. Test-mode keys always pass; live keys only with
 * `AGENT_TOKEN_ALLOW_LIVE=true`.
 *
 * Any live `POST /v1/shared_payment/issued_tokens` from a Visa card can make Stripe attempt
 * agentic-token enrollment with the issuing account's Visa token requestor ID (TRID), whether or not
 * the request asks for one. So live stays off unless someone opts in deliberately, once Stripe has
 * confirmed the account is ready for it.
 */
export const getAgentPaymentsSecretKey = (
  envName: "STRIPE_SECRET_KEY" | "AGENT_SELLER_STRIPE_SECRET_KEY",
): { ok: true; key: string; livemode: boolean } | { ok: false; error: string } => {
  const key = process.env[envName];
  if (!key) return { ok: false, error: `${envName} is not set. See the README.` };
  if (/^(sk|rk)_test_/.test(key)) return { ok: true, key, livemode: false };
  if (!/^(sk|rk)_live_/.test(key)) return { ok: false, error: `${envName} is not a Stripe secret key.` };
  if (process.env.AGENT_TOKEN_ALLOW_LIVE !== "true") {
    return {
      ok: false,
      error: `Refusing to run: ${envName} is a live key and AGENT_TOKEN_ALLOW_LIVE is not "true". Live tokens may use the account's Visa TRID; see the README.`,
    };
  }
  return { ok: true, key, livemode: true };
};

export const stripePost = async <T>({
  path,
  secretKey,
  fields = {},
  idempotencyKey,
}: {
  path: string;
  secretKey: string;
  fields?: Record<string, string>;
  idempotencyKey?: string;
}): Promise<StripeResult<T>> => {
  const response = await fetch(`${STRIPE_API}${path}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Content-Type": "application/x-www-form-urlencoded",
      "Stripe-Version": STRIPE_PREVIEW_VERSION,
      ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}),
    },
    body: new URLSearchParams(fields).toString(),
  });

  return toResult<T>(response);
};

export const stripeGet = async <T>({
  path,
  secretKey,
}: {
  path: string;
  secretKey: string;
}): Promise<StripeResult<T>> => {
  const response = await fetch(`${STRIPE_API}${path}`, {
    headers: {
      Authorization: `Bearer ${secretKey}`,
      "Stripe-Version": STRIPE_PREVIEW_VERSION,
    },
  });

  return toResult<T>(response);
};

const toResult = async <T>(response: Response): Promise<StripeResult<T>> => {
  const body = await response.json().catch(() => null);
  if (!response.ok) {
    return { ok: false, status: response.status, error: body?.error ?? { message: "Stripe request failed" } };
  }
  return { ok: true, status: response.status, body: body as T };
};
