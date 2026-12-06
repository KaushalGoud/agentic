export type LedgerLine =
  | { kind: "real"; event: string; token: "HTS_USDC"; amount: number; ref?: string }
  | { kind: "mock"; event: string; token: "MockUSDC"; amount: number; ref?: string }
  | { kind: "hbar"; event: string; token: "HBAR"; amount: number; ref?: string };

export type HcsEvent = {
  ts: string;
  type: string;
  policyId: string;
  actor: string;
  payload: Record<string, unknown>;
  tx?: string;
  hashscan?: string;
};

export function makeEvent(input: Omit<HcsEvent, "ts">): HcsEvent {
  return { ts: new Date().toISOString(), ...input };
}

export function formatHeadline(lines: LedgerLine[]) {
  const real = lines.filter((l) => l.kind === "real").reduce((s, l) => s + (l.event.includes("cost") ? -Math.abs(l.amount) : l.amount), 0);
  const mock = lines.filter((l) => l.kind === "mock").reduce((s, l) => s + l.amount, 0);
  return { realHtsUsdcNet: +real.toFixed(6), mockUsdcNet: +mock.toFixed(6), note: "Real HTS USDC and MockUSDC are separate; never summed." };
}

export function hashscanTx(txIdOrHash: string) {
  if (txIdOrHash.startsWith("0x")) return `https://hashscan.io/testnet/transaction/${txIdOrHash}`;
  return `https://hashscan.io/testnet/transaction/${encodeURIComponent(txIdOrHash)}`;
}
