import { ethers } from "ethers";
import fs from "fs";

const rpc = process.env.HASHIO_RPC || "https://testnet.hashio.io/api";
const pk = process.env.DEPLOYER_KEY;
if (!pk) throw new Error("no DEPLOYER_KEY");
const provider = new ethers.JsonRpcProvider(rpc, 296);
const wallet = new ethers.Wallet(pk, provider);

const artifact = JSON.parse(fs.readFileSync("artifacts/contracts/QuoteVerifier.sol/QuoteVerifier.json","utf8"));
const factory = new ethers.ContractFactory(artifact.abi, artifact.bytecode, wallet);
console.log("deploying from", wallet.address);
const c = await factory.deploy();
console.log("tx", c.deploymentTransaction().hash);
const receipt = await c.deploymentTransaction().wait();
console.log("mined block", receipt.blockNumber);
const addr = await c.getAddress();
console.log("deployed", addr);

const policyId = ethers.id("policy-1");
const premium = 41n;
const expiry = BigInt(Math.floor(Date.now()/1000)+600);
const nonce = ethers.id("nonce-1");
const hash = await c.quoteHash(policyId, wallet.address, premium, expiry, nonce);
const sig = await wallet.signMessage(ethers.getBytes(hash));
const recovered = await c.recover(hash, sig);
console.log(JSON.stringify({guardian: wallet.address, recovered, matches: recovered.toLowerCase()===wallet.address.toLowerCase(), addr, deployTx: c.deploymentTransaction().hash, hash}, null, 2));
process.exit(0);
