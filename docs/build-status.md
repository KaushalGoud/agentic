# Build Status

## Done
- Plan frozen in `sentinel-plan.txt`.
- Repo scaffolded, git initialized.
- Docs: `docs/spike.md`, `docs/constants.ts`, `docs/state-machine.md`, `docs/ai-usage.md`.
- Spike script stubs + `QuoteVerifier` added.
- Contract skeletons: `MockUSDC`, `PriceOracle`, `LiquidationVault`, `AgentPolicyGuard`, `GuardianRegistry`.
- Must-pass test stubs created (need real assertions/implementation).

## Blocked on external input (Phase 0.5 gate)
- ECDSA testnet accounts/keys: guardian, verifier, keeper.
- Funded HBAR for deploy/oracle/demo.
- HTS USDC `0.0.429274` association + external non-builder payer with >=164 USDC.
- Run x402/ecrecover/Mirror lag/oracle relay/memo checks; record in `docs/spike.md`.

## Next code tasks (can proceed now)
1. Implement `AgentPolicyGuard` bps math to satisfy Must-pass guard tests.
2. Flesh out `GuardianRegistry` state machine (Pending/Active/Rescue/Expired/Slashed).
3. Add Must-pass tests with real deployments/mocks.
4. Implement spike scripts with real SDK calls once `.env` is available.
5. Happy-path E2E after spike GO.

## Cut triggers
- Spike 2+ fail: stop, revise design.
- No happy path by end of Dec 4: cut 3rd guardian + dashboard polish.
