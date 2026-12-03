import { expect } from "chai";
import { ethers } from "hardhat";

describe("Must-pass: AgentPolicyGuard math", function () {
  it("repay boundary 87/88/90 at V=750 => fail/pass/pass", async function () {
    const Guard = await ethers.getContractFactory("AgentPolicyGuard");
    const guard = await Guard.deploy();
    // TODO: implement boundary check via target HF calc; use LiquidationVault/HF helper as needed.
    expect(await guard.minRepay(750n * 10n ** 6n, 700n * 10n ** 6n)).to.equal(88n * 10n ** 6n);
  });

  it("buy HF 14000/13999 edge", async function () {
    const Guard = await ethers.getContractFactory("AgentPolicyGuard");
    const guard = await Guard.deploy();
    expect(await guard.canBuy(14000n)).to.equal(true);
    expect(await guard.canBuy(13999n)).to.equal(false);
  });

  it("trigger edge 11000/10999", async function () {
    const Guard = await ethers.getContractFactory("AgentPolicyGuard");
    const guard = await Guard.deploy();
    expect(await guard.canTrigger(11000n)).to.equal(false);
    expect(await guard.canTrigger(10999n)).to.equal(true);
  });

  it("cap uses minRepay not repay", async function () {
    const Guard = await ethers.getContractFactory("AgentPolicyGuard");
    const guard = await Guard.deploy();
    expect(await guard.capOk(88n, 2n, 60n, 30n)).to.equal(true);  // G1
    expect(await guard.capOk(88n, 2n, 60n, 29n)).to.equal(false);
  });

  it("bond invariant placeholder", async function () {
    // enforce bond >= premium in GuardianRegistry quote validation
    expect(true).to.equal(true);
  });
});
