import { NextResponse } from "next/server";

import { findOrCreateAgentCustomer, getAgentTokenOptions } from "@/server/agent-token-options";
import { bearerToken, getOwnedStripeCardId } from "@/server/privy-cards";
import { getPrivyUserEmail } from "@/server/privy-user";
import { getAgentPaymentsSecretKey, stripePost } from "@/server/stripe";

/**
 * Gives an agent a Shared Payment Token (SPT) funded by the user's Privy card.
 *
 * Two Stripe calls, made with the developer's own Stripe key — the account that issues the cards:
 *
 * 1. `POST /v1/payment_methods` with `card[issuing_card]` turns the Issuing card into a
 *    PaymentMethod without the card number ever leaving Stripe. A preview feature that Stripe
 *    enables per account.
 * 2. `POST /v1/shared_payment/issued_tokens` scopes that PaymentMethod to one seller, a maximum
 *    amount, and an expiry. The agent only ever sees the `spt_…` id.
 *
 * For a Visa card, Stripe also attempts to enroll a Visa agentic token at step 2, on its own. Live
 * keys are refused unless `AGENT_TOKEN_ALLOW_LIVE=true` (see `getAgentPaymentsSecretKey`). The optional cardholder
 * details are described in `getAgentTokenOptions`.
 *
 * Nothing here needs a Privy API change: Privy's existing card list supplies the Stripe card id, and
 * proves the card belongs to the signed-in user.
 *
 * @see https://docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens
 */

/** The most an agent token can carry in this demo, in cents. */
const MAX_AMOUNT = 10_00;
/** How long a token lives. Stripe allows longer; an agent token should be short-lived. */
const LIFETIME_SECONDS = 10 * 60;

export async function POST(request: Request) {
  const secret = getAgentPaymentsSecretKey("STRIPE_SECRET_KEY");
  if (!secret.ok) return NextResponse.json({ error: secret.error }, { status: 400 });

  const sellerProfile = process.env.AGENT_SELLER_PROFILE;
  if (!sellerProfile?.startsWith("profile_")) {
    return NextResponse.json(
      { error: "AGENT_SELLER_PROFILE must be the seller's Stripe profile id (profile_…). See the README." },
      { status: 500 },
    );
  }

  const accessToken = bearerToken(request);
  if (!accessToken) return NextResponse.json({ error: "Log in first" }, { status: 401 });

  let payload: { cardId?: unknown; amount?: unknown };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { cardId, amount } = payload;

  if (typeof cardId !== "string" || !cardId) {
    return NextResponse.json({ error: "cardId must be a Privy card id" }, { status: 400 });
  }
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return NextResponse.json(
      { error: `amount must be an integer in cents, 1–${MAX_AMOUNT}` },
      { status: 400 },
    );
  }

  // A test-mode key can only reach sandbox cards, and a live key only production cards.
  const owned = await getOwnedStripeCardId({
    accessToken,
    cardId,
    environment: secret.livemode ? "production" : "sandbox",
  });
  if (!owned.ok) return NextResponse.json({ error: owned.error }, { status: owned.status });

  const options = getAgentTokenOptions();
  const fields: { paymentMethod: Record<string, string>; token: Record<string, string> } = {
    paymentMethod: {},
    token: {},
  };
  let customerId: string | null = null;
  if (options.setBillingEmail || options.attachCustomer) {
    const user = await getPrivyUserEmail({ accessToken });
    if (!user.ok) return NextResponse.json({ error: user.error }, { status: user.status });

    if (options.setBillingEmail) fields.paymentMethod["billing_details[email]"] = user.email;
    if (options.attachCustomer) {
      const customer = await findOrCreateAgentCustomer({
        secretKey: secret.key,
        privyUserId: user.userId,
        email: user.email,
      });
      if (!customer.ok) {
        return NextResponse.json(
          { error: "Stripe could not find or create the cardholder's Customer", stripe: customer.error },
          { status: customer.status },
        );
      }
      customerId = customer.customerId;
      fields.token.customer = customerId;
    }
  }

  const paymentMethod = await stripePost<{ id: string }>({
    path: "/payment_methods",
    secretKey: secret.key,
    fields: { type: "card", "card[issuing_card]": owned.stripeCardId, ...fields.paymentMethod },
  });
  if (!paymentMethod.ok) {
    return NextResponse.json(
      { error: "Stripe could not create a PaymentMethod from the card", stripe: paymentMethod.error },
      { status: paymentMethod.status },
    );
  }

  const expiresAt = Math.floor(Date.now() / 1000) + LIFETIME_SECONDS;
  const token = await stripePost<{ id: string }>({
    path: "/shared_payment/issued_tokens",
    secretKey: secret.key,
    fields: {
      payment_method: paymentMethod.body.id,
      "seller_details[network_business_profile]": sellerProfile,
      "usage_limits[currency]": "usd",
      "usage_limits[max_amount]": String(amount),
      "usage_limits[expires_at]": String(expiresAt),
      ...fields.token,
    },
  });
  if (!token.ok) {
    return NextResponse.json(
      {
        error: "Stripe could not create the payment token",
        paymentMethodId: paymentMethod.body.id,
        stripe: token.error,
      },
      { status: token.status },
    );
  }

  return NextResponse.json({
    tokenId: token.body.id,
    paymentMethodId: paymentMethod.body.id,
    sellerProfile,
    maxAmount: amount,
    currency: "usd",
    expiresAt,
    livemode: secret.livemode,
    billingEmailSent: options.setBillingEmail,
    customerId,
  });
}
