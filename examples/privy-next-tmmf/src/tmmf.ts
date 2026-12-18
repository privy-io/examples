/**
 * The fund issuer's environments. A user or wallet of one environment is unknown to the other, so
 * each needs its own sign-up.
 */
export type TmmfEnvironment = "sandbox" | "production";

export type TmmfChain = {
  /** The chain as TMMF orders name it, e.g. "ethereum_sepolia". */
  id: string;
  label: string;
  /** The type of the embedded wallet that holds the fund on the chain. */
  walletChainType: "ethereum" | "solana";
};

/** The chains the fund is listed on in each environment. The first one is the default. */
export const TMMF_CHAINS: Record<TmmfEnvironment, readonly [TmmfChain, ...TmmfChain[]]> = {
  sandbox: [
    { id: "ethereum_sepolia", label: "Ethereum Sepolia", walletChainType: "ethereum" },
  ],
  production: [
    { id: "ethereum", label: "Ethereum", walletChainType: "ethereum" },
    { id: "base", label: "Base", walletChainType: "ethereum" },
    { id: "arbitrum", label: "Arbitrum", walletChainType: "ethereum" },
    { id: "optimism", label: "Optimism", walletChainType: "ethereum" },
    { id: "tempo", label: "Tempo", walletChainType: "ethereum" },
    { id: "solana", label: "Solana", walletChainType: "solana" },
  ],
};
