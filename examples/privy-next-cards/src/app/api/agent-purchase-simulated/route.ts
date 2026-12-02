import { NextResponse } from "next/server";

import { bearerToken, getOwnedStripeCardId } from "@/server/privy-cards";
import { getTestModeSecretKey, stripeGet, stripePost } from "@/server/stripe";

/**
 * **Sandbox simulation** of the seller charging an agent's Shared Payment Token.
 *
 * The real charge is `/api/agent-purchase`: the seller confirms a PaymentIntent with the token. In
 * test mode that can't reach Stripe Issuing from another account. Stripe only routes a test-mode
 * Issuing card number to Issuing when the charging account issued the card, and declines it as
 * `incorrect_number` everywhere else. A seller is always another account, because Stripe refuses to
 * issue a token to the issuing account's own profile.
 *
 * So this route keeps every step that is real in a sandbox, and simulates only the card network:
 *
 * 1. The seller retrieves the token with its own key, which proves the token is scoped to it.
 *    Retrieving doesn't use the token up.
 * 2. The issuer checks the token's PaymentMethod is the signed-in user's card.
 * 3. Issuing's test helper creates the authorization a seller's charge would, so the card's real
 *    authorization flow (Bridge funding, spending controls) approves or declines it.
 *
 * Stripe doesn't apply the token's limits to a test-helper authorization, so this route checks
 * them itself. In live mode, use `/api/agent-purchase` instead.
 *
 * @see https://docs.stripe.com/api/issuing/authorizations/test-helpers-create
 */

/** Cap the charge so a stray request can't attempt a large one. In cents. */
const MAX_AMOUNT = 10_00;

type GrantedToken = {
  id: string;
  deactivated_at: number | null;
  usage_limits: { currency: string; max_amount: number; expires_at: number } | null;
};

type IssuedToken = { id: string; payment_method: string };

type CardDetails = { last4: string; exp_month: number; exp_year: number };

type Authorization = {
  id: string;
  approved: boolean;
  status: string;
  request_history?: { reason?: string }[];
};

export async function POST(request: Request) {
  const secret = getTestModeSecretKey();
  if (!secret.ok) return NextResponse.json({ error: secret.error }, { status: 400 });

  const sellerKey = process.env.AGENT_SELLER_STRIPE_SECRET_KEY;
  if (!sellerKey) {
    return NextResponse.json(
      { error: "AGENT_SELLER_STRIPE_SECRET_KEY is not set. See the README." },
      { status: 500 },
    );
  }
  if (!/^(sk|rk)_test_/.test(sellerKey)) {
    return NextResponse.json(
      { error: "Refusing to run: AGENT_SELLER_STRIPE_SECRET_KEY is not a test-mode key." },
      { status: 400 },
    );
  }

  const accessToken = bearerToken(request);
  if (!accessToken) return NextResponse.json({ error: "Log in first" }, { status: 401 });

  let payload: { cardId?: unknown; tokenId?: unknown; amount?: unknown };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { cardId, tokenId, amount } = payload;

  if (typeof cardId !== "string" || !cardId) {
    return NextResponse.json({ error: "cardId must be a Privy card id" }, { status: 400 });
  }
  if (typeof tokenId !== "string" || !/^spt_\w+$/.test(tokenId)) {
    return NextResponse.json({ error: "tokenId must be a Shared Payment Token id (spt_…)" }, { status: 400 });
  }
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return NextResponse.json(
      { error: `amount must be an integer in cents, 1–${MAX_AMOUNT}` },
      { status: 400 },
    );
  }

  const owned = await getOwnedStripeCardId({ accessToken, cardId, environment: "sandbox" });
  if (!owned.ok) return NextResponse.json({ error: owned.error }, { status: owned.status });

  const granted = await stripeGet<GrantedToken>({
    path: `/shared_payment/granted_tokens/${tokenId}`,
    secretKey: sellerKey,
  });
  if (!granted.ok) {
    return NextResponse.json(
      { error: "The seller can't use this token", stripe: granted.error },
      { status: granted.status },
    );
  }
  const limits = granted.body.usage_limits;
  if (granted.body.deactivated_at) {
    return NextResponse.json({ error: "The token is already used up or revoked" }, { status: 409 });
  }
  if (!limits || limits.currency !== "usd" || amount > limits.max_amount) {
    return NextResponse.json({ error: "The amount is above the token's limit" }, { status: 402 });
  }
  if (limits.expires_at * 1000 <= Date.now()) {
    return NextResponse.json({ error: "The token has expired" }, { status: 409 });
  }

  const issued = await stripeGet<IssuedToken>({
    path: `/shared_payment/issued_tokens/${tokenId}`,
    secretKey: secret.key,
  });
  if (!issued.ok) {
    return NextResponse.json(
      { error: "This token wasn't issued from this account", stripe: issued.error },
      { status: issued.status },
    );
  }

  // A PaymentMethod from `card[issuing_card]` doesn't name its Issuing card, so match on the card.
  const [paymentMethod, card] = await Promise.all([
    stripeGet<{ card?: CardDetails }>({
      path: `/payment_methods/${issued.body.payment_method}`,
      secretKey: secret.key,
    }),
    stripeGet<CardDetails>({ path: `/issuing/cards/${owned.stripeCardId}`, secretKey: secret.key }),
  ]);
  if (!paymentMethod.ok || !card.ok) {
    return NextResponse.json({ error: "Could not load the token's card" }, { status: 502 });
  }
  const tokenCard = paymentMethod.body.card;
  if (
    tokenCard?.last4 !== card.body.last4 ||
    tokenCard.exp_month !== card.body.exp_month ||
    tokenCard.exp_year !== card.body.exp_year
  ) {
    return NextResponse.json({ error: "This token wasn't created from this card" }, { status: 403 });
  }

  const authorization = await stripePost<Authorization>({
    path: "/test_helpers/issuing/authorizations",
    secretKey: secret.key,
    fields: {
      card: owned.stripeCardId,
      amount: String(amount),
      currency: "usd",
      "merchant_data[name]": "Agent seller (sandbox simulation)",
      "merchant_data[category]": "computer_software_stores",
    },
  });
  if (!authorization.ok) {
    return NextResponse.json(
      { error: "Stripe rejected the simulated authorization", stripe: authorization.error },
      { status: authorization.status },
    );
  }

  const { id, approved, status, request_history } = authorization.body;
  if (!approved) {
    return NextResponse.json({
      simulated: true,
      authorizationId: id,
      approved: false,
      captured: false,
      status,
      declineReason: request_history?.[0]?.reason ?? null,
    });
  }

  const capture = await stripePost<{ status: string }>({
    path: `/test_helpers/issuing/authorizations/${id}/capture`,
    secretKey: secret.key,
  });
  return NextResponse.json({
    simulated: true,
    authorizationId: id,
    approved: true,
    captured: capture.ok,
    status: capture.ok ? capture.body.status : status,
    declineReason: null,
  });
}
