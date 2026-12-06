import "dotenv/config";

const base = process.env.MIRROR_BASE || "https://testnet.mirrornode.hedera.com/api/v1";
const txId = process.argv[2];
const maxWaitMs = Number(process.argv[3] || 30000);
const intervalMs = 1000;

if (!txId) {
  console.error("Usage: node scripts/spike-mirror.mjs <transactionId> [maxWaitMs]");
  process.exit(1);
}

const started = Date.now();
let attempt = 0;
while (Date.now() - started <= maxWaitMs) {
  attempt++;
  const res = await fetch(`${base}/transactions/${encodeURIComponent(txId)}`);
  if (res.ok) {
    const json = await res.json();
    const tx = json?.transactions?.[0];
    if (tx) {
      const seenMs = Date.now() - started;
      const consensus = tx.consensus_timestamp ? Number(tx.consensus_timestamp) * 1000 : null;
      console.log(JSON.stringify({
        found: true,
        attempts: attempt,
        visibilityLagMs: seenMs,
        transaction_id: tx.transaction_id,
        consensus_timestamp: tx.consensus_timestamp,
        consensus_to_visibility_ms_estimate: consensus ? Math.max(0, seenMs - Math.max(0, Date.now() - consensus)) : null,
        memo_base64: tx.memo_base64,
        memo_decoded: tx.memo_base64 ? Buffer.from(tx.memo_base64, "base64").toString("utf8") : null,
        result: tx.result,
        name: tx.name,
      }, null, 2));
      process.exit(0);
    }
  }
  await new Promise((r) => setTimeout(r, intervalMs));
}

console.log(JSON.stringify({ found: false, attempts: attempt, waitedMs: Date.now() - started, txId }, null, 2));
process.exit(2);
