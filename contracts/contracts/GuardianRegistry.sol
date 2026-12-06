// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import "@openzeppelin/contracts/utils/cryptography/ECDSA.sol";
import "@openzeppelin/contracts/utils/cryptography/MessageHashUtils.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";

interface IMockUSDC {
    function transfer(address to, uint256 amount) external returns (bool);
    function transferFrom(address from, address to, uint256 amount) external returns (bool);
    function approve(address spender, uint256 amount) external returns (bool);
}

interface ILiquidationVault {
    function healthFactorBps(address user) external view returns (uint256);
    function repayDebtFor(address user, uint256 amount) external;
    function debt(address user) external view returns (uint256);
    function collateralValue(address user) external view returns (uint256);
}

interface IPriceOracle {
    function isFresh(uint256 maxAge) external view returns (bool);
}

contract GuardianRegistry is ReentrancyGuard {
    using ECDSA for bytes32;

    enum Status { None, Pending, Active, Rescued, Expired, Slashed }

    struct Policy {
        address user;
        address guardian;
        uint64 premium;
        uint64 advanceCap;
        uint64 bond;
        uint64 reserve;
        uint16 coverageDropBps;
        uint64 guardianDeadlineSec;
        uint64 pendingDeadline;
        uint64 policyExpiry;
        uint64 dangerAt;
        uint64 dangerDeadline;
        uint16 dropAtFlagBps;
        bool inCoverage;
        bool flagActive;
        bool rescued;
        uint64 advanceUsed;
        Status status;
    }

    uint256 public constant BPS = 10_000;
    uint256 public constant TRIGGER_HF_BPS = 11_000;
    uint256 public constant MAX_ORACLE_AGE = 15;
    uint256 public constant MAX_PENDING_PER_GUARDIAN = 2;

    IMockUSDC public immutable mockUsdc;
    ILiquidationVault public vault;
    IPriceOracle public oracle;
    address public owner;
    uint64 public pendingTimeoutSec = 10 minutes;
    uint64 public policyTermSec = 7 days;

    mapping(bytes32 => Policy) public policies;
    mapping(address => uint256) public pendingCount;
    mapping(bytes32 => bool) public usedNonces;
    mapping(bytes32 => bool) public usedHtsTxIds;
    mapping(address => bool) public verifiers;
    mapping(address => uint256) public guardianFreeStake;

    event PendingCreated(bytes32 indexed policyId, address indexed user, address indexed guardian);
    event PolicyActivated(bytes32 indexed policyId, bytes32 htsTxId);
    event DangerFlagged(bytes32 indexed policyId, bool inCoverage, uint64 deadline, uint16 dropBps);
    event FlagCleared(bytes32 indexed policyId);
    event RescueExecuted(bytes32 indexed policyId, uint256 repayAmount, uint256 advanceUsed);
    event Slashed(bytes32 indexed policyId, uint256 amount);
    event RefundRequired(bytes32 indexed policyId, bytes32 htsTxId);
    event PolicyExpired(bytes32 indexed policyId);

    modifier onlyOwner() { require(msg.sender == owner, "owner"); _; }
    modifier onlyVerifier() { require(verifiers[msg.sender], "verifier"); _; }

    constructor(address mockUsdc_, address vault_, address oracle_) {
        mockUsdc = IMockUSDC(mockUsdc_);
        vault = ILiquidationVault(vault_);
        oracle = IPriceOracle(oracle_);
        owner = msg.sender;
        verifiers[msg.sender] = true;
    }

    function setVerifier(address v, bool ok) external onlyOwner { verifiers[v] = ok; }
    function setVault(address v) external onlyOwner { vault = ILiquidationVault(v); }
    function setOracle(address o) external onlyOwner { oracle = IPriceOracle(o); }
    function setPendingTimeout(uint64 s) external onlyOwner { pendingTimeoutSec = s; }
    function setPolicyTerm(uint64 s) external onlyOwner { policyTermSec = s; }

    function depositGuardianStake(uint256 amount) external {
        require(mockUsdc.transferFrom(msg.sender, address(this), amount), "stake transfer");
        guardianFreeStake[msg.sender] += amount;
    }

    function withdrawGuardianStake(uint256 amount) external {
        require(guardianFreeStake[msg.sender] >= amount, "stake");
        guardianFreeStake[msg.sender] -= amount;
        require(mockUsdc.transfer(msg.sender, amount), "transfer");
    }

    function quoteHash(bytes32 policyId, address guardian, uint64 premium, uint64 expiry, bytes32 nonce) public pure returns (bytes32) {
        return keccak256(abi.encodePacked(policyId, guardian, premium, expiry, nonce));
    }

    function createPending(
        bytes32 policyId, address guardian, uint64 premium, uint64 advanceCap, uint64 bond, uint64 reserve,
        uint16 coverageDropBps, uint64 guardianDeadlineSec, uint64 quoteExpiry, bytes32 nonce, bytes calldata sig
    ) external nonReentrant {
        Policy storage p = policies[policyId];
        require(p.status == Status.None, "exists");
        require(guardian != address(0), "guardian");
        require(bond >= premium, "bond<premium");
        require(block.timestamp <= quoteExpiry, "quote expired");
        require(!usedNonces[nonce], "nonce used");
        require(pendingCount[guardian] < MAX_PENDING_PER_GUARDIAN, "pending cap");
        bytes32 h = quoteHash(policyId, guardian, premium, quoteExpiry, nonce);
        address recovered = MessageHashUtils.toEthSignedMessageHash(h).recover(sig);
        require(recovered == guardian, "bad sig");
        require(guardianFreeStake[guardian] >= bond, "guardian stake");
        require(mockUsdc.transferFrom(msg.sender, address(this), reserve), "reserve transfer");

        guardianFreeStake[guardian] -= bond;
        usedNonces[nonce] = true;
        pendingCount[guardian] += 1;
        uint64 pd = uint64(block.timestamp) + pendingTimeoutSec;
        if (quoteExpiry < pd) pd = quoteExpiry;

        p.user = msg.sender; p.guardian = guardian; p.premium = premium; p.advanceCap = advanceCap;
        p.bond = bond; p.reserve = reserve; p.coverageDropBps = coverageDropBps;
        p.guardianDeadlineSec = guardianDeadlineSec; p.pendingDeadline = pd; p.status = Status.Pending;
        emit PendingCreated(policyId, msg.sender, guardian);
    }

    function activatePolicy(bytes32 policyId, bytes32 htsTxId, uint64 htsConsensusTs) external onlyVerifier {
        Policy storage p = policies[policyId];
        require(p.status == Status.Pending, "not pending");
        require(!usedHtsTxIds[htsTxId], "txid used");
        require(htsConsensusTs <= p.pendingDeadline, "late payment");
        usedHtsTxIds[htsTxId] = true;
        p.status = Status.Active;
        p.policyExpiry = uint64(block.timestamp) + policyTermSec;
        pendingCount[p.guardian] -= 1;
        emit PolicyActivated(policyId, htsTxId);
    }

    function reportLatePayment(bytes32 policyId, bytes32 htsTxId) external onlyVerifier {
        Policy storage p = policies[policyId];
        require(p.status == Status.Pending || p.status == Status.Expired, "bad status");
        emit RefundRequired(policyId, htsTxId);
    }

    function expirePending(bytes32 policyId) external nonReentrant {
        Policy storage p = policies[policyId];
        require(p.status == Status.Pending, "not pending");
        require(block.timestamp > p.pendingDeadline, "not expired");
        p.status = Status.Expired;
        pendingCount[p.guardian] -= 1;
        guardianFreeStake[p.guardian] += p.bond;
        require(mockUsdc.transfer(p.user, p.reserve), "reserve return");
        emit PolicyExpired(policyId);
    }

    function _requireFreshOracle() internal view { require(oracle.isFresh(MAX_ORACLE_AGE), "stale oracle"); }

    function flagDanger(bytes32 policyId, uint16 dropFromPurchaseBps) external {
        Policy storage p = policies[policyId];
        require(p.status == Status.Active, "not active");
        require(block.timestamp <= p.policyExpiry, "policy expired");
        require(!p.flagActive, "flag active");
        _requireFreshOracle();
        require(vault.healthFactorBps(p.user) < TRIGGER_HF_BPS, "hf ok");
        p.flagActive = true;
        p.dangerAt = uint64(block.timestamp);
        p.dangerDeadline = uint64(block.timestamp) + p.guardianDeadlineSec;
        p.dropAtFlagBps = dropFromPurchaseBps;
        p.inCoverage = dropFromPurchaseBps <= p.coverageDropBps;
        emit DangerFlagged(policyId, p.inCoverage, p.dangerDeadline, dropFromPurchaseBps);
    }

    function clearFlag(bytes32 policyId) external {
        Policy storage p = policies[policyId];
        require(p.status == Status.Active, "not active");
        require(p.flagActive, "no flag");
        _requireFreshOracle();
        require(vault.healthFactorBps(p.user) >= TRIGGER_HF_BPS, "still danger");
        p.flagActive = false; p.dangerAt = 0; p.dangerDeadline = 0; p.inCoverage = false; p.dropAtFlagBps = 0;
        emit FlagCleared(policyId);
    }

    function executeRescue(bytes32 policyId) external nonReentrant {
        Policy storage p = policies[policyId];
        require(p.status == Status.Active, "not active");
        require(msg.sender == p.guardian, "not guardian");
        require(block.timestamp <= p.policyExpiry, "policy expired");
        _requireFreshOracle();
        require(vault.healthFactorBps(p.user) < TRIGGER_HF_BPS, "hf ok");
        if (p.flagActive) require(block.timestamp <= p.dangerDeadline, "deadline passed");

        uint256 debt = vault.debt(p.user);
        uint256 collateralValue = vault.collateralValue(p.user);
        uint256 minRepayAmount = _minRepay(collateralValue, debt);
        uint256 repayAmount = minRepayAmount + 2;
        if (repayAmount > debt) repayAmount = debt;
        uint256 available = uint256(p.reserve) + uint256(p.advanceCap);
        if (repayAmount > available) repayAmount = available;
        require(repayAmount > 0, "zero repay");

        uint256 reserveUsed = repayAmount <= p.reserve ? repayAmount : p.reserve;
        uint256 advanceUsed = repayAmount - reserveUsed;
        require(advanceUsed <= p.advanceCap, "cap");

        p.advanceUsed = uint64(advanceUsed);
        p.rescued = true;
        p.status = Status.Rescued;
        p.flagActive = false;

        guardianFreeStake[p.guardian] += uint256(p.bond) - advanceUsed;
        uint256 reserveRemainder = uint256(p.reserve) - reserveUsed;
        if (reserveRemainder > 0) require(mockUsdc.transfer(p.user, reserveRemainder), "reserve remainder");
        require(mockUsdc.approve(address(vault), repayAmount), "approve vault");
        vault.repayDebtFor(p.user, repayAmount);
        emit RescueExecuted(policyId, repayAmount, advanceUsed);
    }

    function slash(bytes32 policyId) external nonReentrant {
        Policy storage p = policies[policyId];
        require(p.status == Status.Active, "not active");
        require(p.flagActive, "no flag");
        require(block.timestamp > p.dangerDeadline, "deadline");
        require(!p.rescued, "rescued");
        require(p.inCoverage, "out of coverage");
        _requireFreshOracle();
        require(vault.healthFactorBps(p.user) < TRIGGER_HF_BPS, "recovered");

        p.status = Status.Slashed;
        uint256 amount = p.bond;
        require(mockUsdc.transfer(p.user, amount), "slash transfer");
        emit Slashed(policyId, amount);
    }

    function _minRepay(uint256 collateralValue, uint256 debt) internal pure returns (uint256) {
        uint256 rhsFloor = (collateralValue * 9800) / 12_000;
        if (debt <= rhsFloor) return 0;
        return debt - rhsFloor;
    }
}
