import { stripeGet, stripePost, type StripeError } from "./stripe";

/**
 * Optional cardholder details for the token route, both off by default.
 *
 * - `setBillingEmail` (`AGENT_TOKEN_SET_BILLING_EMAIL=true`): sends the user's Privy email as the
 *   PaymentMethod's `billing_details[email]`. When Stripe enrolls a Visa card for an agentic token,
 *   the cardholder email it sends Visa comes from there; without it Stripe uses a placeholder. It's
 *   unconfirmed whether Stripe accepts `billing_details` together with `card[issuing_card]`, so a
 *   rejection shows up as the PaymentMethod error.
 * - `attachCustomer` (`AGENT_TOKEN_ATTACH_CUSTOMER=true`): names a Stripe Customer for the user on
 *   the token. Stripe doesn't need one to attempt enrollment, and doesn't read the Customer's email
 *   for it; it only becomes the cardholder id.
 */
export type AgentTokenOptions = { setBillingEmail: boolean; attachCustomer: boolean };

export const getAgentTokenOptions = (): AgentTokenOptions => ({
  setBillingEmail: process.env.AGENT_TOKEN_SET_BILLING_EMAIL === "true",
  attachCustomer: process.env.AGENT_TOKEN_ATTACH_CUSTOMER === "true",
});

type Customer = { id: string; metadata?: Record<string, string> };

/**
 * The issuer account's Stripe Customer for a Privy user, created on first use. Keyed by
 * `metadata[privy_user_id]` among customers with the user's email, so a changed email gets a new
 * Customer rather than reusing someone else's.
 */
export const findOrCreateAgentCustomer = async ({
  secretKey,
  privyUserId,
  email,
}: {
  secretKey: string;
  privyUserId: string;
  email: string;
}): Promise<{ ok: true; customerId: string } | { ok: false; status: number; error: StripeError }> => {
  const query = new URLSearchParams({ email, limit: "100" });
  const existing = await stripeGet<{ data: Customer[] }>({
    path: `/customers?${query.toString()}`,
    secretKey,
  });
  if (!existing.ok) return existing;

  const match = existing.body.data.find((customer) => customer.metadata?.privy_user_id === privyUserId);
  if (match) return { ok: true, customerId: match.id };

  const created = await stripePost<Customer>({
    path: "/customers",
    secretKey,
    fields: {
      email,
      "metadata[privy_user_id]": privyUserId,
      description: "Privy cards demo: agent payment token cardholder",
    },
  });
  if (!created.ok) return created;
  return { ok: true, customerId: created.body.id };
};
