import "dotenv/config";
const base = process.env.MIRROR_BASE || "https://testnet.mirrornode.hedera.com/api/v1";
const txId = process.argv[2];
if (!txId) {
  console.error("Usage: node scripts/spike-mirror.mjs <transactionId>");
  process.exit(1);
}
const res = await fetch(`${base}/transactions/${txId}`);
const json = await res.json();
const tx = json?.transactions?.[0];
console.log(JSON.stringify({
  transaction_id: tx?.transaction_id,
  consensus_timestamp: tx?.consensus_timestamp,
  memo_base64: tx?.memo_base64,
  memo_decoded: tx?.memo_base64 ? Buffer.from(tx.memo_base64, "base64").toString("utf8") : null,
  result: tx?.result,
}, null, 2));
