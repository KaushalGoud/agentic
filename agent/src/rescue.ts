import { ethers } from "ethers";
import { config, requireContractAddresses } from "./config.js";
import { getRegistry, oracleAbi, vaultAbi, sendAndWait } from "./executor.js";

export async function rescueIfNeeded(args: { policyId: string; user: string }) {
  const { registry, vault, oracle } = requireContractAddresses();
  if (!config.guardian1Key) throw new Error("Missing env: GUARDIAN1_EVM_PRIVATE_KEY");
  const provider = new ethers.JsonRpcProvider(config.rpc, 296);
  const guardian = new ethers.Wallet(config.guardian1Key, provider);
  const reg = getRegistry(registry, guardian);
  const vaultC = new ethers.Contract(vault, vaultAbi, provider);
  const oracleC = new ethers.Contract(oracle, oracleAbi, provider);

  const fresh: boolean = await oracleC.isFresh(15);
  const hf: bigint = await vaultC.healthFactorBps(args.user);
  if (!fresh) return { ok: false as const, reason: "oracle stale", hf: hf.toString() };
  if (hf >= 12000n) return { ok: false as const, reason: "hf already safe", hf: hf.toString() };

  const onchain = await sendAndWait(reg.executeRescue(args.policyId));
  const hfAfter: bigint = await vaultC.healthFactorBps(args.user);
  return { ok: true as const, beforeHf: hf.toString(), afterHf: hfAfter.toString(), onchain };
}

// CLI: node --import tsx src/rescue.ts <policyId> <userEvm>
if (import.meta.url === `file://${process.argv[1]}`) {
  const [policyId, user] = process.argv.slice(2);
  if (!policyId || !user) {
    console.error("usage: node --import tsx src/rescue.ts <policyId> <userEvm>");
    process.exit(2);
  }
  rescueIfNeeded({ policyId, user }).then((r) => { console.log(JSON.stringify(r, null, 2)); process.exit(r.ok ? 0 : 1); })
    .catch((e) => { console.error(e); process.exit(1); });
}
