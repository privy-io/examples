"use client";

import { useCallback, useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import { useSignUpForCard } from "@privy-io/react-auth/cards";

import { CARD_CHAINS, type CardEnvironment } from "@/chains";
import Section from "../reusables/section";
import { showErrorToast, showSuccessToast } from "../ui/custom-toast";
import { AgentPaymentStatus } from "./agent-payment-status";
import type { CardContainerMode } from "./card-container-mode";
import { CardContainerToggle } from "./card-container-toggle";
import { CardEnvironmentToggle } from "./card-environment-toggle";
import { CardSignUpModal } from "./card-sign-up-modal";
import { CardSummaryContainer } from "./card-summary-container";
import { findEmbeddedWallet } from "./find-embedded-wallet";
import { FundingWalletStatus } from "./funding-wallet-status";
import { getCardSignUpOptions } from "./get-card-sign-up-options";
import { ProductionCardWarning } from "./production-card-warning";
import { useActiveCard } from "./use-active-card";
import { REAL_CHARGE, useAgentPaymentToken } from "./use-agent-payment-token";
import { useEarnActions } from "./use-earn-actions";
import { useEarnBalances } from "./use-earn-balances";
import { useSimulatedCardSpend } from "./use-simulated-card-spend";
import { useWalletFunding } from "./use-wallet-funding";

const PRODUCTION_SPEND_APPROVAL = (() => {
  const stablecoinAddress = process.env.NEXT_PUBLIC_CARD_USDC_ADDRESS;
  const spenderAddress = process.env.NEXT_PUBLIC_CARD_SPENDER_ADDRESS;
  if (!stablecoinAddress || !spenderAddress) return null;
  return { stablecoinAddress, spenderAddress };
})();

const SANDBOX_ONLY = process.env.NEXT_PUBLIC_CARD_SANDBOX_ONLY === "true";

const Cards = () => {
  const { user, getAccessToken } = usePrivy();
  const { signUp } = useSignUpForCard();
  const [isSigningUp, setIsSigningUp] = useState(false);
  const [environment, setEnvironment] =
    useState<CardEnvironment>("sandbox");
  const [containerMode, setContainerMode] =
    useState<CardContainerMode>("modal");
  const [openView, setOpenView] = useState<
    "signup" | "summary" | null
  >(null);
  const wallet = findEmbeddedWallet(user?.linkedAccounts ?? []);
  const chain = CARD_CHAINS[environment];
  const isSandbox = environment === "sandbox";
  const { cardId, setCardId, error, isLoading, totalCards, reload } =
    useActiveCard({
    userId: user?.id,
    environment,
    getAccessToken,
  });
  const { fund, isFunding } = useWalletFunding({
    address: wallet?.address,
    token: chain.token,
  });
  const {
    depositToEarn,
    withdrawFromEarn,
    sendOusd,
    pending: pendingEarnAction,
  } = useEarnActions({
    walletId: wallet?.id,
    walletAddress: wallet?.address,
    cardId,
    getAccessToken,
  });
  const earnBalances = useEarnBalances({
    cardId: isSandbox ? null : cardId,
    walletId: wallet?.id,
    walletAddress: wallet?.address,
    getAccessToken,
    refreshKey: pendingEarnAction,
  });
  const canUseEarn =
    Boolean(wallet && cardId) && !pendingEarnAction;
  const { simulate, isSpending, label } = useSimulatedCardSpend({
    cardId,
    environment,
    getAccessToken,
  });
  // Production cards only through the real seller charge, which needs live keys server-side.
  const showAgentPayments = isSandbox || REAL_CHARGE;
  const agent = useAgentPaymentToken({
    cardId: showAgentPayments ? cardId : null,
    getAccessToken,
  });
  const agentActions = showAgentPayments
    ? [
        {
          name:
            agent.pending === "token"
              ? "Creating token…"
              : `Give an agent a ${agent.tokenLabel} token`,
          function: agent.createToken,
          disabled: !cardId || agent.pending !== null,
        },
        {
          name:
            agent.pending === "purchase"
              ? "Agent paying…"
              : `Agent buys ${agent.purchaseLabel} with the token${agent.simulated ? " (simulated)" : ""}`,
          function: agent.buyWithToken,
          disabled: !agent.token || agent.pending !== null,
        },
      ]
    : [];

  const closeView = useCallback(() => setOpenView(null), []);

  const switchEnvironment = (next: CardEnvironment) => {
    if (isSigningUp) return;
    setOpenView(null);
    setEnvironment(next);
  };

  const onReplaced = (nextCardId: string) => {
    setCardId(nextCardId);
    showSuccessToast("Card replaced. Showing the new card.");
  };

  const openCardSignUp = async () => {
    if (!wallet || isSigningUp) return;

    setIsSigningUp(true);
    try {
      const token = await getAccessToken();
      if (!token) throw new Error("No access token");
      const options = await getCardSignUpOptions({
        environment,
        walletId: wallet.id,
        accessToken: token,
      });
      setOpenView("signup");
      const result = await signUp(options);
      setCardId(result.id);
      showSuccessToast("Card is ready.");
      setOpenView("summary");
    } catch (error) {
      if (
        !(error instanceof Error) ||
        error.message !== "User cancelled card sign-up"
      ) {
        showErrorToast(
          error instanceof Error ? error.message : "Card sign-up failed",
        );
      }
      // Closing after the card is created but before its approval settles still reads as a cancel,
      // so look the card up again rather than assume there is none.
      reload();
    } finally {
      setIsSigningUp(false);
      setOpenView((view) => (view === "signup" ? null : view));
    }
  };

  return (
    <>
      <Section
        name="Cards"
        description="Sign up for a card, then review its balance, transactions, and details."
        filepath="src/components/sections/cards"
        actions={[
          {
            name: isSigningUp ? "Signing up…" : "Sign up for a card",
            function: openCardSignUp,
            disabled: !wallet || isSigningUp,
          },
          {
            name: "View card summary",
            function: () => setOpenView("summary"),
            disabled: !wallet || !cardId,
          },
          ...(isSandbox
            ? [
                {
                  name: isFunding ? "Funding…" : "Fund wallet from faucet",
                  function: fund,
                  disabled: !wallet || isFunding,
                },
                {
                  name: isSpending
                    ? "Simulating…"
                    : `Simulate a ${label} purchase`,
                  function: simulate,
                  disabled: !cardId || isSpending,
                },
              ]
            : [
                {
                  name:
                    pendingEarnAction === "deposit"
                      ? "Depositing…"
                      : "Deposit OUSD to Earn",
                  function: depositToEarn,
                  disabled: !canUseEarn,
                },
                {
                  name:
                    pendingEarnAction === "withdraw"
                      ? "Withdrawing…"
                      : "Withdraw OUSD from Earn",
                  function: withdrawFromEarn,
                  disabled: !canUseEarn,
                },
                {
                  name: pendingEarnAction === "send" ? "Sending…" : "Send OUSD",
                  function: sendOusd,
                  disabled: !canUseEarn,
                },
              ]),
          ...agentActions,
        ]}
      >
        {!SANDBOX_ONLY && (
          <CardEnvironmentToggle
            value={environment}
            onChange={switchEnvironment}
          />
        )}
        <CardContainerToggle
          value={containerMode}
          onChange={setContainerMode}
        />
        <FundingWalletStatus
          address={wallet?.address}
          cardId={cardId}
          error={error}
          isLoading={isLoading}
          isSandbox={isSandbox}
          chainLabel={chain.label}
          token={chain.token}
          totalCards={totalCards}
          earnBalances={earnBalances}
        />
        {showAgentPayments && (
          <AgentPaymentStatus token={agent.token} purchase={agent.purchase} />
        )}
        {!isSandbox && (
          <ProductionCardWarning
            isConfigured={Boolean(PRODUCTION_SPEND_APPROVAL)}
          />
        )}
      </Section>

      {openView === "signup" && <CardSignUpModal />}
      {openView === "summary" && cardId && (
        <CardSummaryContainer
          cardId={cardId}
          environment={environment}
          mode={containerMode}
          onClose={closeView}
          onReplaced={onReplaced}
        />
      )}
    </>
  );
};

export default Cards;
