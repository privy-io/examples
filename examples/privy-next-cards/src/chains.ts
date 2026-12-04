import { tempo, tempoModerato } from "viem/chains";

export const PATH_USD = "0x20C0000000000000000000000000000000000000" as const;

/**
 * Tempo has no native gas token — fees are paid in a TIP-20 stablecoin. The faucet sends pathUSD
 * along with the OUSD the card spends, so one faucet top-up covers both the approval transaction and
 * the card.
 *
 * Privy sponsors the card's approval transaction (`sponsor: true`), so in practice the fee token only
 * matters on the pre-funded fallback path when sponsorship is unavailable.
 */
export const TEMPO_TESTNET = tempoModerato.extend({ feeToken: PATH_USD });

/** Tempo mainnet, the default chain for new production OUSD cards. */
export const TEMPO_MAINNET = tempo;

export type CardEnvironment = "sandbox" | "production";

/**
 * The chain each environment funds cards from, and how to label it.
 *
 * Sandbox is Tempo Testnet (Moderato), the one Tempo chain the SDK ships a built-in spend-approval
 * target for. Production is Tempo mainnet, so its stablecoin is real money and its approval target
 * has to be supplied — see `PRODUCTION_SPEND_APPROVAL` in `cards.tsx`.
 */
export const CARD_CHAINS: Record<
  CardEnvironment,
  { id: string; label: string; token: string | null }
> = {
  sandbox: {
    id: `eip155:${TEMPO_TESTNET.id}`,
    label: TEMPO_TESTNET.name,
    token: "OUSD",
  },
  production: {
    id: `eip155:${TEMPO_MAINNET.id}`,
    label: TEMPO_MAINNET.name,
    token: "OUSD",
  },
};
