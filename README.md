# Staked Sentinel Market — v1-lite

> Cuts liquidation risk and tail loss for a fixed premium.

Hackathon: ETHGlobal Agentic Markets (Hedera Most Profitable Agent + Hedera Smartest DeFi Agent; thin ENSv2 optional).  
Status: **Phase 0 scaffold / spike-first**. Do not revise frozen spec unless spike or failing tests force it.

## What it is
Kaushal buys liquidation protection. 3 ENS-named AI guardians compete on premium/stake/reputation. Selected guardian rescues within caps, proves revenue/costs/actions on Hedera HCS + HashScan, and gets slashed on breach.

## Frozen sources
- `sentinel-plan.txt` — frozen product/spec plan
- `docs/state-machine.md` — transition table, guards, edge cases
- `docs/constants.ts` — frozen constants
- `docs/spike.md` — Phase 0.5 gate results (fill before Phase 1)

## Key rules
- **Real HTS USDC** (`0.0.429274`, 6 decimals) for premiums/x402 costs/real P&L headline. **HBAR gas only**.
- **MockUSDC** for vault/stake/advance/bond accounting. **Never sum real and mock in headline.**
- Guardian/verifier/keeper accounts must be **ECDSA/secp256k1** (Solidity `ecrecover`).
- External payer must be a **real non-builder** with >=164 HTS USDC for 4-policy demo.

## Repo layout
```txt
contracts/      Solidity: MockUSDC, PriceOracle, LiquidationVault, AgentPolicyGuard, GuardianRegistry
agent/          TS: policy, market, buyer, executor, keeper, ledger, identity
services/       x402 risk-feed, risk-analyst
web/            Kaushal dashboard
scripts/        deploy/setup/demo
docs/           spike, state machine, constants, ai-usage
```

## Next steps
1. Run Phase 0.5 spike and fill `docs/spike.md`.
2. Line up external non-builder payer (associated HTS USDC, >=164).
3. Build contracts against Must-pass tests only.
4. Happy path E2E before rejection/slash/polish.

## AI usage
See `docs/ai-usage.md` (update continuously).
