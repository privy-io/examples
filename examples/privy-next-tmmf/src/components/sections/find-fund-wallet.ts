import type {
  LinkedAccountWithMetadata,
  WalletWithMetadata,
} from "@privy-io/react-auth";

/** An embedded wallet whose Privy `id` is known, which is what the TMMF components need. */
type FundWallet = WalletWithMetadata & { id: string };

/**
 * The user's embedded wallet of the chain type.
 *
 * `TmmfEarnCardView` and `useTmmf` take a Privy **wallet id**, which `useWallets()` does not
 * expose. The id lives on the user's linked accounts, so the wallet is picked out of there.
 */
export const findFundWallet = (
  accounts: LinkedAccountWithMetadata[],
  chainType: "ethereum" | "solana",
) =>
  accounts.find(
    (account): account is FundWallet =>
      account.type === "wallet" &&
      (account.walletClientType === "privy" ||
        account.walletClientType === "privy-v2") &&
      account.connectorType === "embedded" &&
      account.chainType === chainType &&
      typeof account.id === "string",
  );
