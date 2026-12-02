const PRIVY_API_URL = process.env.NEXT_PUBLIC_PRIVY_API_URL ?? "https://auth.privy.io";

type LinkedAccount = { type: string; address?: string; email?: string };

/**
 * The signed-in user's Privy id and email, **as that user**: Privy answers `/users/me` only for
 * the owner of the access token. Prefers an email login, then an OAuth account's email.
 */
export const getPrivyUserEmail = async ({
  accessToken,
}: {
  accessToken: string;
}): Promise<
  { ok: true; userId: string; email: string } | { ok: false; status: number; error: string }
> => {
  const response = await fetch(new URL("/api/v1/users/me", PRIVY_API_URL).toString(), {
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
    return { ok: false, status: 502, error: `Could not load your Privy user (${response.status})` };
  }

  const { user }: { user: { id: string; linked_accounts: LinkedAccount[] } } = await response.json();
  const emailAccount = user.linked_accounts.find((account) => account.type === "email");
  const email = emailAccount?.address ?? user.linked_accounts.find((account) => account.email)?.email;
  if (!email) {
    return {
      ok: false,
      status: 409,
      error: "Your Privy account has no email to send as the cardholder's. Link an email and try again.",
    };
  }
  return { ok: true, userId: user.id, email };
};
