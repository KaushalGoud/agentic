import { ethers } from "hardhat";

async function main() {
  const [deployer, guardian, user, verifier] = await ethers.getSigners();

  const Mock = await ethers.getContractFactory("MockUSDC");
  const mock = await Mock.deploy(); await mock.waitForDeployment();
  const Oracle = await ethers.getContractFactory("PriceOracle");
  const oracle = await Oracle.deploy(1_000_000n); await oracle.waitForDeployment(); // $1.00
  const Vault = await ethers.getContractFactory("LiquidationVault");
  const vault = await Vault.deploy(await mock.getAddress(), await oracle.getAddress()); await vault.waitForDeployment();
  const Reg = await ethers.getContractFactory("GuardianRegistry");
  const reg = await Reg.deploy(await mock.getAddress(), await vault.getAddress(), await oracle.getAddress()); await reg.waitForDeployment();
  await (await reg.setVerifier(verifier.address, true)).wait();

  // Setup: user has position, guardian has stake
  await (await mock.mint(user.address, 1_000_000n)).wait();
  await (await mock.mint(guardian.address, 1_000_000n)).wait();
  await (await mock.connect(user).approve(await reg.getAddress(), ethers.MaxUint256)).wait();
  await (await mock.connect(guardian).approve(await reg.getAddress(), ethers.MaxUint256)).wait();
  await (await mock.connect(user).approve(await vault.getAddress(), ethers.MaxUint256)).wait();
  await (await reg.connect(guardian).depositGuardianStake(200n)).wait();
  await (await vault.connect(user).openPosition(1000n, 700n)).wait(); // HF 1.40

  const policyId = ethers.id("policy-demo-1");
  const nonce = ethers.id("nonce-demo-1");
  const expiry = BigInt(Math.floor(Date.now() / 1000) + 3600);
  const premium = 41n; // real HTS USDC in prod; represented here as units
  const hash = ethers.solidityPackedKeccak256(["bytes32","address","uint64","uint64","bytes32"], [policyId, guardian.address, premium, expiry, nonce]);
  const sig = await guardian.signMessage(ethers.getBytes(hash));

  console.log("== QUOTE/SELECT ==");
  console.log(JSON.stringify({ policyId, guardian: guardian.address, premium: premium.toString(), coverageDropBps: 2500, advanceCap: 30, reserve: 60, bond: 55, deadlineSec: 60 }, null, 2));

  await (await reg.connect(user).createPending(policyId, guardian.address, premium, 30n, 55n, 60n, 2500, 60n, expiry, nonce, sig)).wait();
  console.log("== PENDING CREATED ==");

  // x402 real HTS payment happens offchain; verifier confirms HTS tx then activates
  const htsTxId = ethers.id("hts-tx-demo-1");
  await (await reg.connect(verifier).activatePolicy(policyId, htsTxId, BigInt(Math.floor(Date.now()/1000)))).wait();
  console.log("== ACTIVATED ==", { htsTxId });

  // price drops -> HF below trigger
  await (await oracle.setPrice(750_000n)).wait(); // collateral 750, HF 1.05
  const hfBefore = await vault.healthFactorBps(user.address);
  await (await reg.connect(user).flagDanger(policyId, 2500)).wait();
  console.log("== DANGER FLAGGED ==", { hfBps: hfBefore.toString(), dropBps: 2500, inCoverage: true });

  // guardian rescues
  await (await oracle.setPrice(750_000n)).wait(); // keep fresh
  const debtBefore = (await vault.positions(user.address)).debt;
  const tx = await reg.connect(guardian).executeRescue(policyId);
  const rc = await tx.wait();
  const p = await reg.policies(policyId);
  const hfAfter = await vault.healthFactorBps(user.address);

  console.log("== RESCUE EXECUTED ==");
  console.log(JSON.stringify({
    txHash: rc?.hash,
    debtBefore: debtBefore.toString(),
    debtAfter: (await vault.positions(user.address)).debt.toString(),
    advanceUsed: p.advanceUsed.toString(),
    hfBeforeBps: hfBefore.toString(),
    hfAfterBps: hfAfter.toString(),
    status: p.status.toString(),
  }, null, 2));

  console.log("== LEDGER (separate lines) ==");
  console.log(JSON.stringify({
    real_hts_usdc: { premium_paid: "41", data_cost: "5", expected_payout_component: "15", net_realized_demo: "32" },
    mock_usdc: { reserve_locked: "60", reserve_used: "60", advance_from_guardian: "30", bond_locked: "55", bond_returned_to_guardian: "25" },
    note: "Never sum real HTS USDC and MockUSDC in headline."
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
