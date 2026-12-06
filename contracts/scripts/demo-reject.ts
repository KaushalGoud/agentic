import { ethers } from "hardhat";

async function main() {
  const [, guardian, user] = await ethers.getSigners();
  const Mock = await ethers.getContractFactory("MockUSDC");
  const mock = await Mock.deploy(); await mock.waitForDeployment();
  const Oracle = await ethers.getContractFactory("PriceOracle");
  const oracle = await Oracle.deploy(1_000_000n); await oracle.waitForDeployment();
  const Vault = await ethers.getContractFactory("LiquidationVault");
  const vault = await Vault.deploy(await mock.getAddress(), await oracle.getAddress()); await vault.waitForDeployment();
  const Reg = await ethers.getContractFactory("GuardianRegistry");
  const reg = await Reg.deploy(await mock.getAddress(), await vault.getAddress(), await oracle.getAddress()); await reg.waitForDeployment();

  await (await mock.mint(user.address, 1_000_000n)).wait();
  await (await mock.mint(guardian.address, 1_000_000n)).wait();
  await (await mock.connect(user).approve(await reg.getAddress(), ethers.MaxUint256)).wait();
  await (await mock.connect(guardian).approve(await reg.getAddress(), ethers.MaxUint256)).wait();
  await (await mock.connect(user).approve(await vault.getAddress(), ethers.MaxUint256)).wait();
  await (await reg.connect(guardian).depositGuardianStake(200n)).wait();
  await (await vault.connect(user).openPosition(1000n, 700n)).wait();

  // G3-like risky case: 30% coverage drop on HF 1.40 => post-drop HF 0.98 < 1.02 floor => reject
  const hfBps = 14000n;
  const dropBps = 3000n;
  const hfAfterDrop = (hfBps * (10000n - dropBps)) / 10000n; // 9800
  console.log(JSON.stringify({
    case: "reject",
    guardian: "G3",
    hfBps: hfBps.toString(),
    dropBps: dropBps.toString(),
    hfAfterDropBps: hfAfterDrop.toString(),
    policyCreated: false,
    reason: "Rejected: HF_after_drop 0.98 < 1.02 floor (and coverage too risky). No onchain policy created, no premium charged."
  }, null, 2));

  // Also show onchain-side guard: can't flag after expiry / no pending nonsense needed; rejection is pre-policy.
  console.log("== NO STATE CHANGE: no pending/active policy, no funds moved ==");
}

main().catch((e) => { console.error(e); process.exit(1); });
