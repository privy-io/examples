# Cards with Privy

This Next.js example shows how to issue and manage cards for your users with the Privy React SDK, using `useSignUpForCard`, `SignUpForCardView`, and `CardSummaryView` from `@privy-io/react-auth/cards`.

It is scaffolded from [`privy-next-starter`](../../privy-next-starter), trimmed down to just the card flow — the wallet, funding, linking, signer, and MFA sections are intentionally removed (opted out under `sectionOverrides` in [`.sync-manifest.json`](../../.sync-manifest.json), so base syncs don't re-add them).

New cards fund from **Tempo** — OUSD on Tempo Testnet (Moderato) in sandbox and on Tempo mainnet in production. Signup resumes the newest open card using its existing wallet, chain, and asset, including live Base USDC cards.

> **⚠️ Production signup needs a spend-approval target.** `SignUpForCardView` grants the card's stablecoin spend allowance to a Bridge spender. The SDK ships built-in targets for sandbox testnets, but not for mainnets — on `environment="production"` it requires a `spendApproval` target naming the stablecoin contract and Bridge spender to approve. This demo selects the target for the existing card, or Tempo OUSD for a new production card, and reports missing configuration before opening signup. See [Environments](#environments).

## Flow

1. Sign in with Privy. The provider creates an embedded Ethereum wallet for users without one.
2. Press **Sign up for a card**. The demo calls `useSignUpForCard().signUp(...)`, and `SignUpForCardView` walks the e-sign disclosure, the bank agreements (which name your app, the issuing bank, and Bridge as the card-program manager), the provider terms, and KYC, then creates or reuses the card and prompts for its on-chain spend approval when needed.
3. On success the `signUp` promise returns the card id, and the demo hands straight off to the summary.
4. `CardSummaryView` shows the balance, card face, transactions, card details and reveal, statement downloads, and the freeze/cancel/replace actions.
5. Optionally press **Simulate a $0.50 purchase** to put a real row on the transaction list. See [Simulating a purchase](#simulating-a-purchase).

A pill next to the funding wallet address shows whether a card exists yet. The demo finds an existing card by listing the user's cards for the selected environment, so a reload goes straight to the summary.

**Sign up for a card** stays available even once a card exists, so the onboarding flow is always there to walk through. Before opening signup, the example fetches the newest open card in the selected environment and passes its wallet, chain, and asset to the SDK. A returning user starts at "Get started" again; the SDK reuses that card and checks its spending approval rather than using the new-card defaults. To get a genuinely new card, use **Replace** in the card details.

### Replacements

**Replace** in the card details closes the current card and issues a new one in a single call, carrying the reason the user picked. `CardSummaryView` does not adopt the replacement — the open panel is scoped to the card that just closed, so it shows a "card cancelled" banner and reports the new card id through `onReplaced`. This demo points its card id at the replacement and keys the view on it, so the panel remounts on the new card.

Because a replacement leaves the old card behind as `canceled`, a user accumulates cards. The list endpoint returns them newest first and includes cancelled ones, so the demo picks the newest card whose `status` isn't `canceled` (see [`cards-api.ts`](./src/components/sections/cards-api.ts)).

## Source map

- [`src/app/page.tsx`](./src/app/page.tsx): Login state, page layout, and the `Cards` section
- [`src/chains.ts`](./src/chains.ts): The two Tempo chains, the sandbox fee token, and the per-environment chain map
- [`src/providers/providers.tsx`](./src/providers/providers.tsx): Privy provider configuration; EVM-only, declares both Tempo chains and Base mainnet for existing live cards, creates an embedded Ethereum wallet on login
- [`src/components/sections/cards.tsx`](./src/components/sections/cards.tsx): Launches signup with `useSignUpForCard`, hosts both card views, and owns the environment toggle and card id
- [`src/components/sections/get-card-sign-up-options.ts`](./src/components/sections/get-card-sign-up-options.ts): Reads the existing card's funding settings and selects its approval target, with Tempo OUSD as the new production card default
- [`src/components/sections/tempo-faucet.ts`](./src/components/sections/tempo-faucet.ts) and [`src/app/api/faucet/route.ts`](./src/app/api/faucet/route.ts): Testnet faucet top-up via the `tempo_fundAddress` RPC method
- [`src/components/sections/cards-api.ts`](./src/components/sections/cards-api.ts): Lists the user's cards for an environment and picks the newest open one, since the SDK exports no card-list hook
- [`src/components/sections/find-embedded-wallet.ts`](./src/components/sections/find-embedded-wallet.ts): Picks the embedded EVM wallet whose Privy wallet id the card views need
- [`src/components/sections/modal.tsx`](./src/components/sections/modal.tsx): Centered 440px modal the card views render inside
- [`src/components/sections/simulate-spend.ts`](./src/components/sections/simulate-spend.ts): Resolves the Privy card id to its Stripe card id, then calls the test-spend route
- [`src/app/api/test-spend/route.ts`](./src/app/api/test-spend/route.ts): Server-only route that creates and captures a Stripe Issuing test authorization
- [`src/app/api/agent-token/route.ts`](./src/app/api/agent-token/route.ts) [`src/app/api/agent-purchase/route.ts`](./src/app/api/agent-purchase/route.ts), and [`src/app/api/agent-purchase-simulated/route.ts`](./src/app/api/agent-purchase-simulated/route.ts): Mint a seller-scoped Shared Payment Token from the user's card, then charge it as the seller (live) or simulate that charge (sandbox). See [Agent payments](#agent-payments)
- [`src/components/sections/use-agent-payment-token.ts`](./src/components/sections/use-agent-payment-token.ts): Drives the two agent payment buttons
- [`src/server/stripe.ts`](./src/server/stripe.ts): Stripe REST helper, and the live-key guard for the agent routes (`AGENT_TOKEN_ALLOW_LIVE`)
- [`src/server/agent-token-options.ts`](./src/server/agent-token-options.ts) and [`src/server/privy-user.ts`](./src/server/privy-user.ts): The optional cardholder email and Customer for the token, and the user's email from Privy. See [Agentic tokens](#agentic-tokens)
- [`src/server/credential-evidence.ts`](./src/server/credential-evidence.ts): Which credential a seller's charge used, from the charge and the card's Issuing authorization

## Quick start

### 1. Clone the example

```bash
mkdir -p privy-next-cards && curl -L https://github.com/privy-io/privy-examples/archive/main.tar.gz | tar -xz --strip=3 -C privy-next-cards examples-main/examples/privy-next-cards && cd privy-next-cards
```

### 2. Install dependencies

```bash
pnpm install
```

The card APIs are available from the card-specific `@privy-io/react-auth/cards` entrypoint.

### 3. Configure environment

Copy the example environment file:

```bash
cp .env.example .env.local
```

Set the public Privy app ID:

```env
NEXT_PUBLIC_PRIVY_APP_ID=your_app_id_here
```

Variables prefixed with `NEXT_PUBLIC_` are exposed to the browser. Do not add secrets to client components. If a card flow needs an app secret, call it from a route handler under `src/app/api/` and read the secret from a non-public env var.

### 4. Configure the Privy dashboard

In the [Privy dashboard](https://dashboard.privy.io), configure the app used by `NEXT_PUBLIC_PRIVY_APP_ID`:

- Enable login methods for the users who will try the demo.
- Enable embedded wallets.
- Enable cards for the app.
- Save the app's Stripe publishable key in the cards config. `CardSummaryView` fetches it itself from `GET /api/v1/apps/:app_id/cards/config` — there is no key prop. If it is missing, **Show details** stays silently inert.
- Set the app's **legal name** on the card design. `CardSummaryView`'s footer disclosure names your legal entity as the Platform Provider and reads it from the app config — there is no `developerName` prop. It falls back to the app's display name when no legal name is set, so an app that skips this ships the display name in regulatory copy.
- Make sure the Bridge **sandbox** account behind the app's card configuration has the `cards` endorsement. Sandbox and production are separate Bridge accounts with separate capabilities, so enabling cards in production does not cover sandbox. Without it, signup fails with `'cards' endorsement not allowed — Cards is not enabled on the developer account`, which no amount of retrying or KYC will clear.

### 5. Fund the wallet

The card spends OUSD on Tempo Testnet (Moderato) from the user's embedded wallet. Log in and press **Fund wallet from faucet** — Moderato's faucet is the `tempo_fundAddress` JSON-RPC method on the chain's own endpoint, so there is no separate faucet service or API key. See [Funding on Tempo](#funding-on-tempo).

### 6. Start the development server

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) in a browser.

## Environments

A **sandbox / production** toggle sits at the top of the Cards section. It switches the `environment` prop on both card views, the funding chain, and which ledger the card lookup queries. It defaults to sandbox on every load rather than persisting, so you can't land in production by accident.

Set `NEXT_PUBLIC_CARD_SANDBOX_ONLY=true` to hide the toggle and keep the demo on sandbox, for a deployment you share publicly. Hiding the toggle is not access control: the app ID ships to the browser, so point a public deployment at a Privy app with no production card configuration. Leave `STRIPE_SECRET_KEY` unset there unless you accept that anyone can create test authorizations on that Stripe test account's cards (see [Simulating a purchase](#simulating-a-purchase)).

Production needs its own credentials, separate from sandbox: a Bridge production integration with the `cards` endorsement on that live account, and a live Stripe key in the app's production card configuration. Sandbox credentials do not carry over.

|                        | Sandbox                                   | Production                       |
| ---------------------- | ----------------------------------------- | -------------------------------- |
| New-card funding chain | Tempo Testnet (Moderato) (`eip155:42431`) | Tempo (`eip155:4217`)            |
| New-card funding token | OUSD, from the faucet                     | OUSD, real money                 |
| Spend approval target  | built in                                  | `spendApproval` prop (see below) |
| Card signup            | ✅                                        | ✅ once the card's target is set |
| Card summary           | ✅                                        | ✅                               |
| Faucet top-up          | ✅                                        | ❌ testnet only                  |
| Simulated purchase     | ✅                                        | ❌ not possible                  |

**Production needs the spend-approval target.** `SignUpForCardView`'s props are discriminated on `environment`: sandbox resolves the stablecoin contract and Bridge spender from the SDK's built-in testnet targets and rejects a supplied one, while production **requires** a `spendApproval` — Bridge does not publish its mainnet targets to the SDK, and approving the wrong spender would leave a `ready` card that cannot spend. Passing neither, or passing one on sandbox, is a type error rather than a silently unusable card.

This demo reads the new-card Tempo OUSD production target from two public env vars:

```env
NEXT_PUBLIC_CARD_USDC_ADDRESS=0x…
NEXT_PUBLIC_CARD_SPENDER_ADDRESS=0x…
```

Despite the legacy `NEXT_PUBLIC_CARD_USDC_ADDRESS` name, set it to the **Tempo OUSD** contract. The spender must be the Tempo OUSD issuer address from your Bridge **production** integration. Sandbox is unaffected and needs no configuration.

For an existing **Base USDC** card, the example uses native Base USDC (`0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913`) and the hardcoded production spender `0x47699D6ce475b44ad35980311c423679d8576858`. This spender is specific to this demo's card program; use your card program's Base production spender for other integrations. No Base spender env var is needed, and the example never applies the Tempo spender to Base. The funding wallet needs Base USDC for spending and, if sponsorship is unavailable, ETH on Base for approval gas.

Missing targets and unsupported chain/asset combinations stop signup with an error rather than falling back to a different card. A card-list failure also stops signup. An existing allowance for the correct wallet, token, and spender can legitimately skip the approval prompt.

`SignUpForCardView` also accepts a Solana target (`{stablecoinAddress, programId, merchantId}`) for a `solana:*` `chainId`; this demo is EVM-only, so it always supplies the EVM shape.

**Why simulated purchases are sandbox-only.** Stripe's Issuing test helpers do not exist for live keys — there is no API to fabricate a live authorization, so live spend must be a real purchase at a real merchant. The button is hidden in production, and the route refuses non-test keys.

## Funding on Tempo

Tempo's fee model differs from an ETH-gas chain in a way that shows up throughout this demo:

- **No native gas token.** Fees are paid in a TIP-20 stablecoin, with automatic conversion between supported tokens. There is no separate "get some ETH for gas" step — the faucet top-up covers fees too. [`src/chains.ts`](./src/chains.ts) pins the sandbox chain's `feeToken` to pathUSD, which the faucet sends along with the OUSD the card spends, so a single faucet top-up serves both.
- **The approval is sponsored.** `SignUpForCardView` sends the spend-approval transaction with `sponsor: true` and only falls back to a pre-funded send if sponsorship is unavailable. On the sponsored path the wallet needs no fee balance at all to complete signup — the balance matters for spending.
- **The faucet is an RPC method.** Moderato exposes `tempo_fundAddress` on its own endpoint (`https://rpc.moderato.tempo.xyz`), which hands out 1M each of OUSD, pathUSD, AlphaUSD, BetaUSD, and ThetaUSD. **Fund wallet from faucet** calls it through [a route handler](./src/app/api/faucet/route.ts), since the RPC endpoint sends no CORS headers for browsers. There is also a [browser faucet](https://tempo.xyz/developers/docs/quickstart/faucet) if you would rather fund an address by hand.

New sandbox cards pass `asset: "ousd"`, so the SDK's built-in target for `eip155:42431` approves OUSD (`0x20c0…74BE`) to Bridge's Moderato OUSD spender. An existing pathUSD sandbox card keeps its own asset and approves pathUSD.

Both Tempo chains and Base mainnet are declared in [`providers.tsx`](./src/providers/providers.tsx) under `supportedChains`. This is not cosmetic: the approval step calls `wallet_switchEthereumChain` to the card's chain before reading the allowance, and an undeclared chain fails that switch with an error that says nothing about chain configuration.

## Spending from Earn

A production Tempo OUSD card can spend from a Privy Earn vault instead of the wallet's OUSD. When the app's card program offers a vault, signup approves the vault's share token and opts the card into it, and the card's settings switch it between Earn and OUSD. Signup doesn't deposit anything, though, so the card has no shares to spend yet.

**Deposit OUSD to Earn** and **Withdraw OUSD from Earn** (production only) move OUSD between the funding wallet and the vault with `useEarn`, which the user signs. Purchases spend the deposit only while the card is set to Earn in its settings. **Send OUSD** transfers OUSD out of the wallet with `useTransfer`; its address prompt defaults to Privy's test faucet (`DEFAULT_SEND_RECIPIENT`), so a fork changes or clears it. Under the funding wallet's address, the Cards section shows its OUSD balance and its Earn position (OUSD value and vault shares), read onchain and refreshed every 15 seconds ([`use-earn-balances.ts`](./src/components/sections/use-earn-balances.ts)). The buttons live in [`use-earn-actions.ts`](./src/components/sections/use-earn-actions.ts), where `EARN_VAULT_ID` is this demo app's vault; a fork with its own vault replaces it.

## Simulating a purchase

`CardSummaryView`'s transaction list is fed from Stripe Issuing, so a new card has nothing to show. **Simulate a $0.50 purchase** creates an authorization with [Stripe's Issuing test helpers](https://docs.stripe.com/api/issuing/authorizations/test-helpers-create) and captures it, which puts a real row on the list.

To enable it, set a **test-mode** Stripe secret key for the account that issues the cards:

```env
STRIPE_SECRET_KEY=sk_test_…
```

Notes:

- This is a **server-only** variable, read by [`src/app/api/test-spend/route.ts`](./src/app/api/test-spend/route.ts). Never expose a Stripe secret key to the browser via `NEXT_PUBLIC_`. The route refuses to run with anything that isn't an `sk_test_`/`rk_test_` key and caps the amount at $100.
- The button is a demo affordance, not something to deploy. Anyone who can reach the route can create authorizations on the configured account's cards.
- **It does not move the balance.** `CardSummaryView` shows the funding wallet's on-chain balance, so a simulated purchase changes the transaction list only. Real settlement pulls the stablecoin through the Bridge spender.
- Reopen the modal to see the new row — closing it unmounts the view, so opening again refetches.
- Stripe may **decline** the authorization, since stablecoin-backed cards check funding. A declined authorization still appears in the list, and the toast reports the reason.

## Agent payments

An AI agent can pay with the user's card without ever seeing the card number. The card becomes a [Shared Payment Token](https://docs.stripe.com/agentic-commerce/concepts/shared-payment-tokens) (`spt_…`): a credential only one seller can charge, up to a maximum amount, until it expires. This uses only today's APIs — Privy's card list plus your own Stripe account — so no Privy changes are involved.

In the sandbox, two buttons walk the flow:

1. **Give an agent a $5.00 token** ([`src/app/api/agent-token/route.ts`](./src/app/api/agent-token/route.ts)). The route lists the signed-in user's cards through Privy to get the Stripe card id, then makes two Stripe calls with your key:
   - `POST /v1/payment_methods` with `type=card` and `card[issuing_card]=ic_…`.
   - `POST /v1/shared_payment/issued_tokens` with that PaymentMethod, `seller_details[network_business_profile]`, and `usage_limits` (currency, `max_amount`, `expires_at` 10 minutes out).
2. **Agent buys $2.50 with the token (simulated)** ([`src/app/api/agent-purchase-simulated/route.ts`](./src/app/api/agent-purchase-simulated/route.ts)). In test mode a seller's real charge can't reach Stripe Issuing: Stripe routes a test Issuing card number to Issuing only when the charging account issued the card, and declines it as `incorrect_number` on any other account. So the route does the real parts and simulates the card network:
   - The seller retrieves the token with its own key (`GET /v1/shared_payment/granted_tokens/spt_…`), which proves the token is scoped to it, and the route checks the token's limits.
   - It checks the token's PaymentMethod is the signed-in user's card.
   - It creates the authorization the charge would, with `POST /v1/test_helpers/issuing/authorizations`, so the card's own authorization flow approves or declines it. Fund the card first ("Fund wallet from faucet"), or Bridge declines it as `insufficient_funds`.

   The real seller charge is [`src/app/api/agent-purchase/route.ts`](./src/app/api/agent-purchase/route.ts): a `PaymentIntent` with `payment_method_data[shared_payment_granted_token]=spt_…` and `confirm=true`, made with the seller's key. Stripe enforces the token's limits, so a charge above $5.00, after expiry, or by another seller fails. Use it in live mode. In test mode it fails as described above, and a declined charge still uses the token up.

To enable it, add to `.env.local`:

```env
STRIPE_SECRET_KEY=sk_test_…               # the account that issues the cards
AGENT_SELLER_PROFILE=profile_test_…       # the seller's Stripe profile
AGENT_SELLER_STRIPE_SECRET_KEY=sk_test_…  # the seller's key, to charge the token
```

The seller has to be a **different Stripe account** from the one issuing the cards. Stripe refuses to issue a token to your own [Stripe profile](https://docs.stripe.com/get-started/account/profile) ("the network_id … is the same as the counterparty network_id"). A second sandbox works: create its profile, then use its profile id and test key. To try only the first button, any other account's seller profile will do.

Your Stripe account also needs preview access that Stripe turns on for you. Contact Stripe to request it:

- Creating PaymentMethods from Issuing cards. Without it Stripe answers `Received unknown parameter: card[issuing_card]`.
- Shared Payment Tokens enabled for the account.
- In test mode, Issuing cards accepted for test-mode tokens. Otherwise Stripe only accepts its fixed test card numbers and rejects every Issuing card with `The payment method cannot be used in testmode because it is not a test card.`

Notes:

- **The token route checks ownership.** It takes the browser's Privy access token and only accepts a card id that Privy lists for that user, so one user can't mint tokens on another's card. Never pass an `ic_…` id from the browser straight to Stripe. (The existing test-spend route does take one from the browser; it's a sandbox-only demo affordance.)
- A real agent would get the token from your server and present it at a merchant's checkout, for example in an [MPP](https://mpp.dev) card payment. The merchant runs the PaymentIntent step with its own key.
- Like the simulated purchase, the agent's charge is authorized against the card's funding, so it can be declined, and it shows up in the card's transaction list.

### Agentic tokens

A seller's charge can go over Visa with the card's real number (FPAN) or with a Visa **agentic token**, a network token issued for the agent. With the FPAN, Stripe enforces the token's seller, amount and expiry limits, but Visa and the issuer see an ordinary card-not-present charge.

There's no parameter to ask for an agentic token. When you create a Shared Payment Token from a Visa card, Stripe attempts the enrollment itself, with or without a `customer`. Whether the seller's charge then uses the agentic token depends on Stripe-side settings for your account, the seller and the card's BIN; otherwise the charge silently uses the FPAN. Enrollment can also finish asynchronously, so a charge right after the token is minted may still use the FPAN. Test mode never enrolls, so a sandbox never shows an agentic token.

> **⚠️ Live tokens may use your Visa token requestor registration.** Because enrollment happens on every live token from a Visa card, live enrollment can use the issuing account's Visa Token Requestor ID (TRID) if one is registered. Don't create live tokens until Stripe has confirmed your account is set up for live agentic tokens. The agent routes refuse live keys unless `AGENT_TOKEN_ALLOW_LIVE=true`.

Two optional settings, both off by default:

```env
AGENT_TOKEN_SET_BILLING_EMAIL=true   # send the user's email as the cardholder email
AGENT_TOKEN_ATTACH_CUSTOMER=true     # name a Customer for the user on the token
```

- `AGENT_TOKEN_SET_BILLING_EMAIL` reads the user's email from Privy (`GET /api/v1/users/me` with their access token) and sends it as `billing_details[email]` when creating the PaymentMethod. That's where Stripe reads the cardholder email it sends Visa for enrollment; without it, Stripe uses a placeholder. It's off by default because it hasn't been tried together with `card[issuing_card]`. If Stripe rejects the combination, the PaymentMethod error says so.
- `AGENT_TOKEN_ATTACH_CUSTOMER` finds or creates a Customer on the issuing account, keyed by `metadata[privy_user_id]` among customers with the user's email, and passes `customer` on the token. Enrollment doesn't need it, and doesn't read the Customer's email.

To see which credential paid, set `NEXT_PUBLIC_AGENT_PURCHASE_REAL_CHARGE=true`. **Agent buys** then calls the real seller charge, [`src/app/api/agent-purchase/route.ts`](./src/app/api/agent-purchase/route.ts), instead of the simulation, and the agent buttons also appear for production cards. A real charge only succeeds in live mode, with live `STRIPE_SECRET_KEY` and `AGENT_SELLER_STRIPE_SECRET_KEY` and `AGENT_TOKEN_ALLOW_LIVE=true`. The route expands `latest_charge` and returns the evidence, which the status panel shows as **Paid with: Visa agentic token (network token)** or **plain card number (FPAN)**:

- Seller side: the charge's `payment_method_details.card.network_token.used`.
- Issuer side: the card's newest Issuing authorization for that amount. A non-null `token` means a network token paid, and `wallet` is reported too. This needs the issuing key (`STRIPE_SECRET_KEY`) and the user's card id, which the route checks belongs to them.

Only booleans, ids and the wallet type are returned. No card number or token credential leaves the server.

## SDK version

`CardSummaryView`, `SignUpForCardView`, and `useSignUpForCard` are exported from `@privy-io/react-auth/cards`. These interfaces may include breaking changes between SDK releases, so review the release notes when upgrading and update the integration as needed.

## Relevant links

- [Privy Dashboard](https://dashboard.privy.io)
- [Privy Documentation](https://docs.privy.io)
- [React SDK](https://www.npmjs.com/package/@privy-io/react-auth)
