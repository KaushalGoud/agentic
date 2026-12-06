import { rankQuotes } from "./market.js";

const result = rankQuotes({
  policyId: "0x" + "11".repeat(32),
  collateralUsdc: 1000,
  debtUsdc: 700,
  hfBps: 14000,
  sigma7dPct: 21.4,
  reserveUsdc: 60,
  nonce: "0x" + "22".repeat(32),
  expirySec: Math.floor(Date.now() / 1000) + 600,
});

console.log(JSON.stringify(result, null, 2));
