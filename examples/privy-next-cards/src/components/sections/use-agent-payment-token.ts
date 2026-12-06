"use client";

import { useEffect, useState } from "react";

import { showErrorToast, showSuccessToast } from "../ui/custom-toast";

/** What the user lets the agent spend, in cents. */
const TOKEN_AMOUNT = 5_00;
/** What the agent then buys, in cents. Under the token's limit, so it should succeed. */
const PURCHASE_AMOUNT = 2_50;

/**
 * Charge the token for real as the seller (`/api/agent-purchase`) instead of simulating it. A
 * test-mode seller charge on an Issuing card is declined `incorrect_number`, so this is only useful
 * once the routes run against live keys (`AGENT_TOKEN_ALLOW_LIVE`), on production cards.
 */
export const REAL_CHARGE = process.env.NEXT_PUBLIC_AGENT_PURCHASE_REAL_CHARGE === "true";

export type AgentToken = {
  tokenId: string;
  paymentMethodId: string;
  sellerProfile: string;
  maxAmount: number;
  expiresAt: number;
  livemode: boolean;
  /** Whether the PaymentMethod carried the user's email, the cardholder email for Visa enrollment. */
  billingEmailSent: boolean;
  /** The Customer named on the token, if `AGENT_TOKEN_ATTACH_CUSTOMER` is on. */
  customerId: string | null;
};

/** A simulated seller charge: the Issuing authorization it created. See `/api/agent-purchase-simulated`. */
export type SimulatedAgentPurchase = {
  simulated: true;
  authorizationId: string;
  approved: boolean;
  captured: boolean;
  status: string;
  declineReason: string | null;
};

/** A real seller charge, with the evidence of which credential paid. See `/api/agent-purchase`. */
export type ChargedAgentPurchase = {
  simulated?: false;
  paymentIntentId: string;
  chargeId: string | null;
  status: string;
  succeeded: boolean;
  declineReason: string | null;
  credential: {
    paidWith: "agentic_token" | "fpan" | "unknown";
    sellerNetworkTokenUsed: boolean | null;
    issuer:
      | {
          checked: true;
          authorizationId: string;
          approved: boolean;
          networkTokenUsed: boolean;
          wallet: string | null;
        }
      | { checked: false; reason: string };
  };
};

export type AgentPurchase = SimulatedAgentPurchase | ChargedAgentPurchase;

const dollars = (cents: number) => `$${(cents / 100).toFixed(2)}`;

/** Reads a route's error body, including Stripe's own error code and message when it sent one. */
const errorMessage = (body: unknown, fallback: string) => {
  const { error, stripe } = (body ?? {}) as {
    error?: string;
    stripe?: { code?: string; message?: string };
  };
  const detail = stripe?.message ? ` ${stripe.code ? `(${stripe.code}) ` : ""}${stripe.message}` : "";
  return `${error ?? fallback}${detail ? `:${detail}` : ""}`;
};

/**
 * Agent payments: mint a seller-scoped, amount-capped Shared Payment Token from the card, then
 * simulate the seller's charge. A real seller charge can't reach Issuing in test mode; see
 * `/api/agent-purchase-simulated`. {@link REAL_CHARGE} switches to the real charge.
 */
export const useAgentPaymentToken = ({
  cardId,
  getAccessToken,
}: {
  cardId: string | null;
  getAccessToken: () => Promise<string | null>;
}) => {
  const [token, setToken] = useState<AgentToken | null>(null);
  const [purchase, setPurchase] = useState<AgentPurchase | null>(null);
  const [pending, setPending] = useState<"token" | "purchase" | null>(null);

  // A token belongs to one card; drop it when the card changes.
  useEffect(() => {
    setToken(null);
    setPurchase(null);
  }, [cardId]);

  const createToken = async () => {
    if (!cardId) return;

    setPending("token");
    try {
      const accessToken = await getAccessToken();
      if (!accessToken) throw new Error("Log in first");

      const response = await fetch("/api/agent-token", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ cardId, amount: TOKEN_AMOUNT }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(body, "Could not create the agent token"));

      setToken(body as AgentToken);
      setPurchase(null);
      showSuccessToast(`Agent token ready: up to ${dollars(TOKEN_AMOUNT)} at one seller.`);
    } catch (error) {
      showErrorToast(error instanceof Error ? error.message : "Could not create the agent token");
    } finally {
      setPending(null);
    }
  };

  const buyWithToken = async () => {
    if (!token || !cardId) return;

    setPending("purchase");
    try {
      const accessToken = await getAccessToken();
      if (!accessToken) throw new Error("Log in first");

      const response = await fetch(REAL_CHARGE ? "/api/agent-purchase" : "/api/agent-purchase-simulated", {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ cardId, tokenId: token.tokenId, amount: PURCHASE_AMOUNT }),
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(errorMessage(body, "The agent's purchase failed"));

      const result = body as AgentPurchase;
      setPurchase(result);
      const approved = result.simulated ? result.approved : result.succeeded;
      const kind = result.simulated ? "Simulated agent purchase" : "Agent purchase";
      if (approved) {
        showSuccessToast(`${kind} approved. Open the card summary to see it.`);
      } else {
        showErrorToast(`${kind} declined${result.declineReason ? `: ${result.declineReason}` : ""}.`);
      }
    } catch (error) {
      showErrorToast(error instanceof Error ? error.message : "The agent's purchase failed");
    } finally {
      setPending(null);
    }
  };

  return {
    token,
    purchase,
    pending,
    createToken,
    buyWithToken,
    tokenLabel: dollars(TOKEN_AMOUNT),
    purchaseLabel: dollars(PURCHASE_AMOUNT),
    simulated: !REAL_CHARGE,
  };
};
