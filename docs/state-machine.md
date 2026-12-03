# State Machine — Staked Sentinel v1-lite

## States

| State | Meaning | Entry | Exit |
|---|---|---|---|
| `None` | No policy | - | `createPending` with valid signed quote |
| `Pending` | Policy ID exists, reserve+bond locked, awaiting verified HTS payment | Valid guardian-signed quote, nonce unused, quote not expired, guardian pending count < 2 | Activate, expire/unlock, reject |
| `Active` | Premium verified, policy live | `activatePolicy` by allowlisted verifier; HTS consensus ts <= `pendingDeadline`; token/amount/receiver/txId/memo verified | Rescue, expire, slash resolution |
| `Rescued` | Successful rescue executed; terminal | Guardian calls `executeRescue` before deadline/expiry as applicable | Terminal |
| `Expired` | Term/payment window ended; terminal | pending timeout/payment missing, or policy term ended without breach resolution | Terminal |
| `Slashed` | Guardian breached; terminal | `slash` succeeds | Terminal |

## Transition Table

| From | To | Trigger | Guards | Effects |
|---|---|---|---|---|
| `None` | `Pending` | `createPending(signedQuote, reserve)` | Guardian sig valid (ECDSA/ecrecover); quote not expired; nonce unused; `MAX_PENDING_PER_GUARDIAN < 2`; Kaushal reserve available | Lock reserve + bond (`advanceCap+penaltyBuffer`); set `pendingDeadline=min(quote.expiry, createdAt+pendingTimeout)`; emit `PENDING_CREATED` |
| `Pending` | `Active` | `activatePolicy(htsTxId, policyId)` | Caller is allowlisted verifier; HTS tx verified: token `0.0.429274`, amount, receiver, memo has `policyId`, txId single-use; HTS consensus timestamp `<= pendingDeadline` | Mark txId consumed; set policy active/term; emit `PAYMENT_VERIFIED`,`POLICY_ACTIVATED` |
| `Pending` | `Expired` | `expirePending(policyId)` or timeout path | No HTS payment with consensus timestamp `<= pendingDeadline` | Unlock reserve and bond; emit `POLICY_EXPIRED` |
| `Pending` | `Pending` (no state change) | Late payment observed | HTS consensus timestamp `> pendingDeadline` | `activatePolicy` reverts; backend emits `REFUND` HCS event; guardian must refund manually in v1 |
| `Active` | `Active` (danger flagged) | `flagDanger(policyId)` | Active policy; fresh oracle (`age <= 15s`); `HF < 1.10`; no active flag; policy not expired | Record `dropFromPurchase`, `inCoverage=(drop<=coverage)`, `dangerAt`, `deadline=dangerAt+guardianDeadline`; emit `DANGER_FLAGGED` |
| `Active` | `Active` (flag cleared) | `clearFlag(policyId)` | Fresh oracle; `HF >= 1.10`; active flag exists | Reset `dangerAt`, `deadline`, `inCoverage`; emit `FLAG_CLEARED` |
| `Active` | `Rescued` | `executeRescue(policyId)` | Caller is guardian; active policy; fresh oracle; `HF < 1.10`; if no flag: `now <= policyExpiry`; if flag: `now <= deadline` | Repay `min(requiredRepay, reserve+advanceCap)`; partial rescue allowed; clear any active flag; return unused bond (`lockedBond-advanceUsed`) to guardian free stake; return unused reserve to Kaushal; end policy; emit `RESCUE_EXECUTED` |
| `Active` | `Slashed` | `slash(policyId)` | `now > deadline`; no successful `executeRescue`; fresh oracle; `HF` still `< 1.10`; `inCoverage == true` | Slash `advanceCap+penaltyBuffer` to Kaushal/escrow per deterministic rule; end policy; emit `SLASHED` |
| `Active` | `Expired` | `expirePolicy(policyId)` | Policy term ended; no unresolved slash breach | Unlock unused reserve per rules; end policy; emit `POLICY_EXPIRED` |
| `Active`/flagged after expiry | no slash | `flagDanger` after expiry | Policy expired | Revert; no-fault |
| `Rescued` | - | later price dip | - | No-fault by design; user must buy new policy |

## Invariants

- **Onchain authority:** `AgentPolicyGuard`/`GuardianRegistry` enforce money/safety; TS/LLM never decide money.
- **HF math:** integer bps; `HF` floor, `repay` ceil.
- **Buy:** `HF >= 14000`; quote validity `HF_buy*(1-drop) >= 10200`.
- **Trigger:** `HF < 11000`.
- **Target:** `HF >= 12000` after rescue (if full repay possible).
- **Cap:** `cap >= minRepay + buffer - reserve`; no double buffer.
- **Bond:** `bond >= premium`; lock `advanceCap + penaltyBuffer`.
- **Coverage frozen:** `inCoverage` recorded at `flagDanger` time; later price moves don't change it.
- **No rescue-window pause:** liquidation race is not suppressed.
- **One rescue max:** successful rescue ends policy; later dips no-fault.
- **Ledger separation:** real HTS USDC and MockUSDC never summed in headline.
- **Oracle:** `maxOracleAge=15s`; stale oracle blocks rescue/slash.

## Key Edge Cases

| Case | Expected |
|---|---|
| Flag at 22%, price falls to 26%, repay 98, reserve+cap 95 | `executeRescue` repays 95; performance, no slash |
| No successful rescue by deadline, HF still < 1.10, inCoverage true | Slash |
| Out of coverage at flag | No slash; no-fault resolution |
| Recovered before deadline, then dips again | `clearFlag` then new `flagDanger`; old deadline cannot slash |
| Payment consensus ts after `pendingDeadline` | No activation; `REFUND` event; manual refund v1 |
| Crash after expiry | `flagDanger` reverts; no-fault |
| Flag raised before expiry, resolved after expiry | Still resolvable by slash/clear/rescue rules as specified |
| Guardian acts before keeper flags | `executeRescue` allowed with no flag if `HF<1.10`, fresh oracle, before policy expiry |
