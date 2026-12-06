// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "./PriceOracle.sol";

interface IERC20Like {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
}

contract LiquidationVault {
    IERC20Like public immutable mockUsdc;
    PriceOracle public oracle;

    uint256 public constant BPS = 10_000;
    uint256 public constant LT_BPS = 9_800; // 0.98
    uint256 public constant PENALTY_BPS = 1_000; // 10%

    struct Position {
        uint256 collateral; // MockUSDC units
        uint256 debt;
        bool exists;
    }

    mapping(address => Position) public positions;
    address public owner;

    event PositionOpened(address indexed user, uint256 collateral, uint256 debt);
    event DebtRepaid(address indexed user, uint256 amount, uint256 newDebt, uint256 hfBps);

    constructor(address mockUsdc_, address oracle_) {
        mockUsdc = IERC20Like(mockUsdc_);
        oracle = PriceOracle(oracle_);
        owner = msg.sender;
    }

    function openPosition(uint256 collateral, uint256 debtAmount) external {
        require(!positions[msg.sender].exists, "exists");
        require(mockUsdc.transferFrom(msg.sender, address(this), collateral), "collateral transfer failed");
        positions[msg.sender] = Position({collateral: collateral, debt: debtAmount, exists: true});
        emit PositionOpened(msg.sender, collateral, debtAmount);
    }

    function debt(address user) external view returns (uint256) {
        return positions[user].debt;
    }

    function collateralValue(address user) public view returns (uint256) {
        Position memory p = positions[user];
        return (p.collateral * oracle.price()) / 1e6;
    }

    function healthFactorBps(address user) public view returns (uint256) {
        Position memory p = positions[user];
        if (p.debt == 0) return type(uint256).max;
        return (collateralValue(user) * LT_BPS * 10_000) / (p.debt * BPS);
        // returns bps (14000 == 1.40)
    }

    function repayDebtFor(address user, uint256 amount) external {
        Position storage p = positions[user];
        require(p.exists, "no position");
        require(amount > 0 && amount <= p.debt, "bad amount");
        require(mockUsdc.transferFrom(msg.sender, address(this), amount), "repay transfer failed");
        p.debt -= amount;
        emit DebtRepaid(user, amount, p.debt, healthFactorBps(user));
    }
}
