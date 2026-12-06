import test from "node:test";
import assert from "node:assert/strict";
import { quoteForGuardian, stressProbabilityFromSigma, rankQuotes } from "./index.js";

test("sigma7d 21.4% maps to ~0.5 heuristic", () => {
  const p = stressProbabilityFromSigma(21.4);
  assert.ok(p > 0.49 && p < 0.51);
});

test("G3 rejected on 30% drop at HF 1.40", () => {
  const q = quoteForGuardian(
    { id: "G3", coverageDropBps: 3000, advanceCapUsdc: 50, penaltyBufferUsdc: 30, dataCostUsdc: 5, marginUsdc: 6, deadlineSec: 30 },
    { policyId: "0x" + "11".repeat(32), collateralUsdc: 1000, debtUsdc: 700, hfBps: 14000, sigma7dPct: 21.4, reserveUsdc: 60, nonce: "0x" + "22".repeat(32), expirySec: 9999999999 }
  );
  assert.equal(q.buyable, false);
  assert.match(q.reason, /reject/);
});

test("ranking selects G1 then G2", () => {
  const r = rankQuotes({ policyId: "0x" + "11".repeat(32), collateralUsdc: 1000, debtUsdc: 700, hfBps: 14000, sigma7dPct: 21.4, reserveUsdc: 60, nonce: "0x" + "22".repeat(32), expirySec: 9999999999 });
  assert.equal(r.selected?.guardian, "G1");
  assert.equal(r.rejected[0]?.guardian, "G3");
});
