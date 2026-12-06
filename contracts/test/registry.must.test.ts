import { expect } from "chai";
import { ethers } from "hardhat";
import { time } from "@nomicfoundation/hardhat-network-helpers";

async function deployFixture() {
  const [owner, guardian, user, verifier, other] = await ethers.getSigners();
  const Mock = await ethers.getContractFactory("MockUSDC");
  const mock = await Mock.deploy();
  const Oracle = await ethers.getContractFactory("PriceOracle");
  const oracle = await Oracle.deploy(1_000_000n); // $1, 1e6
  const Vault = await ethers.getContractFactory("LiquidationVault");
  const vault = await Vault.deploy(await mock.getAddress(), await oracle.getAddress());
  const Reg = await ethers.getContractFactory("GuardianRegistry");
  const reg = await Reg.deploy(await mock.getAddress(), await vault.getAddress(), await oracle.getAddress());

  await reg.setVerifier(verifier.address, true);
  await mock.mint(user.address, 1_000_000n);
  await mock.mint(guardian.address, 1_000_000n);
  await mock.connect(user).approve(await reg.getAddress(), ethers.MaxUint256);
  await mock.connect(guardian).approve(await reg.getAddress(), ethers.MaxUint256);
  await mock.connect(user).approve(await vault.getAddress(), ethers.MaxUint256);
  await mock.connect(reg.runner as any).approve?.(await vault.getAddress(), ethers.MaxUint256).catch(() => {});
  await reg.connect(guardian).depositGuardianStake(200n);
  await vault.connect(user).openPosition(1000n, 700n);
  return { owner, guardian, user, verifier, other, mock, oracle, vault, reg };
}

async function signedQuote(guardian: any, policyId: string, premium: bigint, expiry: bigint, nonce: string) {
  const hash = ethers.solidityPackedKeccak256(["bytes32","address","uint64","uint64","bytes32"], [policyId, guardian.address, premium, expiry, nonce]);
  const sig = await guardian.signMessage(ethers.getBytes(hash));
  return { hash, sig };
}

