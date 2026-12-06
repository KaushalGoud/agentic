import { fetchRiskSnapshot } from "./risk.js";
import { rankQuotes } from "./market.js";

async function main() {
  const snapshot = await fetchRiskSnapshot().catch(() => null);
  const sigma7dPct = snapshot?.sigma7dPct ?? 21.4;
  const out = rankQuotes({
    policyId: "0x" + "11".repeat(32),
    collateralUsdc: 1000,
    debtUsdc: 700,
    hfBps: 14000,
    sigma7dPct,
    reserveUsdc: 60,
    nonce: "0x" + "22".repeat(32),
    expirySec: Math.floor(Date.now() / 1000) + 600,
  });
  console.log(JSON.stringify({ source: snapshot?.source ?? "fallback-constant", sigma7dPct, ...out }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
