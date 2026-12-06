#!/usr/bin/env node
require("dotenv").config();

const { Client, PrivateKey, ContractCreateTransaction, AccountId } = require("@hashgraph/sdk");
const fs = require("fs");
const path = require("path");

// Use your .env accounts directly
const deployerKey = process.env.DEPLOYER_KEY;
const deployerId = process.env.DEPLOYER_ACCOUNT_ID;

if (!deployerKey) { console.error("❌ DEPLOYER_KEY missing"); process.exit(1); }

const operatorKey = PrivateKey.fromStringECDSA(deployerKey);
const client = Client.forTestnet();
client.setOperator(AccountId.fromString(deployerId), operatorKey);

// ============================================================
// HELPER: Deploy a contract via ContractCreateFlow
// ============================================================
async function deployContract(bytecode, constructorArgs = []) {
  const tx = new ContractCreateTransaction()
    .setBytecode(bytecode)
    .setGas(3000000)
    .setMaxTransactionalGas(3000000)
    .setConstructorParameters(constructorArgs);
  const receipt = await tx.execute(client);
  const contractId = receipt.contractId;
  const solidityAddr = contractId.toSolidityAddress();
  console.log(`📦 Deployed: ${contractId.toString()}`);
  return { contractId, solidityAddr, txId: receipt.transactionId };
}

// ============================================================
// MAIN: Deploy all 6 contracts in sequence
// ============================================================
async function main() {
  console.log("🚀 Starting Hedera SDK Contract Deployment\n");
  
  // STEP 1: Deploy MockUSDC
  console.log("📦 Step 1: Deploying MockUSDC...");
  const mockBytecode = fs.readFileSync(path.resolve(__dirname, "..", "artifacts", "contracts", "MockUSDC.sol", "MockUSDC.json"));
  const mockArtifact = JSON.parse(mockBytecode);
  const mockResult = await deployContract(mockArtifact.bytecode);
  console.log(`   📄 HashScan: https://hashscan.io/testnet/contract/${mockResult.contractId.toString().replace(/\./g, '-')}`);
  
  // STEP 2: Deploy PriceOracle
  console.log("\n📦 Step 2: Deploying PriceOracle...");
  const oracleBytecode = fs.readFileSync(path.resolve(__dirname, "..", "artifacts", "contracts", "PriceOracle.sol", "PriceOracle.json"));
  const oracleArtifact = JSON.parse(oracleBytecode);
  const oracleResult = await deployContract(oracleArtifact.bytecode, [1000000n]);
  console.log(`   📄 HashScan: https://hashscan.io/testnet/contract/${oracleResult.contractId.toString().replace(/\./g, '-')}`);
  
  // STEP 3: Deploy LiquidationVault
  console.log("\n📦 Step 3: Deploying LiquidationVault...");
  const vaultBytecode = fs.readFileSync(path.resolve(__dirname, "..", "artifacts", "contracts", "LiquidationVault.sol", "LiquidationVault.json"));
  const vaultArtifact = JSON.parse(vaultBytecode);
  const vaultConstructorArgs = [oracleResult.solidityAddr, mockResult.solidityAddr];
  const vaultResult = await deployContract(vaultArtifact.bytecode, vaultConstructorArgs);
  console.log(`   📄 HashScan: https://hashscan.io/testnet/contract/${vaultResult.contractId.toString().replace(/\./g, '-')}`);
  
  // STEP 4: Deploy AgentPolicyGuard
  console.log("\n📦 Step 4: Deploying AgentPolicyGuard...");
  const guardBytecode = fs.readFileSync(path.resolve(__dirname, "..", "artifacts", "contracts", "AgentPolicyGuard.sol", "AgentPolicyGuard.json"));
  const guardArtifact = JSON.parse(guardBytecode);
  const guardResult = await deployContract(guardArtifact.bytecode);
  console.log(`   📄 HashScan: https://hashscan.io/testnet/contract/${guardResult.contractId.toString().replace(/\./g, '-')}`);
  
  // STEP 5: Deploy GuardianRegistry
  console.log("\n📦 Step 5: Deploying GuardianRegistry...");
  const regBytecode = fs.readFileSync(path.resolve(__dirname, "..", "artifacts", "contracts", "GuardianRegistry.sol", "GuardianRegistry.json"));
  const regArtifact = JSON.parse(regBytecode);
  const regConstructorArgs = [mockResult.solidityAddr, vaultResult.solidityAddr, oracleResult.solidityAddr];
  const regResult = await deployContract(regArtifact.bytecode, regConstructorArgs);
  console.log(`   📄 HashScan: https://hashscan.io/testnet/contract/${regResult.contractId.toString().replace(/\./g, '-')}`);
  
  // STEP 6: Deploy QuoteVerifier
  console.log("\n📦 Step 6: Deploying QuoteVerifier...");
  const verifierBytecode = fs.readFileSync(path.resolve(__dirname, "..", "artifacts", "contracts", "QuoteVerifier.sol", "QuoteVerifier.json"));
  const verifierArtifact = JSON.parse(verifierBytecode);
  const verifierResult = await deployContract(verifierArtifact.bytecode);
  console.log(`   📄 HashScan: https://hashscan.io/testnet/contract/${verifierResult.contractId.toString().replace(/\./g, '-')}`);
  
  console.log("\n✅ All contracts deployed successfully!");
  
  // ============================================================
  // DEPLOYMENT SUMMARY
  // ============================================================
  console.log("\n📋 Deployment Summary:");
  const contracts = [
    ["MockUSDC", mockResult.contractId],
    ["PriceOracle", oracleResult.contractId],
    ["LiquidationVault", vaultResult.contractId],
    ["AgentPolicyGuard", guardResult.contractId],
    ["GuardianRegistry", regResult.contractId],
    ["QuoteVerifier", verifierResult.contractId]
  ];
  
  for (const [name, id] of contracts) {
    const safeId = id.toString().replace(/\./g, '-');
    console.log(`   ${name}: ${id.toString()} → HashScan: https://hashscan.io/testnet/contract/${safeId}`);
  }
  
  // Verify MockUSDC name onchain
  const { ContractCallQuery } = require("@hashgraph/sdk");
  const mockQuery = new (require("@hashgraph/sdk").ContractCallQuery())
    .setContractId(mockResult.contractId)
    .setFunctionSelector("name()");
  const mockName = await mockQuery.execute(client);
  console.log(`   MockUSDC name: ${mockName}`);
  
  process.exit(0);
}

main().catch(err => { console.error("❌ Deployment failed:", err); process.exit(1); });