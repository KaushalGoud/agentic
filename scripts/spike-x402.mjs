import "dotenv/config";

const primary = process.env.BLOCKY402_URL || "https://api.testnet.blocky402.com";
const fallback = process.env.X402_FALLBACK_URL || "https://x402.org/facilitator";

async function probe(url) {
  const out = { url };
  try {
    const r = await fetch(url, { method: "GET" });
    out.httpStatus = r.status;
    out.ok = r.ok;
    out.headers = Object.fromEntries([...r.headers.entries()].slice(0, 20));
    const text = await r.text();
    out.bodyPreview = text.slice(0, 500);
  } catch (e) {
    out.error = String(e?.message || e);
  }
  return out;
}

const results = [];
for (const url of [primary, fallback]) results.push(await probe(url));

const summary = {
  note: "Reachability probe only. Full 402->pay->settle needs funded payer + x402 client flow and server-provided 402 challenge.",
  requiredForPass: [
    "HTTP 402 challenge received for paid endpoint",
    "HTS USDC 0.0.429274 payment submitted",
    "settlement/receipt returned",
    "Mirror Node confirms tx + memo policyId"
  ],
  results,
};
console.log(JSON.stringify(summary, null, 2));
