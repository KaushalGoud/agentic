import "dotenv/config";
import { spawnSync } from "node:child_process";

const steps = [
  { name: "env", cmd: ["node", ["scripts/check-env.mjs"]] },
  { name: "x402-reachability", cmd: ["node", ["scripts/spike-x402.mjs"]] },
  { name: "ecrecover-local", cmd: ["node", ["scripts/spike-ecrecover.mjs", "hardhat"]] },
];

const results = [];
for (const s of steps) {
  const r = spawnSync(s.cmd[0], s.cmd[1], { stdio: "inherit", shell: false });
  results.push({ name: s.name, exitCode: r.status ?? 1 });
}

const network = process.env.DEPLOYER_KEY ? "hederaTestnet" : null;
if (network) {
  const r = spawnSync("node", ["scripts/spike-ecrecover.mjs", "hederaTestnet"], { stdio: "inherit", shell: false });
  results.push({ name: "ecrecover-hedera", exitCode: r.status ?? 1 });
} else {
  results.push({ name: "ecrecover-hedera", exitCode: null, skipped: "missing DEPLOYER_KEY" });
}

console.log("\n== SPIKE SUMMARY ==");
console.log(JSON.stringify(results, null, 2));
console.log("Manual still required: real x402 settle + Mirror lag sample + oracle relay (needs deployed oracle) + HTS memo tx check. Record in docs/spike.md");
