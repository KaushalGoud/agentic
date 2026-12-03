import "dotenv/config";
const base = process.env.MIRROR_BASE || "https://testnet.mirrornode.hedera.com/api/v1";
const token = process.env.HTS_USDC_TOKEN_ID || "0.0.429274";
const accounts = [process.env.PAYER_ACCOUNT_ID, process.env.GUARDIAN_ACCOUNT_ID].filter(Boolean);
if (accounts.length < 2) {
  console.error("Set PAYER_ACCOUNT_ID and GUARDIAN_ACCOUNT_ID in .env");
  process.exit(1);
}
for (const id of accounts) {
  const res = await fetch(`${base}/accounts/${id}/tokens?token.id=${token}`);
  const json = await res.json();
  console.log(id, JSON.stringify(json?.tokens ?? json, null, 2));
}
