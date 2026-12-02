import type { AgentPurchase, AgentToken, ChargedAgentPurchase } from "./use-agent-payment-token";

const PAID_WITH_LABELS: Record<ChargedAgentPurchase["credential"]["paidWith"], string> = {
  agentic_token: "Visa agentic token (network token)",
  fpan: "plain card number (FPAN)",
  unknown: "unknown",
};

/** The latest agent token and purchase, so the ids can be looked up in the Stripe Dashboard. */
export const AgentPaymentStatus = ({
  token,
  purchase,
}: {
  token: AgentToken | null;
  purchase: AgentPurchase | null;
}) => {
  if (!token) return null;

  return (
    <div className="mt-4 rounded-md border border-[#E2E3F0] p-3 text-[14px]">
      <p className="font-semibold">Agent payment token</p>
      <dl className="mt-2 grid grid-cols-[max-content_1fr] gap-x-3 gap-y-1">
        <dt className="text-gray-500">Token</dt>
        <dd className="font-mono break-all">{token.tokenId}</dd>
        <dt className="text-gray-500">Limit</dt>
        <dd>
          ${(token.maxAmount / 100).toFixed(2)}, until{" "}
          {new Date(token.expiresAt * 1000).toLocaleTimeString()}
        </dd>
        <dt className="text-gray-500">Seller</dt>
        <dd className="font-mono break-all">{token.sellerProfile}</dd>
        <dt className="text-gray-500">Mode</dt>
        <dd>{token.livemode ? "live" : "test"}</dd>
        <dt className="text-gray-500">Cardholder email</dt>
        <dd>{token.billingEmailSent ? "sent on the PaymentMethod" : "not sent (Stripe uses a placeholder)"}</dd>
        {token.customerId && (
          <>
            <dt className="text-gray-500">Customer</dt>
            <dd className="font-mono break-all">{token.customerId}</dd>
          </>
        )}
        {purchase?.simulated && (
          <>
            <dt className="text-gray-500">Purchase (simulated)</dt>
            <dd className="font-mono break-all">
              {purchase.authorizationId} ({purchase.approved ? "approved" : "declined"}
              {purchase.declineReason ? `, ${purchase.declineReason}` : ""})
            </dd>
          </>
        )}
        {purchase && !purchase.simulated && <ChargedPurchaseRows purchase={purchase} />}
      </dl>
    </div>
  );
};

const ChargedPurchaseRows = ({ purchase }: { purchase: ChargedAgentPurchase }) => {
  const { credential } = purchase;
  const { issuer } = credential;

  return (
    <>
      <dt className="text-gray-500">Purchase</dt>
      <dd className="font-mono break-all">
        {purchase.paymentIntentId} ({purchase.succeeded ? "succeeded" : purchase.status}
        {purchase.declineReason ? `, ${purchase.declineReason}` : ""})
      </dd>
      <dt className="text-gray-500">Paid with</dt>
      <dd className="font-semibold">{PAID_WITH_LABELS[credential.paidWith]}</dd>
      <dt className="text-gray-500">Seller charge</dt>
      <dd className="break-all">
        <span className="font-mono">network_token.used</span>:{" "}
        {credential.sellerNetworkTokenUsed === null ? "n/a" : String(credential.sellerNetworkTokenUsed)}
        {purchase.chargeId ? <span className="font-mono"> ({purchase.chargeId})</span> : null}
      </dd>
      <dt className="text-gray-500">Issuer authorization</dt>
      <dd className="break-all">
        {issuer.checked ? (
          <>
            <span className="font-mono">token</span>: {issuer.networkTokenUsed ? "present" : "null"},{" "}
            <span className="font-mono">wallet</span>: {issuer.wallet ?? "null"}
            <span className="font-mono"> ({issuer.authorizationId})</span>
          </>
        ) : (
          `not checked: ${issuer.reason}`
        )}
      </dd>
    </>
  );
};
