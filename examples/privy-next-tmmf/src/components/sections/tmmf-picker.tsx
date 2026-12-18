import { TMMF_CHAINS, type TmmfChain, type TmmfEnvironment } from "@/tmmf";

const optionClass = (selected: boolean) =>
  `cursor-pointer rounded-xl px-4 py-2 text-[14px] font-medium capitalize transition-colors duration-150 ${
    selected
      ? "bg-white text-[#040217] shadow-sm"
      : "bg-transparent text-[#6B6B8C] hover:text-[#040217]"
  }`;

/** The environment and the chain the Earn card and the modal trade in. */
export const TmmfPicker = ({
  environment,
  chain,
  showEnvironment,
  onEnvironmentChange,
  onChainChange,
}: {
  environment: TmmfEnvironment;
  chain: TmmfChain;
  /** False keeps the demo on the sandbox. */
  showEnvironment: boolean;
  onEnvironmentChange: (environment: TmmfEnvironment) => void;
  onChainChange: (chain: TmmfChain) => void;
}) => (
  <div className="mb-4 flex flex-col gap-3">
    {showEnvironment && (
      <div className="flex items-center gap-3 text-[14px]">
        <span className="w-24 font-medium">Environment</span>
        <div
          role="group"
          aria-label="Environment"
          className="inline-flex gap-1 rounded-2xl bg-[#E7E7F3] p-1.5"
        >
          {(["sandbox", "production"] as const).map((option) => (
            <button
              key={option}
              type="button"
              aria-pressed={environment === option}
              onClick={() => onEnvironmentChange(option)}
              className={optionClass(environment === option)}
            >
              {option}
            </button>
          ))}
        </div>
      </div>
    )}
    <div className="flex items-center gap-3 text-[14px]">
      <span className="w-24 font-medium">Chain</span>
      <div
        role="group"
        aria-label="Chain"
        className="inline-flex max-w-full flex-wrap gap-1 rounded-2xl bg-[#E7E7F3] p-1.5"
      >
        {TMMF_CHAINS[environment].map((option) => (
          <button
            key={option.id}
            type="button"
            aria-pressed={chain.id === option.id}
            onClick={() => onChainChange(option)}
            className={optionClass(chain.id === option.id)}
          >
            {option.label}
          </button>
        ))}
      </div>
    </div>
  </div>
);
