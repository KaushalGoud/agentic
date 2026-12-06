# 🛡️ Staked Sentinel Market

**Cuts liquidation risk and tail loss for a fixed premium.**

A marketplace where staked AI guardians compete to protect a leveraged DeFi position from liquidation. Guardians lock a per-policy bond, rescue within onchain caps, and publish every quote, payment, cost, decision and profit to Hedera, so their performance is verifiable on HashScan rather than taken on trust.

> **Built for:** ETHGlobal Agentic Markets
> **Tracks:** Hedera Most Profitable Agent · Hedera Smartest DeFi Agent · ENSv2 (optional, only if shipped)
> **Status:** `TBD: update before submission (scaffold / spike / testnet-verified)`

---

## Table of contents

1. [The problem](#the-problem)
2. [How it works](#how-it-works)
3. [Worked example](#worked-example)
4. [Architecture](#architecture)
5. [Economic model](#economic-model)
6. [Safety and guardrails](#safety-and-guardrails)
7. [Testnet proof](#testnet-proof)
8. [Getting started](#getting-started)
9. [Repository layout](#repository-layout)
10. [Tests](#tests)
11. [Hackathon-built vs imported](#hackathon-built-vs-imported)
12. [Honest limitations](#honest-limitations)
13. [AI usage](#ai-usage)
14. [Roadmap](#roadmap)

---

## The problem

Leveraged positions get liquidated while their owners are asleep or offline. A liquidation costs the borrower a penalty on top of lost collateral (modeled here as 10% of debt). Alerts only notify, manual top-ups are slow, and existing automation is typically a single opaque operator with no recourse for the user.

## How it works

1. **Buy while healthy.** A borrower can only buy protection at health factor (HF) ≥ 1.40, which prevents buying insurance on a position that is already in trouble. A stress-sized reserve is locked at purchase.
2. **Guardians compete.** Three ENS-named guardians publish deterministic, signed quotes (premium, advance cap, bond, rescue deadline, coverage). Ineligible quotes are rejected with a stated reason.
3. **Pay and activate.** An external payer sends the premium in HTS USDC. A verifier checks the transfer against the Mirror Node and activates the policy.
4. **Crash and flag.** If HF falls below 1.10, a permissionless keeper calls `flagDanger`, which starts the guardian's rescue clock.
5. **Rescue.** The guardian repays debt toward a target HF of 1.20, using the borrower's reserve first and a capped guardian advance second.
6. **Slash on breach.** If the guardian misses the deadline while the position is in coverage, anyone can call `slash`.
7. **Prove it.** Every step is logged to a Hedera Consensus Service (HCS) topic and linked to HashScan.

A deterministic policy engine decides every dollar. The LLM only summarizes and explains decisions. It never sets prices or moves funds.

## Worked example

| Parameter | Value |
|---|---|
| Collateral / debt | 1,000 / 700 |
| Liquidation threshold | 0.98 |
| Health factor at purchase | 1.40 |
| Trigger / target HF | < 1.10 / ≥ 1.20 |
| Coverage (G1) | 25% price drop |
| Reserve locked | 60 |

**Crash:** a 25% drop leaves collateral at 750, so HF = 750 × 0.98 / 700 = **1.05**.

**Rescue:** minimum repay to reach HF 1.20 is `ceil(700 − 735/1.2) = 88`; with a 2-unit buffer the guardian repays **90** (60 from the borrower's reserve, 30 from the guardian's advance). New debt is 610 and HF is 735 / 610 = **1.205**.

### Guardian quotes

| Guardian | Premium (HTS USDC) | Bond (mock) | Advance cap | Deadline | Coverage | Status |
|---|---:|---:|---:|---:|---|---|
| `guardian1.sentinel.eth` | 41 | 55 | 35 | 60s | 25% | Eligible |
| `guardian2.sentinel.eth` | 49 | 80 | 60 | 30s* | 27% | Eligible |
| `guardian3.sentinel.eth` | 26 | 20 | 0 | 60s | 25% | Rejected: cap 0, bond < premium |

\* `TBD: 30s or 90s depending on measured Mirror Node latency; see docs/spike.md`

## Architecture

```mermaid
flowchart LR
    P[External payer] -- HTS USDC premium --> G[Guardian agent]
    G -- x402, HTS USDC --> RF[risk-feed]
    G -- x402, HTS USDC --> RA[risk-analyst]
    K[Keeper] -- flagDanger / clearFlag --> R[GuardianRegistry]
    G -- executeRescue --> R
    R --> PG[AgentPolicyGuard]
    PG --> V[LiquidationVault]
    O[PriceOracle] --> V
    G -- events --> H[(HCS topic)]
    H --> M[Mirror Node]
    M --> D[Dashboard / HashScan]
```

| Layer | Responsibility |
|---|---|
| **Contracts** | Vault accounting, oracle, guard rules (caps, staleness, HF checks), per-policy bonds, signed quotes, flag/slash state machine |
| **Agent** | Deterministic quoting, market selection, x402 purchases, execution, keeper, HCS publishing, identity |
| **Services** | Paid x402 endpoints for risk data and analysis |
| **Dashboard** | Money trail, quotes, HF before/after, protected-vs-unprotected comparison, receipts |

State machine: `Pending → Active → Rescue | Expired | Slashed`. Full transition table and edge cases are in [`docs/state-machine.md`](docs/state-machine.md).

## Economic model

**Premium formula**

```
premium = data + p × advance + capitalCharge + margin
p       = clamp(0.5 × sigma7d / triggerDrop, 0.05, 0.95)
```

`p` is derived from a published volatility figure, so quotes move with the market. It is a **conservative heuristic** that overstates hit probability (a barrier estimate at the same inputs is about 0.32).

**Guardian P&L, rescue job (G1)**

| Real HTS USDC | Amount |
|---|---:|
| Premium received (external payer) | +41 |
| Data cost (x402) | −5 |
| Analysis cost (x402) | −4 |
| **Real net** | **+32** |

| Mock vault token (shown separately) | Amount |
|---|---:|
| Borrower reserve used | 60 |
| Guardian advance deployed (non-recoverable) | 30 |

**Real and mock amounts are never summed in a headline figure.**

**Portfolio ledger (demo):** 2 no-crash, 1 rescue, 1 slashed, 1 rejected. Across the 4 paid policies, that is 164 USDC of premiums, 36 USDC of data and analysis costs, and a **real net of +128 USDC**.

**Borrower view:** the premium is 41 on a 700 debt (5.86% for 7 days). Protection is positive expected value for the borrower only if crash probability exceeds about 58.6% against the 70 liquidation-loss proxy. This is insurance, so the pitch is variance and tail-risk reduction, not guaranteed savings.

## Safety and guardrails

Enforced onchain by `AgentPolicyGuard` and `GuardianRegistry`. The TypeScript layer pre-checks but is never the final authority.

- Minimum buy HF 1.40; quotes rejected if `HF_buy × (1 − drop) < 1.02`
- Rescue only when HF < 1.10 (no self-dealing early rescues)
- Repay amount bounded by target HF and `reserve + advanceCap`
- Oracle staleness limit of 15s on rescue and slash
- Guardian-signed quotes (`ecrecover`), single-use nonces, per-guardian pending cap
- Per-policy bond `advanceCap + penaltyBuffer`, with `bond ≥ premium`
- Single-use HTS transaction IDs for premium activation; `policyId` required in the memo
- Integer basis-point math (CEIL for repay, FLOOR for HF) with boundary tests
- Coverage frozen at flag time; out-of-coverage flags are not slashable
- Guardian, verifier and keeper accounts must be ECDSA/secp256k1

## Testnet proof

> `TBD: fill with real links. Do not leave placeholders in the final submission.`

| Item | Reference |
|---|---|
| HTS token | `0.0.429274` (USDC, 6 decimals) |
| External payer account | `TBD`, HashScan: `TBD` |
| Premium transfer tx | `TBD` |
| x402 cost payments | `TBD` |
| HCS topic | `TBD` |
| `MockUSDC` / `PriceOracle` / `LiquidationVault` / `AgentPolicyGuard` / `GuardianRegistry` | `TBD` contract IDs |
| Rescue tx | `TBD` |
| Slash tx | `TBD` |
| Demo video (≤ 4 min) | `TBD` |

**Deployment method:** `TBD (Hedera SDK ContractCreateFlow / JSON-RPC)`. State plainly which steps ran on testnet and which ran locally.

## Getting started

**Prerequisites:** Node.js 20+, a Hedera testnet account with an **ECDSA** key and HBAR for gas, and the HTS USDC token associated with each participating account.

```bash
git clone https://github.com/KaushalGoud/agentic.git
cd agentic
npm install
cp .env.example .env        # add keys; never commit .env
npx hardhat compile
npx hardhat test            # local logic tests
```

Environment variables (see `.env.example`): `HEDERA_ACCOUNT_ID`, `HEDERA_ECDSA_PRIVATE_KEY`, guardian / verifier / keeper keys, `HCS_TOPIC_ID`, and optional RPC URL. Keys are never logged or committed.

Run order: deploy contracts (`scripts/deploy`) → seed guardians and stake (`scripts/setup`) → start x402 services → run a demo scenario (`scripts/demo`) → open the dashboard (`web/`).

## Repository layout

```txt
contracts/    Solidity: MockUSDC, PriceOracle, LiquidationVault,
              AgentPolicyGuard, GuardianRegistry
agent/        TS: policy, market, buyer, executor, keeper, ledger, identity
services/     x402 paid endpoints: risk-feed, risk-analyst
web/          Dashboard
scripts/      Deploy, setup, demo scenarios
docs/         spike.md, state-machine.md, constants.ts, ai-usage.md
```

Frozen specification: [`sentinel-plan.txt`](sentinel-plan.txt).

## Tests

Tests are tiered so the critical logic is covered first.

| Tier | Coverage |
|---|---|
| **Must pass** | Repay boundary (87 fails / 88 passes / 90 passes), buy HF 14000 vs 13999, trigger edge 11000 vs 10999, cap uses `minRepay`, partial rescue (95 = min(98, 60+35)), slash timing, out-of-coverage slash reverts, `clearFlag` then new dip, stale oracle, forged quote, bond invariant |
| **Should pass** | Pending timeout unlock, payment at vs after deadline, txId single-use, pending cap, duplicate `flagDanger` |
| **Smoke** | Unauthorized activation, flag-after-expiry variants, reserve and bond return paths |

`TBD: add current pass/fail counts and note which tests ran on testnet.`

## Hackathon-built vs imported

| Built during the hackathon | Imported / boilerplate |
|---|---|
| All contracts in `contracts/` | OpenZeppelin (if used) |
| Agent, services, dashboard | Hardhat, TypeScript tooling |
| Policy and quote engine, state machine | Hedera SDK, x402 packages |
| Specification and test suite | `TBD: list any other boilerplate` |

## Honest limitations

- **Mock vault, not a live lending protocol.** `LiquidationVault` mimics Aave-style health factors. A Bonzo adapter is a stretch goal, not a v1 claim.
- **Demo-controlled oracle.** Onchain guardrails limit a malicious guardian, not a malicious oracle operator. Production needs a decentralized oracle.
- **Notional bond.** Slash compensation is paid in MockUSDC escrow. The deterrent is real only if the bond has real value; it is not real-money recourse in v1.
- **Premium refunds are not enforced onchain.** A payment after the pending deadline emits a `REFUND` event and relies on a manual refund.
- **Trusted verifier.** Premium activation relies on a Mirror Node verifier allowlisted onchain.
- **Static reputation.** Reputation events are emitted, but ranking does not update from outcomes in v1.
- **Heuristic pricing.** `p` is a v1 volatility heuristic, not a production barrier model.
- **One rescue per policy.** Later dips after a rescue are no-fault by design; a new policy is required.
- **Partial rescue is performance.** After a deeper drop, the position may remain below target HF.
- **Scale.** The demo uses a staged crash and a small sponsor-funded portfolio. Profit figures illustrate the accounting model, not market-proven returns.

## AI usage

AI assistance was used for planning, specification review, and code. Details, including what was generated and what was reviewed by hand, are in [`docs/ai-usage.md`](docs/ai-usage.md).

## Roadmap

- Bonzo (or another live lending protocol) adapter
- Real-value bonds in HTS USDC with onchain refund enforcement
- Decentralized oracle and a fuller barrier/volatility pricing model
- Outcome-driven reputation and ranking
- Multi-rescue policies

## License

`TBD (e.g. MIT)`