import { config } from "./config.js";

export type HtsTransferCheck = {
  ok: boolean;
  reason?: string;
  txId?: string;
  consensusTimestamp?: string;
  amountTiny?: number;
  tokenId?: string;
  sender?: string;
  receiver?: string;
};

export async function getMirrorTx(transactionId: string) {
  const id = encodeURIComponent(transactionId);
  const url = `${config.mirrorBase}/transactions/${id}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Mirror tx lookup failed: ${res.status}`);
  return res.json() as Promise<any>;
}

export async function waitForMirrorTx(transactionId: string, opts?: { timeoutMs?: number; intervalMs?: number }) {
  const timeoutMs = opts?.timeoutMs ?? 45000;
  const intervalMs = opts?.intervalMs ?? 2000;
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    const res = await fetch(`${config.mirrorBase}/transactions/${encodeURIComponent(transactionId)}`);
    if (res.ok) {
      const j: any = await res.json();
      if (j?.transactions?.length) return j.transactions[0];
    }
    await new Promise((r) => setTimeout(r, intervalMs));
  }
  throw new Error(`Mirror tx not found within ${timeoutMs}ms: ${transactionId}`);
}

export function verifyHtsUsdcPayment(tx: any, input: {
  tokenId: string;
  expectedReceiver: string; // 0.0.x or evm/num; mirror returns entity ids
  minAmountTiny: number; // 6dp tiny units
  memoMustContain?: string;
  notAfterConsensus?: string; // consensus timestamp string seconds.nanos
}): HtsTransferCheck {
  const tokenTransfers: any[] = tx?.token_transfers ?? [];
  const consensusTimestamp = tx?.consensus_timestamp;
  const memo = tx?.memo_base64 ? Buffer.from(tx.memo_base64, "base64").toString("utf8") : (tx?.memo ?? "");
  const name = tx?.name;
  if (name && name !== "CRYPTOTRANSFER") return { ok: false, reason: `unexpected tx name ${name}` };
  const match = tokenTransfers.find((t) =>
    t.token_id === input.tokenId &&
    Number(t.amount) >= input.minAmountTiny &&
    (t.account === input.expectedReceiver)
  );
  if (!match) return { ok: false, reason: "no matching HTS token transfer", consensusTimestamp, tokenId: input.tokenId };
  if (input.memoMustContain && !memo.includes(input.memoMustContain)) {
    return { ok: false, reason: "memo missing policyId", consensusTimestamp };
  }
  if (input.notAfterConsensus && consensusTimestamp && Number(consensusTimestamp) > Number(input.notAfterConsensus)) {
    return { ok: false, reason: "late payment (after deadline)", consensusTimestamp };
  }
  const sender = tokenTransfers.find((t) => t.token_id === input.tokenId && Number(t.amount) < 0)?.account;
  return {
    ok: true,
    txId: tx?.transaction_id,
    consensusTimestamp,
    amountTiny: Number(match.amount),
    tokenId: match.token_id,
    sender,
    receiver: match.account,
  };
}

export function consensusToUnixSeconds(consensusTimestamp: string): number {
  // Hedera consensus timestamp format: "seconds.nanos"
  return Math.floor(Number(consensusTimestamp));
}
