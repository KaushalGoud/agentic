# Scripts

## Env
```bash
node scripts/check-env.mjs
```

## Spikes (Phase 0.5)
```bash
node scripts/spike-all.mjs
node scripts/spike-ecrecover.mjs
node scripts/spike-mirror.mjs
node scripts/spike-oracle.mjs
# x402 reachability probe only (not full paid settle):
node scripts/spike-x402.mjs
```

## Agent CLIs (after deploy + env)
```bash
# sign a guardian quote
node --import tsx agent/src/quote.ts <policyId> <premiumUsdc> <expirySec> [1|2]

# verify HTS payment on Mirror and activate onchain
node --import tsx agent/src/activate.ts <policyId> <htsTxId 0.0.x@sec.nanos> <guardianAccountId 0.0.x> <minAmountTiny>

# keeper: flag danger when HF < 1.10
node --import tsx agent/src/keeper.ts <policyId> <userEvm> [dropBps]

# guardian rescue when HF unsafe
node --import tsx agent/src/rescue.ts <policyId> <userEvm>
```

## Notes
- Real HTS USDC token: `0.0.429274` (6 decimals). Payer must be associated and funded.
- Never mix real HTS USDC and MockUSDC in one headline number.
- x402 `settle`/payment flow still needs the real payer-signed flow; `spike-x402.mjs` is only a reachability probe.
