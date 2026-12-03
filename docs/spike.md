# Phase 0.5 Spike — Hedera Gate

**Status:** NOT RUN  
**Owner:** Kaushal  
**Timebox:** 1–2 hours hard gate  
**Rule:** If 2+ checks fail, stop and revise design before contracts.

## Environment

| Item | Value |
|---|---|
| Network | Hedera testnet, chain `296` |
| Hashio RPC | `https://testnet.hashio.io/api` |
| Mirror Node | `https://testnet.mirrornode.hedera.com/api/v1` |
| HTS USDC token | `0.0.429274` (6 decimals) |
| Blocky402 facilitator | `https://api.testnet.blocky402.com`, fee payer `0.0.7162784` |
| Fallback facilitator | `https://x402.org/facilitator`, fee payer `0.0.9185802` |
| Guardian/Verifier/Keeper keys | **ECDSA/secp256k1 only** (ED25519 incompatible with `ecrecover`) |

## Pass/Fail Checklist

| # | Check | Pass criteria | Result | Notes |
|---|---|---|---|---|
| 1 | x402 HTS USDC settle | 402 -> pay -> settle -> receipt for HTS USDC `0.0.429274` on testnet | TODO | If FAIL: use fallback thin 402 flow (HTS transfer + Mirror Node receipt check). |
| 2 | ECDSA `ecrecover` on Hedera EVM | Signed quote from ECDSA account verifies in Solidity `ecrecover` on Hedera testnet | TODO | Create guardian/verifier/keeper as ECDSA accounts. ED25519 must fail/reject. |
| 3 | Mirror Node lag | Measure tx visibility/consensus-to-mirror lag; decide G2 deadline | TODO | If lag makes `30s` unsafe, lock G2 to `90s`. Record p50/p95. |
| 4 | Oracle relay/HBAR | 5s updates feasible during demo window; relay rate limits OK; HBAR burn measured | TODO | Run updater only in demo window. `maxOracleAge=15s` leaves little margin. |
| 5 | HTS memo visibility | HTS transfer memo containing `policyId` readable via Mirror Node | TODO | Required for `activatePolicy` binding; verifier is trusted in v1. |

## Commands / Probes

```bash
# 1) Mirror Node health / lag probe (replace TX_ID)
curl -s "https://testnet.mirrornode.hedera.com/api/v1/transactions/<TX_ID>"

# 2) HTS token info
curl -s "https://testnet.mirrornode.hedera.com/api/v1/tokens/0.0.429274"

# 3) Check memo on transaction
curl -s "https://testnet.mirrornode.hedera.com/api/v1/transactions/<TX_ID>" | jq '.transactions[0].memo_base64,.transactions[0].consensus_timestamp'

# 4) Account token association check (replace ACCOUNT)
curl -s "https://testnet.mirrornode.hedera.com/api/v1/accounts/<ACCOUNT>/tokens?token.id=0.0.429274"
```

## x402 Probe

- Install: `@x402/core @x402/express @x402/fetch @x402/hedera @hiero-ledger/sdk zod`
- Verify Blocky402 first, fallback second.
- Capture: HTTP 402 payload, payment tx id, settlement/receipt, Mirror Node confirmation.

## ECDSA/ecrecover Probe

- Create 3 Hedera accounts with **ECDSA** keys: guardian, verifier, keeper.
- Sign quote payload `{policyId,premium,expiry,nonce}` offchain.
- Deploy tiny verifier contract or use existing test contract; confirm `ecrecover` returns guardian address.
- Confirm ED25519 account signature path is not used for onchain quote verification.

## Decision Log

| Decision | Value | Evidence |
|---|---|---|
| G2 deadline | `30s` or `90s` | Mirror Node lag p95 |
| x402 path | Blocky402 / fallback / thin HTS+Mirror | Check #1 |
| Oracle update cadence | `5s` demo-window only | Check #4 |
| Demo payer ready | account + 164 HTS USDC + token associated | manual |

## Go/No-Go

- **GO:** Checks 1,2,5 pass; 3,4 produce acceptable operating numbers.
- **NO-GO:** Any of 1,2,5 fail with no fallback, or 2+ checks fail overall. Stop and redesign before contracts.
