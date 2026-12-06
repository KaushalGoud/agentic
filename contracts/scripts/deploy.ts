import { ethers } from "hardhat";

async function main() {
  const [deployer] = await ethers.getSigners();
  if (!deployer) throw new Error("No signer. Set DEPLOYER_KEY in .env");
  console.log("deployer", deployer.address);

  const Mock = await ethers.getContractFactory("MockUSDC", deployer);
  const mock = await Mock.deploy();
  await mock.waitForDeployment();

  const Oracle = await ethers.getContractFactory("PriceOracle", deployer);
  const oracle = await Oracle.deploy(1_000_000n); // $1.00, 1e6
  await oracle.waitForDeployment();

  const Vault = await ethers.getContractFactory("LiquidationVault", deployer);
  const vault = await Vault.deploy(await mock.getAddress(), await oracle.getAddress());
  await vault.waitForDeployment();

  const Guard = await ethers.getContractFactory("AgentPolicyGuard", deployer);
  const guard = await Guard.deploy();
  await guard.waitForDeployment();

  const Reg = await ethers.getContractFactory("GuardianRegistry", deployer);
  const reg = await Reg.deploy(await mock.getAddress(), await vault.getAddress(), await oracle.getAddress());
  await reg.waitForDeployment();

  const Verifier = await ethers.getContractFactory("QuoteVerifier", deployer);
  const verifier = await Verifier.deploy();
  await verifier.waitForDeployment();

  const out = {
    deployer: deployer.address,
    mockUsdc: await mock.getAddress(),
    oracle: await oracle.getAddress(),
    vault: await vault.getAddress(),
    guard: await guard.getAddress(),
    registry: await reg.getAddress(),
    quoteVerifier: await verifier.getAddress(),
  };
  console.log(JSON.stringify(out, null, 2));
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