describe("Must-pass: GuardianRegistry", function () {
  it("partial rescue 95=min(98,60+35) counts as performance", async function () {
    const { guardian, user, verifier, oracle, mock, reg, vault } = await deployFixture();
    const policyId = ethers.id("p-partial");
    const nonce = ethers.id("n-partial");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts1"), BigInt(await time.latest()));

    // simulate deeper drop after flag: set price so HF < 1.10 and required repay high
    await oracle.setPrice(740_000n); // collateral 740, HF ~1.036
    await reg.flagDanger(policyId, 2200);
    await oracle.setPrice(730_000n); // deeper, repay ~98
    const userBefore = await mock.balanceOf(user.address);
    await expect(reg.connect(guardian).executeRescue(policyId)).to.emit(reg, "RescueExecuted").withArgs(policyId, 95n, 35n);
    const policy = await reg.policies(policyId);
    expect(policy.status).to.equal(3n); // Rescued
    expect(policy.rescued).to.equal(true);
    expect(policy.advanceUsed).to.equal(35n);
    expect((await vault.positions(user.address)).debt).to.equal(605n);
    expect(await mock.balanceOf(user.address)).to.equal(userBefore); // reserve fully used, no remainder
    // no slash possible
    await expect(reg.slash(policyId)).to.be.reverted;
  });

  it("slash timing: no successful rescue by deadline, HF still <1.10, inCoverage true => slash", async function () {
    const { guardian, user, verifier, oracle, reg } = await deployFixture();
    const policyId = ethers.id("p-slash");
    const nonce = ethers.id("n-slash");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts2"), BigInt(await time.latest()));
    await oracle.setPrice(750_000n); // HF 1.05
    await reg.flagDanger(policyId, 2500);
    await time.increase(61);
    await oracle.setPrice(750_000n); // keep fresh
    await expect(reg.slash(policyId)).to.emit(reg, "Slashed");
    expect((await reg.policies(policyId)).status).to.equal(5n);
  });

  it("out-of-coverage slash reverts", async function () {
    const { guardian, user, verifier, oracle, reg } = await deployFixture();
    const policyId = ethers.id("p-ooc");
    const nonce = ethers.id("n-ooc");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts3"), BigInt(await time.latest()));
    await oracle.setPrice(730_000n);
    await reg.flagDanger(policyId, 2700); // out of 25% coverage
    await time.increase(61);
    await oracle.setPrice(730_000n);
    await expect(reg.slash(policyId)).to.be.revertedWith("out of coverage");
  });

  it("clearFlag + new dip: old deadline cannot slash", async function () {
    const { guardian, user, verifier, oracle, reg } = await deployFixture();
    const policyId = ethers.id("p-clear");
    const nonce = ethers.id("n-clear");
    const expiry = BigInt((await time.latest()) + 7200);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts4"), BigInt(await time.latest()));
    await oracle.setPrice(750_000n);
    await reg.flagDanger(policyId, 2500);
    await oracle.setPrice(1_000_000n); // recover
    await reg.clearFlag(policyId);
    await oracle.setPrice(750_000n); // dip again, no new flag
    await time.increase(61);
    await expect(reg.slash(policyId)).to.be.revertedWith("no flag");
  });

  it("stale oracle >15s blocks rescue/slash", async function () {
    const { guardian, user, verifier, oracle, reg } = await deployFixture();
    const policyId = ethers.id("p-stale");
    const nonce = ethers.id("n-stale");
    const expiry = BigInt((await time.latest()) + 7200);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts5"), BigInt(await time.latest()));
    await oracle.setPrice(750_000n);
    await reg.flagDanger(policyId, 2500);
    await time.increase(61);
    // oracle now stale
    await expect(reg.slash(policyId)).to.be.revertedWith("stale oracle");
    await expect(reg.connect(guardian).executeRescue(policyId)).to.be.revertedWith("stale oracle");
  });

  it("forged/ED25519-incompatible quote fails ecrecover/validation", async function () {
    const { guardian, user, other, reg } = await deployFixture();
    const policyId = ethers.id("p-forged");
    const nonce = ethers.id("n-forged");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(other, policyId, 41n, expiry, nonce); // signed by wrong key
    await expect(reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig)).to.be.revertedWith("bad sig");
  });

  it("bond invariant: createPending rejects bond < premium", async function () {
    const { guardian, user, reg } = await deployFixture();
    const policyId = ethers.id("p-bond");
    const nonce = ethers.id("n-bond");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await expect(reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 40n, 60n, 2500, 60n, expiry, nonce, sig)).to.be.revertedWith("bond<premium");
  });

  it("pending timeout unlock returns reserve and bond", async function () {
    const { guardian, user, mock, reg } = await deployFixture();
    const policyId = ethers.id("p-expire");
    const nonce = ethers.id("n-expire");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    const userBefore = await mock.balanceOf(user.address);
    const guardianStakeBefore = await reg.guardianFreeStake(guardian.address);
    await time.increase(10 * 60 + 1);
    await expect(reg.expirePending(policyId)).to.emit(reg, "PolicyExpired");
    expect((await reg.policies(policyId)).status).to.equal(4n);
    expect(await mock.balanceOf(user.address)).to.equal(userBefore + 60n);
    expect(await reg.guardianFreeStake(guardian.address)).to.equal(guardianStakeBefore + 55n);
  });

  it("payment at deadline activates; after deadline reverts and can emit REFUND", async function () {
    const { guardian, user, verifier, reg } = await deployFixture();
    const policyId = ethers.id("p-deadline");
    const nonce = ethers.id("n-deadline");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    const p = await reg.policies(policyId);
    await expect(reg.connect(verifier).activatePolicy(policyId, ethers.id("hts-late"), p.pendingDeadline + 1n)).to.be.revertedWith("late payment");
    await expect(reg.connect(verifier).reportLatePayment(policyId, ethers.id("hts-late"))).to.emit(reg, "RefundRequired");
    await expect(reg.connect(verifier).activatePolicy(policyId, ethers.id("hts-ok"), p.pendingDeadline)).to.emit(reg, "PolicyActivated");
  });

  it("pending cap enforced and frees on activation", async function () {
    const { guardian, user, verifier, reg } = await deployFixture();
    const expiry = BigInt((await time.latest()) + 3600);
    for (let i = 0; i < 2; i++) {
      const pid = ethers.id("p-cap-" + i);
      const nonce = ethers.id("n-cap-" + i);
      const { sig } = await signedQuote(guardian, pid, 41n, expiry, nonce);
      await reg.connect(user).createPending(pid, guardian.address, 41n, 35n, 55n, 1n, 2500, 60n, expiry, nonce, sig);
    }
    const pid3 = ethers.id("p-cap-2");
    const nonce3 = ethers.id("n-cap-2");
    const { sig: sig3 } = await signedQuote(guardian, pid3, 41n, expiry, nonce3);
    await expect(reg.connect(user).createPending(pid3, guardian.address, 41n, 35n, 55n, 1n, 2500, 60n, expiry, nonce3, sig3)).to.be.revertedWith("pending cap");
    await reg.connect(verifier).activatePolicy(ethers.id("p-cap-0"), ethers.id("hts-cap-0"), BigInt(await time.latest()));
    await reg.connect(user).createPending(pid3, guardian.address, 41n, 35n, 55n, 1n, 2500, 60n, expiry, nonce3, sig3);
  });

  it("txId single-use on activation", async function () {
    const { guardian, user, verifier, reg } = await deployFixture();
    const expiry = BigInt((await time.latest()) + 3600);
    const pidA = ethers.id("p-txid-a");
    const pidB = ethers.id("p-txid-b");
    const nonceA = ethers.id("n-txid-a");
    const nonceB = ethers.id("n-txid-b");
    const { sig: sigA } = await signedQuote(guardian, pidA, 41n, expiry, nonceA);
    const { sig: sigB } = await signedQuote(guardian, pidB, 41n, expiry, nonceB);
    await reg.connect(user).createPending(pidA, guardian.address, 41n, 35n, 55n, 1n, 2500, 60n, expiry, nonceA, sigA);
    await reg.connect(user).createPending(pidB, guardian.address, 41n, 35n, 55n, 1n, 2500, 60n, expiry, nonceB, sigB);
    const txId = ethers.id("hts-shared");
    await reg.connect(verifier).activatePolicy(pidA, txId, BigInt(await time.latest()));
    await expect(reg.connect(verifier).activatePolicy(pidB, txId, BigInt(await time.latest()))).to.be.revertedWith("txid used");
  });

  it("duplicate flagDanger reverts and flag after expiry reverts", async function () {
    const { guardian, user, verifier, oracle, reg } = await deployFixture();
    const policyId = ethers.id("p-flag");
    const nonce = ethers.id("n-flag");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts-flag"), BigInt(await time.latest()));
    await oracle.setPrice(750_000n);
    await reg.flagDanger(policyId, 2500);
    await expect(reg.flagDanger(policyId, 2500)).to.be.revertedWith("flag active");

    // after expiry
    const policyId2 = ethers.id("p-expflag");
    const nonce2 = ethers.id("n-expflag");
    const { sig: sig2 } = await signedQuote(guardian, policyId2, 41n, BigInt((await time.latest()) + 7200), nonce2);
    await reg.connect(user).createPending(policyId2, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, BigInt((await time.latest()) + 7200), nonce2, sig2);
    await reg.connect(verifier).activatePolicy(policyId2, ethers.id("hts-flag2"), BigInt(await time.latest()));
    await oracle.setPrice(750_000n);
    await time.increase(7 * 24 * 3600 + 1);
    await oracle.setPrice(750_000n);
    await expect(reg.flagDanger(policyId2, 2500)).to.be.revertedWith("policy expired");
  });

  it("unauthorized activation reverts", async function () {
    const { guardian, user, other, reg } = await deployFixture();
    const policyId = ethers.id("p-auth");
    const nonce = ethers.id("n-auth");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await expect(reg.connect(other).activatePolicy(policyId, ethers.id("hts-auth"), BigInt(await time.latest()))).to.be.revertedWith("verifier");
  });

  it("guardian can rescue without flag before policy expiry", async function () {
    const { guardian, user, verifier, oracle, reg, mock } = await deployFixture();
    const policyId = ethers.id("p-noflag");
    const nonce = ethers.id("n-noflag");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts-noflag"), BigInt(await time.latest()));
    await oracle.setPrice(750_000n); // HF 1.05 < 1.10
    await expect(reg.connect(guardian).executeRescue(policyId)).to.emit(reg, "RescueExecuted");
    expect((await reg.policies(policyId)).status).to.equal(3n);
  });

  it("quote nonce single-use and expired quote rejected", async function () {
    const { guardian, user, reg } = await deployFixture();
    const policyId = ethers.id("p-nonce1");
    const nonce = ethers.id("n-once");
    const expiry = BigInt((await time.latest()) + 3600);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    const policyId2 = ethers.id("p-nonce2");
    const { sig: sig2 } = await signedQuote(guardian, policyId2, 41n, expiry, nonce);
    await expect(reg.connect(user).createPending(policyId2, guardian.address, 41n, 35n, 55n, 1n, 2500, 60n, expiry, nonce, sig2)).to.be.revertedWith("nonce used");

    const policyId3 = ethers.id("p-expq");
    const nonce3 = ethers.id("n-expq");
    const oldExpiry = BigInt((await time.latest()) - 1);
    const { sig: sig3 } = await signedQuote(guardian, policyId3, 41n, oldExpiry, nonce3);
    await expect(reg.connect(user).createPending(policyId3, guardian.address, 41n, 35n, 55n, 1n, 2500, 60n, oldExpiry, nonce3, sig3)).to.be.revertedWith("quote expired");
  });

  it("stale oracle blocks flagDanger", async function () {
    const { guardian, user, verifier, oracle, reg } = await deployFixture();
    const policyId = ethers.id("p-staleflag");
    const nonce = ethers.id("n-staleflag");
    const expiry = BigInt((await time.latest()) + 7200);
    const { sig } = await signedQuote(guardian, policyId, 41n, expiry, nonce);
    await reg.connect(user).createPending(policyId, guardian.address, 41n, 35n, 55n, 60n, 2500, 60n, expiry, nonce, sig);
    await reg.connect(verifier).activatePolicy(policyId, ethers.id("hts-staleflag"), BigInt(await time.latest()));
    await oracle.setPrice(750_000n);
    await time.increase(16);
    await expect(reg.flagDanger(policyId, 2500)).to.be.revertedWith("stale oracle");
  });
});
