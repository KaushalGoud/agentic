import "dotenv/config";
import express from "express";

const app = express();
const port = Number(process.env.RISK_FEED_PORT ?? 8787);

type RiskPayload = {
  symbol: string;
  ts: string;
  sigma7dPct: number;
  maxDrawdown7dPct: number;
  pDrop10Pct: number;
  pDrop25Pct: number;
  source: "deterministic-demo-feed";
  note: string;
};

// Deterministic demo snapshot (frozen in plan): sigma7d=21.4% => pStress band 0.5
const SNAPSHOT: RiskPayload = {
  symbol: "ETH-USD",
  ts: new Date().toISOString(),
  sigma7dPct: 21.4,
  maxDrawdown7dPct: 18.2,
  pDrop10Pct: 0.31,
  pDrop25Pct: 0.12,
  source: "deterministic-demo-feed",
  note: "No AI API key required. Deterministic quote inputs for guardian agents; paid depth is a separate x402 endpoint.",
};

app.get("/health", (_req, res) => res.json({ ok: true, service: "risk-feed", ts: new Date().toISOString() }));

app.get("/risk", (req, res) => {
  const symbol = String(req.query.symbol ?? "ETH-USD");
  // For v1 demo we return the frozen snapshot; symbol is echoed for client clarity.
  res.json({ ...SNAPSHOT, symbol, ts: new Date().toISOString() });
});

app.listen(port, () => {
  console.log(`risk-feed listening on :${port}`);
  console.log(`GET http://localhost:${port}/risk`);
});
