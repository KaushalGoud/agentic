import "dotenv/config";

const base = process.env.MIRROR_BASE || "https://testnet.mirrornode.hedera.com/api/v1";
const txId = process.argv[2];
const expected = process.argv[3]; // policyId string
if (!txId) {
  console.error("Usage: node scripts/spike-memo.mjs <transactionId> [expectedPolicyId]");
  process.exit(1);
}
const res = await fetch(`${base}/transactions/${encodeURIComponent(txId)}`);
const json = await res.json();
const tx = json?.transactions?.[0];
const memo = tx?.memo_base64 ? Buffer.from(tx.memo_base64, "base64").toString("utf8") : null;
const pass = expected ? memo?.includes(expected) : Boolean(memo);
console.log(JSON.stringify({
  transaction_id: tx?.transaction_id,
  consensus_timestamp: tx?.consensus_timestamp,
  result: tx?.result,
  memo_base64: tx?.memo_base64,
  memo_decoded: memo,
  expected,
  containsExpected: expected ? memo?.includes(expected) ?? false : null,
  pass,
}, null, 2));
process.exit(pass ? 0 : 2);
