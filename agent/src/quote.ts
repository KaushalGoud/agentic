import { ethers } from "ethers";
import { config } from "./config.js";
import { signQuote } from "./executor.js";

export async function makeSignedQuote(args: {
  guardianKey?: string;
  policyId: string;
  premiumUsdc: number; // 6dp USDC
  expirySec: number;
  nonce?: string;
}) {
  const key = args.guardianKey ?? config.guardian1Key;
  if (!key) throw new Error("Missing guardian private key");
  const wallet = new ethers.Wallet(key);
  const nonce = (args.nonce ?? ethers.hexlify(ethers.randomBytes(32))) as `0x${string}`;
  const premium = BigInt(Math.round(args.premiumUsdc * 1_000_000));
  const expiry = BigInt(args.expirySec);
  const signed = await signQuote(wallet, { policyId: args.policyId, premium, expiry, nonce });
  return {
    guardian: wallet.address,
    policyId: args.policyId,
    premium: premium.toString(),
    premiumUsdc: args.premiumUsdc,
    expiry: expiry.toString(),
    nonce,
    signature: signed.sig,
    quoteHash: signed.hash,
  };
}

// CLI: node --import tsx src/quote.ts <policyId> <premiumUsdc> <expirySec> [guardian=1|2]
if (import.meta.url === `file://${process.argv[1]}`) {
  const [policyId, premiumUsdc, expirySec, which] = process.argv.slice(2);
  if (!policyId || !premiumUsdc || !expirySec) {
    console.error("usage: node --import tsx src/quote.ts <policyId> <premiumUsdc> <expirySec> [1|2]");
    process.exit(2);
  }
  const guardianKey = which === "2" ? config.guardian2Key : config.guardian1Key;
  makeSignedQuote({ guardianKey, policyId, premiumUsdc: Number(premiumUsdc), expirySec: Number(expirySec) })
    .then((r) => console.log(JSON.stringify(r, null, 2)))
    .catch((e) => { console.error(e); process.exit(1); });
}
