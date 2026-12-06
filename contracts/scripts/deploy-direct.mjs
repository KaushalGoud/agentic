import { ethers } from "ethers";
import fs from "fs";

const rpc = process.env.HASHIO_RPC || "https://testnet.hashio.io/api";
const mirror = process.env.MIRROR_BASE || "https://testnet.mirrornode.hedera.com/api/v1";
const pk = process.env.DEPLOYER_KEY;
if (!pk) throw new Error("no DEPLOYER_KEY");
const provider = new ethers.JsonRpcProvider(rpc, 296);
const wallet = new ethers.Wallet(pk, provider);

async function waitMirror(txHash, timeoutMs=120000) {
  const start=Date.now();
  while(Date.now()-start < timeoutMs){
    const r = await fetch(`${mirror}/contracts/results/${txHash}`);
    if (r.ok) {
      const j = await r.json();
      if (j && j.contract_id) return j;
    }
    await new Promise(res=>setTimeout(res,3000));
  }
  throw new Error(`mirror timeout for ${txHash}`);
}

async function deploy(name, args=[]) {
  const artifact = JSON.parse(fs.readFileSync(`artifacts/contracts/${name}.sol/${name}.json`,"utf8"));
  const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
  const c = await factory.deploy(...args, { gasLimit: 3000000 });
  const hash = c.deploymentTransaction().hash;
  console.log(`sent ${name} tx=${hash}`);
  const m = await waitMirror(hash);
  const addr = m.address ? (m.address.startsWith('0x') ? m.address : '0x'+m.address) : null;
  console.log(`deployed ${name} contract_id=${m.contract_id} evm=${addr}`);
  return { name, txHash: hash, contractId: m.contract_id, address: addr };
}

const out = {};
out.deployer = wallet.address;
console.log("deployer", wallet.address);
out.mockUsdc = await deploy("MockUSDC");
out.oracle = await deploy("PriceOracle", [1_000_000n]);
out.vault = await deploy("LiquidationVault", [out.mockUsdc.address, out.oracle.address]);
out.guard = await deploy("AgentPolicyGuard");
out.registry = await deploy("GuardianRegistry", [out.mockUsdc.address, out.vault.address, out.oracle.address]);
out.quoteVerifier = await deploy("QuoteVerifier");
console.log("RESULT="+JSON.stringify(out, null, 2));
process.exit(0);
