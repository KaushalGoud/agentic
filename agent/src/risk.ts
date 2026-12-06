export type RiskSnapshot = {
  symbol: string;
  ts: string;
  sigma7dPct: number;
  maxDrawdown7dPct: number;
  pDrop10Pct: number;
  pDrop25Pct: number;
  source: string;
};

export async function fetchRiskSnapshot(baseUrl = process.env.RISK_FEED_URL ?? "http://localhost:8787"): Promise<RiskSnapshot> {
  const res = await fetch(`${baseUrl.replace(/\/$/, "")}/risk?symbol=ETH-USD`);
  if (!res.ok) throw new Error(`risk feed failed: ${res.status}`);
  return res.json() as Promise<RiskSnapshot>;
}
