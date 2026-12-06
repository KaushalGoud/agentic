import { ethers } from "ethers";

export const registryAbi = [
  "function createPending(bytes32,address,uint64,uint64,uint64,uint64,uint16,uint64,uint64,bytes32,bytes)",
  "function activatePolicy(bytes32,bytes32,uint64)",
  "function flagDanger(bytes32,uint16)",
  "function clearFlag(bytes32)",
  "function executeRescue(bytes32)",
  "function slash(bytes32)",
  "function policies(bytes32) view returns (address,address,uint64,uint64,uint64,uint64,uint16,uint64,uint64,uint64,uint64,uint64,uint16,bool,bool,bool,uint64,uint8)"
];

export const vaultAbi = [
  "function healthFactorBps(address) view returns (uint256)",
  "function debt(address) view returns (uint256)"
];

export const oracleAbi = [
  "function isFresh(uint256 maxAge) view returns (bool)",
  "function lastUpdated() view returns (uint256)",
  "function price() view returns (uint256)"
];

export function getRegistry(address: string, signerOrProvider: ethers.Signer | ethers.Provider) {
  return new ethers.Contract(address, registryAbi, signerOrProvider);
}

export async function signQuote(
  guardian: ethers.Wallet,
  args: { policyId: string; premium: bigint; expiry: bigint; nonce: string }
) {
  const hash = ethers.solidityPackedKeccak256(
    ["bytes32", "address", "uint64", "uint64", "bytes32"],
    [args.policyId, guardian.address, args.premium, args.expiry, args.nonce]
  );
  const sig = await guardian.signMessage(ethers.getBytes(hash));
  return { hash, sig };
}

export async function sendAndWait(txPromise: Promise<ethers.TransactionResponse>) {
  const tx = await txPromise;
  const receipt = await tx.wait();
  return { hash: tx.hash, blockNumber: receipt?.blockNumber ?? null, gasUsed: receipt?.gasUsed?.toString() ?? null };
}
