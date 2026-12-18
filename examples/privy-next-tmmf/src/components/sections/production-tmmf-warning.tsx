export const ProductionTmmfWarning = () => (
  <p className="mb-4 w-full max-w-[480px] rounded-xl bg-[#FFF4E5] p-3 text-[13px] font-light text-[#663C00]">
    Production uses real money and real identities. Sign-up submits the
    user&apos;s details to the fund issuer for review, and a purchase sends real
    USDC. Your app needs production access to tokenized money market funds:
    without it, production requests fail with a 403 error.
  </p>
);
