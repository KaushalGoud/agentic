import { ethers } from "ethers";
import { config, requireContractAddresses } from "./config.js";
import { getRegistry, oracleAbi, vaultAbi, sendAndWait } from "./executor.js";

export type KeeperConfig = {
  rpc: string;
  privateKey: string;
  registry: string;
  vault: string;
  oracle: string;
  policyId: string;
  user: string;
  dropBps: number;
  maxOracleAgeSec: number;
};

export async function checkAndAct(cfg: KeeperConfig) {
  const provider = new ethers.JsonRpcProvider(cfg.rpc, 296);
  const wallet = new ethers.Wallet(cfg.privateKey, provider);
  const reg = getRegistry(cfg.registry, wallet);
  const vault = new ethers.Contract(cfg.vault, vaultAbi, provider);
  const oracle = new ethers.Contract(cfg.oracle, oracleAbi, provider);

  const fresh: boolean = await oracle.isFresh(cfg.maxOracleAgeSec);
  const hf: bigint = await vault.healthFactorBps(cfg.user);
  const actions: string[] = [];
  if (!fresh) return { fresh, hf: hf.toString(), actions, note: "oracle stale; no action" };
  if (hf < 11000n) {
    const r = await sendAndWait(reg.flagDanger(cfg.policyId, cfg.dropBps));
    actions.push(`flagDanger:${r.hash}`);
  } else {
    actions.push("no-op:hf-ok");
  }
  return { fresh, hf: hf.toString(), actions };
}

// CLI: node --import tsx src/keeper.ts <policyId> <user> <dropBps>
if (import.meta.url === `file://${process.argv[1]}`) {
  (async () => {
    const { registry, vault, oracle } = requireContractAddresses();
    const [policyId, user, dropBpsStr] = process.argv.slice(2);
    if (!policyId || !user) {
      console.error("usage: node --import tsx src/keeper.ts <policyId> <userEvm> [dropBps]");
      process.exit(2);
    }
    if (!config.keeperKey) throw new Error("Missing env: KEEPER_EVM_PRIVATE_KEY");
    const out = await checkAndAct({
      rpc: config.rpc,
      privateKey: config.keeperKey,
      registry, vault, oracle,
      policyId,
      user,
      dropBps: Number(dropBpsStr ?? 2500),
      maxOracleAgeSec: 15,
    });
    console.log(JSON.stringify(out, null, 2));
  })().catch((e) => { console.error(e); process.exit(1); });
}
