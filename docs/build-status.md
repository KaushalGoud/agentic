# Build Status

## Current State (updated)
- Frozen v1-lite plan is in `sentinel-plan.txt`.
- Repo scaffold exists (`contracts/`, `agent/`, `services/risk-feed`, `services/risk-analyst`, `web/`, `scripts/`, `docs/`).
- Hardhat config fixed for Hedera/local toolchain (`cancun`, optimizer, `viaIR`).
- Core contracts implemented: MockUSDC, PriceOracle, LiquidationVault (`debt()` getter), AgentPolicyGuard, GuardianRegistry, QuoteVerifier.
- Contract tests passing locally: **21 passing** (`cd contracts && npx hardhat test`).
- Contract typecheck passing (`cd contracts && npm run typecheck`).
- Local demo scripts pass: `demo-happy-path.ts`, `demo-slash.ts`, `demo-reject.ts`, `check-ecrecover.ts`.
- Spike scripts ready: `check-env.mjs`, `spike-mirror.mjs`, `spike-memo.mjs`, `spike-oracle.mjs`, `spike-ecrecover.mjs`, `spike-x402.mjs` (probe only), `spike-all.mjs`.
- Agent MVP has quote math/market/ledger/keeper primitives + real wiring helpers:
  - `agent/src/hedera.ts` Mirror lookup + HTS payment verification
  - `agent/src/hcs.ts` HCS topic/publish helper
  - `agent/src/activate.ts` verify HTS transfer then call `activatePolicy`
  - `agent/src/keeper.ts` HF check + `flagDanger`
  - `agent/src/rescue.ts` guardian `executeRescue`
  - `agent/src/quote.ts` guardian ECDSA quote signing
- Agent tests/typecheck passing (`node --import tsx --test src/policy.test.ts`, `npm run typecheck -w agent`).
- Web UI rebuilt as landing page + app pages (Market, Lifecycle, Outcome, Audit/Ledger). Web build passes.

## Blocked / Needs External Inputs
- `.env` missing deployer/guardian/verifier/keeper keys + addresses; no funded Hedera testnet ECDSA deployer yet.
- No external non-builder payer with HTS `0.0.429274` association + >=164 USDC.
- Phase 0.5 Hedera spike not executed (x402 full settle, ecrecover on Hedera, Mirror lag, oracle relay burn, memo visibility).
- No testnet deployment addresses / HCS topic / HashScan evidence yet.
- x402 is probe-only in code; full payer-signed payment + settle flow still needs integration.

## Must-Pass Before Demo Freeze
- Real HTS USDC transfer verified on Hedera (6dp).
- x402 paid call settled.
- Hedera `ecrecover` works on deployed QuoteVerifier.
- Mirror lag measured and G2 deadline locked.
- Oracle relay stable (5s) and HBAR burn within cap.
- HTS memo carries `policyId`.

## Next Tasks
1. Fill `.env` (deployer/guardian/verifier/keeper/payer) and run `node scripts/check-env.mjs`.
2. Run Phase 0.5 spikes, record results/GO-NO-GO in `docs/spike.md`.
3. Deploy contracts to Hedera testnet (`cd contracts && npx hardhat run scripts/deploy.ts --network hederaTestnet`), save addresses.
4. Run real guardian quote -> HTS premium payment -> Mirror-verified activation flow.
5. Run keeper/rescue live and publish HCS events; collect HashScan links for demo.
