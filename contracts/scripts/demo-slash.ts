import { ethers } from "hardhat";

async function main() {
  const [, guardian, user, verifier] = await ethers.getSigners();
  const Mock = await ethers.getContractFactory("MockUSDC");
  const mock = await Mock.deploy(); await mock.waitForDeployment();
  const Oracle = await ethers.getContractFactory("PriceOracle");
  const oracle = await Oracle.deploy(1_000_000n); await oracle.waitForDeployment();
  const Vault = await ethers.getContractFactory("LiquidationVault");
  const vault = await Vault.deploy(await mock.getAddress(), await oracle.getAddress()); await vault.waitForDeployment();
  const Reg = await ethers.getContractFactory("GuardianRegistry");
  const reg = await Reg.deploy(await mock.getAddress(), await vault.getAddress(), await oracle.getAddress()); await reg.waitForDeployment();
  await (await reg.setVerifier(verifier.address, true)).wait();

  await (await mock.mint(user.address, 1_000_000n)).wait();
  await (await mock.mint(guardian.address, 1_000_000n)).wait();
  await (await mock.connect(user).approve(await reg.getAddress(), ethers.MaxUint256)).wait();
  await (await mock.connect(guardian).approve(await reg.getAddress(), ethers.MaxUint256)).wait();
  await (await mock.connect(user).approve(await vault.getAddress(), ethers.MaxUint256)).wait();
  await (await reg.connect(guardian).depositGuardianStake(200n)).wait();
  await (await vault.connect(user).openPosition(1000n, 700n)).wait();

  const policyId = ethers.id("policy-demo-slash");
  const nonce = ethers.id("nonce-demo-slash");
  const expiry = BigInt(Math.floor(Date.now() / 1000) + 3600);
  const premium = 41n;
  const hash = ethers.solidityPackedKeccak256(["bytes32","address","uint64","uint64","bytes32"], [policyId, guardian.address, premium, expiry, nonce]);
  const sig = await guardian.signMessage(ethers.getBytes(hash));
  await (await reg.connect(user).createPending(policyId, guardian.address, premium, 30n, 55n, 60n, 2500, 60n, expiry, nonce, sig)).wait();
  await (await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts-slash"), BigInt(Math.floor(Date.now()/1000)))).wait();

  await (await oracle.setPrice(750_000n)).wait(); // HF 1.05
  await (await reg.flagDanger(policyId, 2500)).wait();
  console.log("== DANGER FLAGGED (inCoverage=true) ==");

  // no rescue; deadline passes; HF still bad
  await ethers.provider.send("evm_increaseTime", [61]);
  await ethers.provider.send("evm_mine", []);
  await (await oracle.setPrice(750_000n)).wait(); // refresh oracle

  const userBefore = await mock.balanceOf(user.address);
  const tx = await reg.slash(policyId);
  const rc = await tx.wait();
  const userAfter = await mock.balanceOf(user.address);
  const p = await reg.policies(policyId);
  console.log(JSON.stringify({
    event: "SLASHED",
    txHash: rc?.hash,
    userReceivedMockUsdc: (userAfter - userBefore).toString(),
    status: p.status.toString(),
    inCoverage: true,
    note: "Guardian missed deadline while HF<1.10 and inCoverage=true"
  }, null, 2));
}

main().catch((e) => { console.error(e); process.exit(1); });
