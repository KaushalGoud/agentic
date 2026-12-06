import { ethers } from "hardhat";

async function main() {
  const [guardian] = await ethers.getSigners();
  if (!guardian) throw new Error("No signer. Set DEPLOYER_KEY in .env");
  const Verifier = await ethers.getContractFactory("QuoteVerifier", guardian);
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();

  const policyId = ethers.id("policy-1");
  const premium = 41n;
  const expiry = BigInt(Math.floor(Date.now() / 1000) + 600);
  const nonce = ethers.id("nonce-1");
  const hash = await verifier.quoteHash(policyId, guardian.address, premium, expiry, nonce);
  const sig = await guardian.signMessage(ethers.getBytes(hash));
  const recovered = await verifier.recover(hash, sig);

  console.log(JSON.stringify({
    guardian: guardian.address,
    recovered,
    matches: recovered.toLowerCase() === guardian.address.toLowerCase(),
    hash,
    sig,
  }, null, 2));
  if (recovered.toLowerCase() !== guardian.address.toLowerCase()) throw new Error("recover mismatch");
}

main().catch((e) => { console.error(e); process.exit(1); });
