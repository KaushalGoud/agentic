import "dotenv/config";
import express from "express";

const app = express();
const port = Number(process.env.RISK_ANALYST_PORT ?? 8788);

app.get("/health", (_req, res) => res.json({ ok: true, service: "risk-analyst", x402: "not-wired-yet" }));

// TODO: wrap with @x402/express HederaExactEvmScheme + Blocky402 facilitator.
// This endpoint is intentionally deterministic so demo agents need no AI API key.
app.get("/analyze", (req, res) => {
  const hfBps = Number(req.query.hfBps ?? 14000);
  const dropBps = Number(req.query.dropBps ?? 2500);
  const debtUsdc = Number(req.query.debtUsdc ?? 700);
  const sigma7dPct = Number(req.query.sigma7dPct ?? 21.4);

  const postDropHfBps = Math.floor((hfBps * (10000 - dropBps)) / 10000);
  const trigger = hfBps < 11000;
  const buyAllowed = hfBps >= 14000 && postDropHfBps >= 10200;
  const suggestedCoverageDropBps = postDropHfBps >= 10200 ? dropBps : 2500;
  const suggestedAdvanceCapUsdc = Math.min(80, Math.ceil(debtUsdc * 0.12));
  const confidence = 0.82;

  res.json({
    ok: true,
    ts: new Date().toISOString(),
    model: "deterministic-risk-rules-v1",
    inputs: { hfBps, dropBps, debtUsdc, sigma7dPct },
    output: {
      buyAllowed,
      trigger,
      postDropHfBps,
      recommended: {
        coverageDropBps: suggestedCoverageDropBps,
        advanceCapUsdc: suggestedAdvanceCapUsdc,
        deadlineSec: 30,
      },
      rationale: [
        "No AI API key used; rule-based deterministic analysis.",
        `postDropHfBps=${postDropHfBps} (floor 10200).`,
        trigger ? "HF below trigger 1.10." : "HF above trigger 1.10.",
      ],
      confidence,
    },
    payment: { required: false, note: "x402 paywall to be added for real paid call." },
  });
});

app.listen(port, () => {
  console.log(`risk-analyst listening on :${port}`);
  console.log(`GET http://localhost:${port}/analyze?hfBps=14000&dropBps=2500&debtUsdc=700`);
});
