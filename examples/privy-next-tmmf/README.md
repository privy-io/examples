# Tokenized money market funds with Privy

This example adds Privy's [prebuilt components for tokenized money market funds (TMMFs)](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/pre-built-components/overview) to a Next.js app. Users sign up with the fund issuer, buy fund shares with USDC, hold them in their Privy embedded wallet, and sell them.

## What it shows

- **The Earn card** (`TmmfEarnCardView`). It reads the fund, the user's sign-up status, the wallet's holding, and its latest orders. Its buttons open the Privy modal.
- **The `useTmmf` hook**. The section's buttons open each modal flow directly: sign-up, purchase, sale, and the holding's balance.
- **An environment and chain picker**. Switch between the sandbox and production, and pick the chain the card trades on. Each environment has its own users, wallets, and orders.

## Source map

| File                                                   | What it does                                                         |
| ------------------------------------------------------ | -------------------------------------------------------------------- |
| `src/components/sections/tmmf.tsx`                     | The section: the picker, the Earn card, and the `useTmmf` buttons    |
| `src/components/sections/tmmf-picker.tsx`              | The environment and chain picker                                     |
| `src/components/sections/find-fund-wallet.ts`          | Finds the user's embedded wallet, whose ID the components take       |
| `src/components/sections/production-tmmf-warning.tsx`  | The warning shown in production                                      |
| `src/tmmf.ts`                                          | The chains of each environment                                       |
| `src/providers/providers.tsx`                          | `PrivyProvider`, with Ethereum and Solana embedded wallets           |

## Quick start

### 1. Clone the example

```bash
git clone https://github.com/privy-io/examples.git
cd examples/examples/privy-next-tmmf
```

### 2. Install dependencies

```bash
pnpm install
```

### 3. Configure environment

```bash
cp .env.example .env.local
```

Set `NEXT_PUBLIC_PRIVY_APP_ID` to your app ID from the [Privy Dashboard](https://dashboard.privy.io/).

### 4. Configure the Privy dashboard

1. [Set up money market funds](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/pre-built-components/setup) for your app: open the **Earn** page, select the **Money market funds** tab, and accept the fund issuer's disclaimer. Without this setup, sign-up fails with a `403` error.
2. Optional: [set up gas sponsorship](https://docs.privy.io/wallets/gas-and-asset-management/gas/setup) for the chains you trade on, so that users do not need gas tokens.

### 5. Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) and log in. Privy creates an Ethereum and a Solana embedded wallet for each new user.

## Environments

|           | Sandbox                                  | Production                                         |
| --------- | ---------------------------------------- | -------------------------------------------------- |
| Chains    | Ethereum Sepolia                         | Ethereum, Base, Arbitrum, Optimism, Tempo, Solana  |
| Funds     | Test USDC and test fund shares           | Real USDC and real fund shares                     |
| Sign-up   | Test details                             | The user's real details, reviewed by the issuer    |
| Access    | Every app, after the dashboard setup     | Apps with production access                        |

The [testing guide](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/pre-built-components/testing) explains how to get test USDC and complete a sandbox sign-up.

Production trades real money. To request production access, see the [TMMF overview](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/overview).

To keep a deployment on the sandbox, set `NEXT_PUBLIC_TMMF_SANDBOX_ONLY=true`. The picker then hides the environment toggle.
Hiding the toggle is not access control: the app ID ships to the browser. For a public deployment, use an app without production access.

## Relevant links

- [TMMF overview](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/overview)
- [Prebuilt components](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/pre-built-components/overview)
- [React integration](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/pre-built-components/react-integration)
- [Testing in the sandbox](https://docs.privy.io/wallets/actions/earn/tokenized-money-market-funds/pre-built-components/testing)
