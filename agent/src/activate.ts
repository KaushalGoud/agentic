import { ethers } from "ethers";
import { config, requireContractAddresses } from "./config.js";
import { getRegistry, sendAndWait } from "./executor.js";
import { waitForMirrorTx, verifyHtsUsdcPayment, consensusToUnixSeconds } from "./hedera.js";

export async function activateFromHtsTx(args: {
  policyId: string;
  htsTransactionId: string; // Hedera tx id (0.0.x@seconds.nanos)
  expectedReceiverAccountId: string; // guardian Hedera account id (0.0.x)
  minAmountTiny: number;
}) {
  const { registry } = requireContractAddresses();
  if (!config.verifierKey) throw new Error("Missing env: VERIFIER_EVM_PRIVATE_KEY");
  const provider = new ethers.JsonRpcProvider(config.rpc, 296);
  const verifier = new ethers.Wallet(config.verifierKey, provider);
  const reg = getRegistry(registry, verifier);

  const tx = await waitForMirrorTx(args.htsTransactionId);
  const check = verifyHtsUsdcPayment(tx, {
    tokenId: config.htsTokenId,
    expectedReceiver: args.expectedReceiverAccountId,
    minAmountTiny: args.minAmountTiny,
    memoMustContain: args.policyId,
  });
  if (!check.ok) {
    return { ok: false as const, check };
  }
  const paidAt = BigInt(consensusToUnixSeconds(check.consensusTimestamp!));
  const htsTxHash = ethers.keccak256(ethers.toUtf8Bytes(check.txId!)); // bytes32 binding in contract
  const onchain = await sendAndWait(reg.activatePolicy(args.policyId, htsTxHash, paidAt));
  return { ok: true as const, check, paidAt: paidAt.toString(), onchain };
}

// CLI: node --import tsx src/activate.ts <policyId> <htsTxId> <guardianAccountId> <minAmountTiny>
if (import.meta.url === `file://${process.argv[1]}`) {
  const [policyId, htsTransactionId, expectedReceiverAccountId, minAmountTiny] = process.argv.slice(2);
  if (!policyId || !htsTransactionId || !expectedReceiverAccountId || !minAmountTiny) {
    console.error("usage: node --import tsx src/activate.ts <policyId> <htsTxId> <guardianAccountId> <minAmountTiny>");
    process.exit(2);
  }
  activateFromHtsTx({ policyId, htsTransactionId, expectedReceiverAccountId, minAmountTiny: Number(minAmountTiny) })
    .then((r) => { console.log(JSON.stringify(r, null, 2)); process.exit(r.ok ? 0 : 1); })
    .catch((e) => { console.error(e); process.exit(1); });
}
