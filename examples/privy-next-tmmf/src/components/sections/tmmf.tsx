"use client";

import { useState } from "react";
import { usePrivy } from "@privy-io/react-auth";
import {
  TMMF_USER_EXITED,
  TmmfEarnCardView,
  useTmmf,
  type TmmfFlowOptions,
} from "@privy-io/react-auth/tmmf";

import { TMMF_CHAINS, type TmmfChain, type TmmfEnvironment } from "@/tmmf";
import Section from "../reusables/section";
import { showErrorToast, showSuccessToast } from "../ui/custom-toast";
import { findFundWallet } from "./find-fund-wallet";
import { ProductionTmmfWarning } from "./production-tmmf-warning";
import { TmmfPicker } from "./tmmf-picker";

const SANDBOX_ONLY = process.env.NEXT_PUBLIC_TMMF_SANDBOX_ONLY === "true";

/** Whether the modal ended because the user closed it, which is not an error. */
const isUserExit = (error: unknown) =>
  error === TMMF_USER_EXITED ||
  (error instanceof Error && error.message === TMMF_USER_EXITED);

const Tmmf = () => {
  const { user } = usePrivy();
  const { signUp, buy, sell, openBalance } = useTmmf();
  const [environment, setEnvironment] = useState<TmmfEnvironment>("sandbox");
  const [chain, setChain] = useState<TmmfChain>(TMMF_CHAINS.sandbox[0]);
  const wallet = findFundWallet(
    user?.linkedAccounts ?? [],
    chain.walletChainType,
  );
  const options: TmmfFlowOptions | null = wallet
    ? { walletId: wallet.id, chain: chain.id, environment }
    : null;

  const switchEnvironment = (next: TmmfEnvironment) => {
    setEnvironment(next);
    setChain(TMMF_CHAINS[next][0]);
  };

  /** Opens a modal flow, and reports how it ended. */
  const run = (flow: () => Promise<string | null>) => async () => {
    try {
      const message = await flow();
      if (message) showSuccessToast(message);
    } catch (error) {
      if (isUserExit(error)) return;
      showErrorToast(error instanceof Error ? error.message : "The flow failed");
    }
  };

  return (
    <Section
      name="Tokenized money market funds"
      description="The Earn card shows the fund and the user's holding. Its buttons, and the ones below, open the Privy modal to sign up, buy, and sell."
      filepath="src/components/sections/tmmf"
      actions={
        options
          ? [
              {
                name: "Sign up",
                function: run(async () => {
                  const { status } = await signUp(options);
                  return `Sign-up status: ${status}`;
                }),
              },
              {
                name: "Buy shares",
                function: run(async () => {
                  const order = await buy(options);
                  return `Purchase placed: ${order.id}`;
                }),
              },
              {
                name: "Sell shares",
                function: run(async () => {
                  const order = await sell(options);
                  return `Sale placed: ${order.id}`;
                }),
              },
              {
                name: "View balance",
                function: run(async () => {
                  await openBalance(options);
                  return null;
                }),
              },
            ]
          : []
      }
    >
      <TmmfPicker
        environment={environment}
        chain={chain}
        showEnvironment={!SANDBOX_ONLY}
        onEnvironmentChange={switchEnvironment}
        onChainChange={setChain}
      />
      {environment === "production" && <ProductionTmmfWarning />}
      {/* The Earn card has no padding of its own: it sits in the app's content column. */}
      <div className="mx-auto w-full max-w-[480px] rounded-3xl bg-white p-6 shadow-sm">
        {options ? (
          // A new key reads the card's data again in the new environment or chain.
          <TmmfEarnCardView
            key={`${environment}:${chain.id}`}
            {...options}
          />
        ) : (
          <p className="text-[14px] font-light">
            This user has no embedded {chain.walletChainType} wallet. Log in as a
            new user to create one.
          </p>
        )}
      </div>
    </Section>
  );
};

export default Tmmf;
