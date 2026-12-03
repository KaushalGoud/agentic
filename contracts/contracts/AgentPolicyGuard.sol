// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

contract AgentPolicyGuard {
    uint256 public constant BPS = 10_000;
    uint256 public constant MIN_BUY_HF_BPS = 14_000;
    uint256 public constant TRIGGER_HF_BPS = 11_000;
    uint256 public constant TARGET_HF_BPS = 12_000;
    uint256 public constant QUOTE_VALIDITY_FLOOR_BPS = 10_200;
    uint256 public constant MAX_ORACLE_AGE = 15;

    function canBuy(uint256 hfBps) external pure returns (bool) { return hfBps >= MIN_BUY_HF_BPS; }

    function quoteValid(uint256 hfBuyBps, uint256 dropBps) external pure returns (bool) {
        uint256 hfAfter = (hfBuyBps * (BPS - dropBps)) / BPS;
        return hfAfter >= QUOTE_VALIDITY_FLOOR_BPS;
    }

    function canTrigger(uint256 hfBps) external pure returns (bool) { return hfBps < TRIGGER_HF_BPS; }

    function minRepay(uint256 collateralValue, uint256 debt) external pure returns (uint256) {
        // ceil(debt - collateralValue*LT/targetHF), LT=0.98, targetHF=1.20 => 9800/12000
        uint256 numerator = collateralValue * 9800;
        uint256 denom = 12_000;
        uint256 rhs = (numerator + denom - 1) / denom; // ceil
        if (debt <= rhs) return 0;
        return debt - rhs;
    }

    function repayWithBuffer(uint256 collateralValue, uint256 debt, uint256 buffer) external view returns (uint256) {
        return this.minRepay(collateralValue, debt) + buffer;
    }

    function capOk(uint256 minRepayAmount, uint256 buffer, uint256 reserve, uint256 cap) external pure returns (bool) {
        uint256 needed = minRepayAmount + buffer;
        if (needed <= reserve) return true;
        return cap >= (needed - reserve);
    }
}
