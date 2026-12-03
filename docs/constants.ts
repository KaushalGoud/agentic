// Staked Sentinel Market v1-lite — frozen constants
// Source of truth: sentinel-plan.txt. Do not revise spec unless spike/test forces it.

export const NETWORK = {
  chainId: 296,
  name: "hedera-testnet",
  hashioRpc: "https://testnet.hashio.io/api",
  mirrorNodeBase: "https://testnet.mirrornode.hedera.com/api/v1",
} as const;

export const TOKENS = {
  htsUsdc: {
    tokenId: "0.0.429274",
    decimals: 6,
    role: "real", // premium, x402 costs, real P&L headline
  },
  mockUsdc: {
    role: "mock", // vault/stake/advance/bond accounting only; never sum with real HTS
  },
  hbar: {
    role: "gas-only",
  },
} as const;

export const X402 = {
  primary: {
    facilitator: "https://api.testnet.blocky402.com",
    feePayer: "0.0.7162784",
  },
  fallback: {
    facilitator: "https://x402.org/facilitator",
    feePayer: "0.0.9185802",
  },
} as const;

export const ERC8004_TESTNET = {
  identityRegistry: "0x8004A818BFB912233c491871b3d84c89A494BD9e",
  reputationRegistry: "0x8004B663056A597Dffe9eCcC1965A193B7388713",
  validationRegistry: "0x8004Cb1BF31DAf7788923b405b754f57acEB4272",
} as const;

export const MATH_BPS = {
  BPS: 10_000n,
  MIN_BUY_HF_BPS: 14_000n,      // 1.40
  TRIGGER_HF_BPS: 11_000n,      // 1.10
  TARGET_HF_BPS: 12_000n,       // 1.20
  LIQUIDATION_HF_BPS: 10_000n,  // 1.00
  LT_BPS: 9_800n,               // 0.98
  QUOTE_VALIDITY_FLOOR_BPS: 10_200n, // HF_buy * (1-drop) >= 1.02
} as const;

export const POLICY = {
  termDays: 7,
  oneRescueMax: true,
  pendingTimeoutSec: 10 * 60, // 10 min demo default; pendingDeadline=min(quote.expiry, createdAt+timeout)
  maxPendingPerGuardian: 2,
  maxOracleAgeSec: 15,
  demoOracleUpdateSec: 5,
  g1DeadlineSec: 60,
  g2DeadlineSecTarget: 30, // lock to 90 if Mirror Node lag unsafe
  g2DeadlineSecFallback: 90,
} as const;

export const DEMO_POSITION = {
  collateralUsdc: 1000n,
  debtUsdc: 700n,
  reserveUsdc: 60n,
  liquidationPenaltyBps: 1_000n, // 10%
  liquidationLossProxyUsdc: 70n,
} as const;

export const GUARDIANS = {
  g1: {
    name: "guardian1.sentinel.eth",
    premiumUsdc: 41n,
    bondMockUsdc: 55n,
    advanceCapMockUsdc: 35n,
    penaltyBufferMockUsdc: 20n,
    rep: 98,
    deadlineSec: 60,
    coverageDropBps: 2_500n, // 25%
    eligible: true,
  },
  g2: {
    name: "guardian2.sentinel.eth",
    premiumUsdc: 49n,
    bondMockUsdc: 80n,
    advanceCapMockUsdc: 60n,
    penaltyBufferMockUsdc: 20n,
    rep: 97,
    deadlineSec: 30, // validate in spike
    coverageDropBps: 2_700n, // 27%
    eligible: true,
  },
  g3: {
    name: "guardian3.sentinel.eth",
    premiumUsdc: 26n,
    bondMockUsdc: 20n,
    advanceCapMockUsdc: 0n,
    penaltyBufferMockUsdc: 20n,
    rep: 90,
    deadlineSec: 60,
    coverageDropBps: 2_500n,
    eligible: false,
    rejectReason: "cap 0 and bond 20 < premium 26",
  },
} as const;

export const DEMO_RESCUE = {
  dropBps: 2_500n,
  collateralAfterDropUsdc: 750n,
  hfBeforeRescueBps: 10_500n, // 1.05
  minRepayUsdc: 88n,
  safetyBufferUsdc: 2n,
  repayUsdc: 90n,
  reserveUsedUsdc: 60n,
  advanceUsedUsdc: 30n,
  debtAfterUsdc: 610n,
  hfAfterRescueBps: 12_050n, // 1.205
} as const;

export const DEMO_TWIN_30_DROP = {
  dropBps: 3_000n,
  protectedCollateralUsdc: 700n,
  protectedDebtUsdc: 610n,
  protectedHfFloor: "1.12", // 1.1246 floor-displayed
  unprotectedCollateralUsdc: 700n,
  unprotectedDebtUsdc: 700n,
  unprotectedHf: "0.98",
  unprotectedLossUsdc: 70n,
} as const;

export const PARTIAL_RESCUE_TEST = {
  flagDropBps: 2_200n,
  fallDropBps: 2_600n,
  requiredRepayUsdc: 98n,
  reservePlusCapUsdc: 95n,
  actualRepayUsdc: 95n, // min(98,60+35)
  slashIfNoSuccessfulRescue: true,
} as const;

export const PRICING_DEMO = {
  sigma7dBps: 2_140n, // 21.4%
  triggerDropBps: 2_140n,
  p: 0.5, // conservative heuristic; barrier estimate ~0.32 at b=sigma
  g1: { data: 9n, advance: 30n, capitalCharge: 8n, margin: 9n, premium: 41n },
  g2: { data: 9n, advance: 46n, capitalCharge: 8n, margin: 9n, premium: 49n },
} as const;

export const PORTFOLIO_DEMO = {
  policies: [
    { kind: "no-crash", premium: 41n, data: 5n, analysis: 4n, mockAdvance: 0n, mockSlash: 0n },
    { kind: "no-crash", premium: 41n, data: 5n, analysis: 4n, mockAdvance: 0n, mockSlash: 0n },
    { kind: "rescue",   premium: 41n, data: 5n, analysis: 4n, mockAdvance: 30n, mockSlash: 0n },
    { kind: "slashed",  premium: 41n, data: 5n, analysis: 4n, mockAdvance: 0n, mockSlash: 55n },
    { kind: "rejected", premium: 0n,  data: 0n, analysis: 0n, mockAdvance: 0n, mockSlash: 0n },
  ],
  paidPolicies: 4,
  totalPremiumReal: 164n,
  totalDataAnalysisReal: 36n,
  realHtsNet: 128n, // headline
  mockAdvance: 30n,
  mockSlash: 55n,
  economicFootnote: 43n, // 128 - 85 notional; NOT headline
  externalPayerMinUsdc: 164n,
} as const;

export const EVENTS = [
  "QUOTE",
  "PENDING_CREATED",
  "PAYMENT_VERIFIED",
  "POLICY_ACTIVATED",
  "REFUND",
  "DANGER_FLAGGED",
  "FLAG_CLEARED",
  "RESCUE_EXECUTED",
  "SLASHED",
  "POLICY_EXPIRED",
  "REJECTED",
] as const;
