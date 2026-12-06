import { NextResponse } from "next/server";

import {
  findIssuerAuthorization,
  toCredentialEvidence,
  type IssuerLookup,
} from "@/server/credential-evidence";
import { bearerToken, getOwnedStripeCardId } from "@/server/privy-cards";
import { getAgentPaymentsSecretKey, stripePost } from "@/server/stripe";

/**
 * Plays the **seller**: charges an agent's Shared Payment Token with a PaymentIntent.
 *
 * In a real purchase this runs on the merchant's server with the merchant's key, after the agent
 * hands over the `spt_…` id at checkout. It needs the seller account's own key
 * (`AGENT_SELLER_STRIPE_SECRET_KEY`): Stripe refuses to issue a token to the issuing account's own
 * profile, so the card-issuing key can't play the seller. Live keys need `AGENT_TOKEN_ALLOW_LIVE`.
 *
 * The token itself enforces the limits the user granted: Stripe rejects a charge above
 * `max_amount`, after `expires_at`, or from any other seller.
 *
 * The response's `credential` says which card credential paid (see `CredentialEvidence`). The
 * issuer side needs the user's Privy card id and access token, and the issuing account's
 * `STRIPE_SECRET_KEY` in the same mode as the seller key.
 *
 * @see https://docs.stripe.com/agentic-commerce/sellers/one-time-payments
 */

/** Cap the charge so a stray request can't attempt a large one. In cents. */
const MAX_AMOUNT = 10_00;

type Charge = {
  id: string;
  payment_method_details?: { card?: { network_token?: { used?: boolean } | null } | null } | null;
};

type PaymentIntent = {
  id: string;
  status: string;
  amount: number;
  latest_charge?: Charge | string | null;
  last_payment_error?: { code?: string; decline_code?: string; message?: string } | null;
};

export async function POST(request: Request) {
  const seller = getAgentPaymentsSecretKey("AGENT_SELLER_STRIPE_SECRET_KEY");
  if (!seller.ok) return NextResponse.json({ error: seller.error }, { status: 400 });

  let payload: { tokenId?: unknown; amount?: unknown; cardId?: unknown };
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }
  const { tokenId, amount, cardId } = payload;

  if (typeof tokenId !== "string" || !tokenId.startsWith("spt_")) {
    return NextResponse.json({ error: "tokenId must be a Shared Payment Token id (spt_…)" }, { status: 400 });
  }
  if (typeof amount !== "number" || !Number.isInteger(amount) || amount <= 0 || amount > MAX_AMOUNT) {
    return NextResponse.json(
      { error: `amount must be an integer in cents, 1–${MAX_AMOUNT}` },
      { status: 400 },
    );
  }
  if (cardId !== undefined && (typeof cardId !== "string" || !cardId)) {
    return NextResponse.json({ error: "cardId must be a Privy card id" }, { status: 400 });
  }

  const startedAt = Math.floor(Date.now() / 1000);
  const paymentIntent = await stripePost<PaymentIntent>({
    path: "/payment_intents",
    secretKey: seller.key,
    fields: {
      amount: String(amount),
      currency: "usd",
      "payment_method_data[shared_payment_granted_token]": tokenId,
      confirm: "true",
      description: "Agent purchase (Privy cards demo)",
      "expand[]": "latest_charge",
    },
  });

  const issuer: IssuerLookup = cardId
    ? await getIssuerAuthorization({ request, cardId, amount, since: startedAt, livemode: seller.livemode })
    : { found: false, reason: "no card id sent" };

  if (!paymentIntent.ok) {
    return NextResponse.json(
      {
        error: "Stripe rejected the agent's payment",
        stripe: paymentIntent.error,
        credential: toCredentialEvidence({ sellerNetworkTokenUsed: null, issuer }),
      },
      { status: paymentIntent.status },
    );
  }

  const { id, status, last_payment_error, latest_charge } = paymentIntent.body;
  const charge = typeof latest_charge === "object" ? latest_charge : null;
  const networkToken = charge?.payment_method_details?.card?.network_token;
  return NextResponse.json({
    simulated: false,
    paymentIntentId: id,
    chargeId: charge?.id ?? null,
    status,
    succeeded: status === "succeeded",
    declineReason: last_payment_error?.decline_code ?? last_payment_error?.code ?? null,
    credential: toCredentialEvidence({
      sellerNetworkTokenUsed: networkToken ? networkToken.used === true : charge ? false : null,
      issuer,
    }),
  });
}

/** Best effort: the purchase result stands even when the issuer side can't be read. */
const getIssuerAuthorization = async ({
  request,
  cardId,
  amount,
  since,
  livemode,
}: {
  request: Request;
  cardId: string;
  amount: number;
  since: number;
  livemode: boolean;
}): Promise<IssuerLookup> => {
  const accessToken = bearerToken(request);
  if (!accessToken) return { found: false, reason: "not logged in" };
  const issuer = getAgentPaymentsSecretKey("STRIPE_SECRET_KEY");
  if (!issuer.ok) return { found: false, reason: issuer.error };
  if (issuer.livemode !== livemode) {
    return { found: false, reason: "STRIPE_SECRET_KEY and the seller key are in different modes" };
  }

  const owned = await getOwnedStripeCardId({
    accessToken,
    cardId,
    environment: livemode ? "production" : "sandbox",
  });
  if (!owned.ok) return { found: false, reason: owned.error };

  return findIssuerAuthorization({ secretKey: issuer.key, stripeCardId: owned.stripeCardId, amount, since });
};
