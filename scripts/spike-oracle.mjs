import "dotenv/config";
import { ethers } from "ethers";

const rpc = process.env.HASHIO_RPC || "https://testnet.hashio.io/api";
const pk = process.env.KEEPER_PRIVATE_KEY;
const oracleAddr = process.env.ORACLE_CONTRACT;
const intervalMs = Number(process.env.DEMO_ORACLE_UPDATE_SEC || 5) * 1000;
const durationSec = Number(process.argv[2] || 30);
const maxAge = Number(process.env.MAX_ORACLE_AGE_SEC || 15);

if (!pk || !oracleAddr) {
  console.error("Missing KEEPER_PRIVATE_KEY or ORACLE_CONTRACT. Set env then rerun.");
  console.error("Usage: node scripts/spike-oracle.mjs [durationSeconds]");
  process.exit(1);
}

const abi = [
  "function setPrice(uint256 newPrice) external",
  "function price() view returns (uint256)",
  "function lastUpdated() view returns (uint256)",
  "function isFresh(uint256 maxAge) view returns (bool)"
];
const provider = new ethers.JsonRpcProvider(rpc, 296);
const wallet = new ethers.Wallet(pk, provider);
const oracle = new ethers.Contract(oracleAddr, abi, wallet);

const start = Date.now();
let ok = 0, fail = 0;
let price = 1_000_000n;
console.log(JSON.stringify({ rpc, oracle: oracleAddr, keeper: wallet.address, intervalMs, durationSec, maxAge }, null, 2));

while (Date.now() - start < durationSec * 1000) {
  const t0 = Date.now();
  try {
    // small deterministic wiggle for demo; keeps freshness primary.
    price = price === 1_000_000n ? 999_000n : 1_000_000n;
    const tx = await oracle.setPrice(price);
    const rcpt = await tx.wait();
    ok++;
    console.log(JSON.stringify({ ok: true, txHash: rcpt?.hash, price: price.toString(), ms: Date.now() - t0 }));
  } catch (e) {
    fail++;
    console.log(JSON.stringify({ ok: false, err: String(e?.shortMessage || e?.message || e), ms: Date.now() - t0 }));
  }
  await new Promise((r) => setTimeout(r, intervalMs));
}

const last = await oracle.lastUpdated();
const fresh = await oracle.isFresh(maxAge);
console.log(JSON.stringify({ summary: { ok, fail, lastUpdated: last.toString(), fresh, withinMaxAgeSec: maxAge } }, null, 2));
