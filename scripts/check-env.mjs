import "dotenv/config";

const requiredSpike = [
  "HASHIO_RPC",
  "MIRROR_BASE",
  "HTS_USDC_TOKEN_ID",
  "DEPLOYER_KEY",
  "GUARDIAN_ACCOUNT_ID",
  "GUARDIAN_EVM_ADDRESS",
  "GUARDIAN_PRIVATE_KEY",
  "VERIFIER_ACCOUNT_ID",
  "VERIFIER_EVM_ADDRESS",
  "VERIFIER_PRIVATE_KEY",
  "KEEPER_ACCOUNT_ID",
  "KEEPER_EVM_ADDRESS",
  "KEEPER_PRIVATE_KEY",
];
const optional = ["PAYER_ACCOUNT_ID","DEPLOYER_KEY","ORACLE_CONTRACT","REGISTRY_CONTRACT","VAULT_CONTRACT","BLOCKY402_URL","X402_FALLBACK_URL"];

const missing = requiredSpike.filter((k) => !process.env[k]);
const presentOptional = optional.filter((k) => !!process.env[k]);
console.log(JSON.stringify({
  spikeReady: missing.length === 0,
  missing,
  presentOptional,
  note: "PAYER_ACCOUNT_ID optional for wallet-connect demo; external payer still must hold >=164 HTS USDC and be associated to 0.0.429274."
}, null, 2));
process.exit(missing.length ? 1 : 0);
