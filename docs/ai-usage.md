# AI Usage

Update this file continuously during the hackathon.

## Tools used
- OpenCode / coding agent: planning, scaffolding, spec iteration, code generation, debugging.

## Human decisions
- Product direction, prize targeting, risk tradeoffs, final acceptance of spec and code.
- All onchain keys, deployments, external payer coordination, and submission actions.

## Generated/assisted artifacts
- `sentinel-plan.txt` — iterated with human review.
- `docs/constants.ts`, `docs/state-machine.md`, `docs/spike.md` — generated from frozen plan.
- Initial workspace scaffold — generated.
- Contract/test fixes assisted by agent (GuardianRegistry/LiquidationVault/test wiring).

## Verification
- Spike results recorded in `docs/spike.md` (pending run).
- Contract Must/Should tests run locally with Hardhat (17 passing, Dec 4 2026).
- All HashScan/HCS tx links and demo evidence captured before submission.
