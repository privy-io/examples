const PRIVY_API_URL = process.env.NEXT_PUBLIC_PRIVY_API_URL ?? "https://auth.privy.io";

type PrivyCard = { id: string; provider_id: string; status: string };

/**
 * Resolves a Privy card id to its Stripe Issuing card id, **as the signed-in user**.
 *
 * The browser sends the user's Privy access token, and Privy only lists that user's own cards, so a
 * card id that isn't in the list is not theirs. This is what stops one user from minting payment
 * tokens on another user's card: never accept an `ic_…` id from the browser and pass it straight to
 * Stripe.
 */
export const getOwnedStripeCardId = async ({
  accessToken,
  cardId,
  environment,
}: {
  accessToken: string;
  cardId: string;
  environment: "sandbox" | "production";
}): Promise<{ ok: true; stripeCardId: string } | { ok: false; status: number; error: string }> => {
  const url = new URL("/api/v1/cards", PRIVY_API_URL);
  url.searchParams.set("environment", environment);

  const response = await fetch(url.toString(), {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "privy-app-id": process.env.NEXT_PUBLIC_PRIVY_APP_ID ?? "",
    },
    cache: "no-store",
  });

  if (response.status === 401 || response.status === 403) {
    return { ok: false, status: 401, error: "Log in again." };
  }
  if (!response.ok) {
    return { ok: false, status: 502, error: `Could not list your cards (${response.status})` };
  }

  const { data }: { data: PrivyCard[] } = await response.json();
  const card = data.find((candidate) => candidate.id === cardId);
  if (!card) return { ok: false, status: 404, error: "Card not found" };
  if (card.status !== "active") {
    return { ok: false, status: 409, error: `Card is ${card.status}; only active cards can pay.` };
  }
  return { ok: true, stripeCardId: card.provider_id };
};

export const bearerToken = (request: Request) => {
  const header = request.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(.+)$/i.exec(header);
  return match?.[1] ?? null;
};
