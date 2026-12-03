// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

// Skeleton for Phase 1. Do not finalize before Phase 0.5 spike decisions.
// Must enforce: Pending/Active/Rescue/Expired/Slashed, signed quote ECDSA ecrecover,
// MAX_PENDING_PER_GUARDIAN=2, pendingDeadline, allowlisted verifier activatePolicy,
// flagDanger with frozen inCoverage, clearFlag, slash, executeRescue access/time rules.
contract GuardianRegistry {
    enum Status { None, Pending, Active, Rescued, Expired, Slashed }

    struct Policy {
        address user;
        address guardian;
        uint64 premium;
        uint64 advanceCap;
        uint64 bond;
        uint16 coverageDropBps;
        uint64 deadlineSec;
        uint64 pendingDeadline;
        uint64 dangerAt;
        uint64 dangerDeadline;
        bool inCoverage;
        bool flagActive;
        Status status;
    }

    uint256 public constant MAX_PENDING_PER_GUARDIAN = 2;
    mapping(bytes32 => Policy) public policies;
    mapping(address => uint256) public pendingCount;
    mapping(bytes32 => bool) public usedNonces;
    mapping(bytes32 => bool) public usedHtsTxIds;
    mapping(address => bool) public verifiers;

    event PendingCreated(bytes32 indexed policyId, address indexed user, address indexed guardian);
    event PolicyActivated(bytes32 indexed policyId, bytes32 htsTxId);
    event DangerFlagged(bytes32 indexed policyId, bool inCoverage, uint64 deadline);
    event FlagCleared(bytes32 indexed policyId);
    event RescueExecuted(bytes32 indexed policyId, uint256 repayAmount);
    event Slashed(bytes32 indexed policyId, uint256 amount);
    event RefundRequired(bytes32 indexed policyId, bytes32 htsTxId);
    event PolicyExpired(bytes32 indexed policyId);

    // TODO Phase 1: implement createPending, activatePolicy, flagDanger, clearFlag, executeRescue, slash, expirePending.
}
