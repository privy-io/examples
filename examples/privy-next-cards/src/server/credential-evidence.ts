import { stripeGet } from "./stripe";

/**
 * Which card credential a seller's charge went over, from both ends. Only booleans, ids and the
 * wallet type leave the server: never card numbers, network token values or cryptograms.
 *
 * - Seller: the charge's `payment_method_details.card.network_token.used`.
 * - Issuer: the card's Issuing authorization for the charge. A non-null `token` means the network
 *   presented a network token rather than the plain card number (FPAN). For an SPT charge, that
 *   token is the Visa agentic token Stripe enrolled when the SPT was created.
 */
export type CredentialEvidence = {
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

type IssuingAuthorization = {
  id: string;
  amount: number;
  approved: boolean;
  token: string | { id: string } | null;
  wallet: string | null;
};

export type IssuerLookup = { found: true; authorization: IssuingAuthorization } | { found: false; reason: string };

/** Leeway for clock skew between this server and Stripe when matching the authorization. */
const AUTHORIZATION_MATCH_WINDOW_SECONDS = 120;

/** The newest Issuing authorization on the card for `amount` since `since` (unix seconds). */
export const findIssuerAuthorization = async ({
  secretKey,
  stripeCardId,
  amount,
  since,
}: {
  secretKey: string;
  stripeCardId: string;
  amount: number;
  since: number;
}): Promise<IssuerLookup> => {
  const query = new URLSearchParams({
    card: stripeCardId,
    limit: "10",
    "created[gte]": String(since - AUTHORIZATION_MATCH_WINDOW_SECONDS),
  });
  const authorizations = await stripeGet<{ data: IssuingAuthorization[] }>({
    path: `/issuing/authorizations?${query.toString()}`,
    secretKey,
  });
  if (!authorizations.ok) return { found: false, reason: "could not list the card's authorizations" };

  const authorization = authorizations.body.data.find((candidate) => candidate.amount === amount);
  return authorization
    ? { found: true, authorization }
    : { found: false, reason: "no matching authorization on the card" };
};

export const toCredentialEvidence = ({
  sellerNetworkTokenUsed,
  issuer,
}: {
  sellerNetworkTokenUsed: boolean | null;
  issuer: IssuerLookup;
}): CredentialEvidence => {
  const issuerTokenUsed = issuer.found ? issuer.authorization.token !== null : null;
  const sawToken = sellerNetworkTokenUsed === true || issuerTokenUsed === true;
  const sawFpan = sellerNetworkTokenUsed === false || issuerTokenUsed === false;
  return {
    paidWith: sawToken ? "agentic_token" : sawFpan ? "fpan" : "unknown",
    sellerNetworkTokenUsed,
    issuer: issuer.found
      ? {
          checked: true,
          authorizationId: issuer.authorization.id,
          approved: issuer.authorization.approved,
          networkTokenUsed: issuer.authorization.token !== null,
          wallet: issuer.authorization.wallet,
        }
      : { checked: false, reason: issuer.reason },
  };
};
