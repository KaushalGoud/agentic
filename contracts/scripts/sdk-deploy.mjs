#!/usr/bin/env node
import dotenv from "dotenv";
import {
  AccountId,
  Client,
  ContractCreateTransaction,
  ContractId,
  Hbar,
  HbarUnit,
  PrivateKey,
} from "@hashgraph/sdk";
import { AbiCoder } from "ethers";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const contractsDir = path.resolve(scriptDir, "..");
const repositoryDir = path.resolve(contractsDir, "..");
dotenv.config({ path: path.resolve(repositoryDir, ".env") });

const deployerKey =
  process.env.HEDERA_ECDSA_PRIVATE_KEY || process.env.DEPLOYER_KEY;
const deployerId =
  process.env.HEDERA_ACCOUNT_ID || process.env.DEPLOYER_ACCOUNT_ID;
const mirrorBase = (
  process.env.MIRROR_BASE || "https://testnet.mirrornode.hedera.com/api/v1"
).replace(/\/$/, "");

if (!deployerKey) {
  console.error("❌ Set HEDERA_ECDSA_PRIVATE_KEY or DEPLOYER_KEY in the root .env");
  process.exit(1);
}
if (!deployerId) {
  console.error("❌ Set HEDERA_ACCOUNT_ID or DEPLOYER_ACCOUNT_ID in the root .env");
  process.exit(1);
}

const client = Client.forTestnet();
const operatorKey = PrivateKey.fromStringECDSA(deployerKey);
client.setOperator(AccountId.fromString(deployerId), operatorKey);
const abiCoder = AbiCoder.defaultAbiCoder();

async function verifyOperatorKey() {
  const response = await fetch(`${mirrorBase}/accounts/${deployerId}`);
  if (!response.ok) {
    throw new Error(`Could not look up testnet account ${deployerId}: HTTP ${response.status}`);
  }

  const account = await response.json();
  if (account.key?._type !== "ECDSA_SECP256K1" || typeof account.key.key !== "string") {
    throw new Error(`Account ${deployerId} does not have a single ECDSA_SECP256K1 key`);
  }

  const localPublicKey = operatorKey.publicKey.toStringRaw().toLowerCase().replace(/^0x/, "");
  const accountPublicKey = account.key.key.toLowerCase().replace(/^0x/, "");
  if (localPublicKey !== accountPublicKey) {
    throw new Error(
      `The selected private key does not match testnet account ${deployerId}. ` +
      "Check which HEDERA_*/DEPLOYER_* values the script selects; no deployment was attempted.",
    );
  }

  console.log(`✅ Signing key verified for account ${deployerId}`);
}

function readArtifact(name) {
  const artifactPath = path.resolve(
    contractsDir,
    "artifacts",
    "contracts",
    `${name}.sol`,
    `${name}.json`,
  );
  return JSON.parse(fs.readFileSync(artifactPath, "utf8"));
}

async function deployContract(bytecode, constructorTypes = [], constructorArgs = []) {
  const constructorParameters = constructorTypes.length
    ? Buffer.from(abiCoder.encode(constructorTypes, constructorArgs).slice(2), "hex")
    : new Uint8Array();
  const bytecodeBytes = Buffer.from(bytecode.replace(/^0x/, ""), "hex");
  const initcode = Buffer.concat([bytecodeBytes, constructorParameters]);
  const transaction = new ContractCreateTransaction()
    .setBytecode(initcode)
    .setGas(3_000_000)
    .setMaxTransactionFee(Hbar.from(100, HbarUnit.Hbar));
  const response = await transaction.execute(client);
  const receipt = await response.getReceipt(client);
  const contractId = receipt.contractId;
  if (!contractId) {
    throw new Error("Deployment receipt did not include a contract ID");
  }
  const safeId = contractId.toString().replace(/\./g, "-");
  console.log(`📦 Deployed: ${contractId}`);
  console.log(`   📄 HashScan: https://hashscan.io/testnet/contract/${safeId}`);
  return { contractId, solidityAddr: contractId.toSolidityAddress() };
}

async function main() {
  await verifyOperatorKey();
  console.log("🚀 Starting Hedera SDK Contract Deployment\n");

  let mockResult;
  if (process.env.MOCK_USDC_CONTRACT_ID) {
    const contractId = ContractId.fromString(process.env.MOCK_USDC_CONTRACT_ID);
    mockResult = { contractId, solidityAddr: contractId.toSolidityAddress() };
    console.log(`📦 Reusing MockUSDC: ${contractId}`);
  } else {
    console.log("📦 Step 1: Deploying MockUSDC...");
    mockResult = await deployContract(readArtifact("MockUSDC").bytecode);
  }

  console.log("\n📦 Step 2: Deploying PriceOracle...");
  const oracleResult = await deployContract(
    readArtifact("PriceOracle").bytecode,
    ["uint256"],
    [1_000_000n],
  );

  console.log("\n📦 Step 3: Deploying LiquidationVault...");
  const vaultResult = await deployContract(
    readArtifact("LiquidationVault").bytecode,
    ["address", "address"],
    [mockResult.solidityAddr, oracleResult.solidityAddr],
  );

  console.log("\n📦 Step 4: Deploying AgentPolicyGuard...");
  const guardResult = await deployContract(readArtifact("AgentPolicyGuard").bytecode);

  console.log("\n📦 Step 5: Deploying GuardianRegistry...");
  const registryResult = await deployContract(
    readArtifact("GuardianRegistry").bytecode,
    ["address", "address", "address"],
    [mockResult.solidityAddr, vaultResult.solidityAddr, oracleResult.solidityAddr],
  );

  console.log("\n📦 Step 6: Deploying QuoteVerifier...");
  const verifierResult = await deployContract(readArtifact("QuoteVerifier").bytecode);

  console.log("\n✅ All contracts deployed successfully!");
  console.log("\n📋 Deployment Summary:");
  for (const [name, result] of [
    ["MockUSDC", mockResult],
    ["PriceOracle", oracleResult],
    ["LiquidationVault", vaultResult],
    ["AgentPolicyGuard", guardResult],
    ["GuardianRegistry", registryResult],
    ["QuoteVerifier", verifierResult],
  ]) {
    console.log(`   ${name}: ${result.contractId}`);
  }
}

main()
  .catch((error) => {
    console.error("❌ Deployment failed:", error);
    process.exitCode = 1;
  })
  .finally(() => client.close());
