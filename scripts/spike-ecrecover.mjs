import "dotenv/config";
import { spawnSync } from "node:child_process";

const network = process.argv[2] || "hardhat";
console.log(`ECDSA/ecrecover probe via Hardhat network=${network}`);
const args = ["hardhat", "run", "scripts/check-ecrecover.ts"];
if (network !== "hardhat") args.push("--network", network);
const r = spawnSync("npx", args, {
  cwd: new URL("../contracts", import.meta.url),
  stdio: "inherit",
  shell: false,
});
if (r.status !== 0) {
  console.error("Probe failed. For Hedera testnet ensure DEPLOYER_KEY is funded ECDSA and RPC reachable.");
}
process.exit(r.status ?? 1);
