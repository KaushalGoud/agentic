export const BPS = 10_000n;
export const MIN_BUY_HF_BPS = 14_000n;
export const TRIGGER_HF_BPS = 11_000n;
export const TARGET_HF_BPS = 12_000n;

export type GuardianConfig = {
  id: "G1" | "G2" | "G3";
  coverageDropBps: number; // 2500/2700
  advanceCapUsdc: number; // 30/50
  penaltyBufferUsdc: number; // 25/30
  dataCostUsdc: number; // 5
  marginUsdc: number; // 4/5
  deadlineSec: number; // 30 or 90
};

export type QuoteInput = {
  policyId: string;
  collateralUsdc: number;
  debtUsdc: number;
  hfBps: number;
  sigma7dPct: number; // 21.4 means 21.4%
  reserveUsdc: number;
  nonce: string;
  expirySec: number;
};

export function stressProbabilityFromSigma(sigma7dPct: number): number {
  // v1 heuristic (conservative, overstated vs barrier-like estimate), per plan.
  // sigma7d=21.4% => p=0.5 (demo)
  if (sigma7dPct <= 0) return 0.01;
  const p = (sigma7dPct / 100) * (7 / 30) * 10; // scaled heuristic
  return Math.max(0.01, Math.min(0.95, Number(p.toFixed(4))));
}

export function minRepayUsdc(collateralValue: number, debt: number): number {
  // ceil(debt - collateralValue*0.98/1.20)
  const rhsFloor = Math.floor((collateralValue * 9800) / 12000);
  if (debt <= rhsFloor) return 0;
  return debt - rhsFloor;
}

export function requiredAdvanceCap(minRepay: number, buffer: number, reserve: number): number {
  const needed = minRepay + buffer - reserve;
  return Math.max(0, needed);
}

export function quoteForGuardian(g: GuardianConfig, input: QuoteInput) {
  const hfAfterDrop = Math.floor((input.hfBps * (10_000 - g.coverageDropBps)) / 10_000);
  const buyable = input.hfBps >= 14_000 && hfAfterDrop >= 10_200;
  const minRepay = minRepayUsdc(input.collateralUsdc, input.debtUsdc);
  const capNeeded = requiredAdvanceCap(minRepay, 2, input.reserveUsdc);
  const capOk = g.advanceCapUsdc >= capNeeded;
  const pStress = stressProbabilityFromSigma(input.sigma7dPct);
  const expectedPayout = +(pStress * g.advanceCapUsdc).toFixed(4);
  const capitalCharge = +(0.10 * g.advanceCapUsdc).toFixed(2);
  const premium = +(g.dataCostUsdc + expectedPayout + capitalCharge + g.marginUsdc).toFixed(2); // USDC
  const bond = g.advanceCapUsdc + g.penaltyBufferUsdc;
  const bondOk = bond >= premium;
  return {
    guardian: g.id,
    policyId: input.policyId,
    buyable,
    capOk,
    bondOk,
    reason: !buyable ? "reject: HF/drop unsafe" : !capOk ? "reject: cap insufficient" : !bondOk ? "reject: bond<premium" : "ok",
    premiumUsdc: premium,
    pStress,
    expectedPayoutUsdc: expectedPayout,
    dataCostUsdc: g.dataCostUsdc,
    capitalChargeUsdc: capitalCharge,
    marginUsdc: g.marginUsdc,
    advanceCapUsdc: g.advanceCapUsdc,
    penaltyBufferUsdc: g.penaltyBufferUsdc,
    bondUsdc: bond,
    reserveUsdc: input.reserveUsdc,
    coverageDropBps: g.coverageDropBps,
    deadlineSec: g.deadlineSec,
    expirySec: input.expirySec,
    nonce: input.nonce,
    minRepayUsdc: minRepay,
  };
}

export const DEFAULT_GUARDIANS: GuardianConfig[] = [
  { id: "G1", coverageDropBps: 2500, advanceCapUsdc: 30, penaltyBufferUsdc: 25, dataCostUsdc: 5, marginUsdc: 4, deadlineSec: 30 },
  { id: "G2", coverageDropBps: 2700, advanceCapUsdc: 50, penaltyBufferUsdc: 30, dataCostUsdc: 5, marginUsdc: 5, deadlineSec: 30 },
  { id: "G3", coverageDropBps: 3000, advanceCapUsdc: 50, penaltyBufferUsdc: 30, dataCostUsdc: 5, marginUsdc: 6, deadlineSec: 30 },
];
