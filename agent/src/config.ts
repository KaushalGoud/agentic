import "dotenv/config";

function req(name: string): string {
  const v = process.env[name];
  if (!v) throw new Error(`Missing env: ${name}`);
  return v;
}
function opt(name: string): string | undefined {
  const v = process.env[name];
  return v && v.trim() ? v : undefined;
}

export const config = {
  rpc: process.env.RPC_URL ?? "https://testnet.hashio.io/api",
  mirrorBase: process.env.MIRROR_BASE ?? "https://testnet.mirrornode.hedera.com/api/v1",
  htsTokenId: process.env.HTS_USDC_TOKEN_ID ?? "0.0.429274",
  registry: opt("REGISTRY_ADDRESS") ?? "",
  vault: opt("VAULT_ADDRESS") ?? "",
  oracle: opt("ORACLE_ADDRESS") ?? "",
  guard: opt("GUARD_ADDRESS") ?? "",
  verifierKey: opt("VERIFIER_EVM_PRIVATE_KEY"),
  guardian1Key: opt("GUARDIAN1_EVM_PRIVATE_KEY"),
  guardian2Key: opt("GUARDIAN2_EVM_PRIVATE_KEY"),
  keeperKey: opt("KEEPER_EVM_PRIVATE_KEY"),
  user: opt("USER_EVM_ADDRESS") ?? "",
};

export function requireContractAddresses() {
  for (const k of ["registry", "vault", "oracle"] as const) {
    if (!config[k]) throw new Error(`Missing env: ${k.toUpperCase()}_ADDRESS`);
  }
  return { registry: config.registry, vault: config.vault, oracle: config.oracle, guard: config.guard };
}
