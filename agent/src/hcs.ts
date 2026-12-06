import { Client, TopicCreateTransaction, TopicMessageSubmitTransaction, PrivateKey, AccountId } from "@hiero-ledger/sdk";

export type HcsConfig = {
  accountId: string;
  privateKey: string; // ECDSA/DER string as accepted by SDK
  topicId?: string;
};

export function makeClient(cfg: HcsConfig) {
  const client = Client.forTestnet();
  client.setOperator(AccountId.fromString(cfg.accountId), PrivateKey.fromString(cfg.privateKey));
  return client;
}

export async function ensureTopic(cfg: HcsConfig): Promise<string> {
  if (cfg.topicId) return cfg.topicId;
  const client = makeClient(cfg);
  const tx = await new TopicCreateTransaction().execute(client);
  const receipt = await tx.getReceipt(client);
  const topicId = receipt.topicId?.toString();
  if (!topicId) throw new Error("Topic creation failed");
  return topicId;
}

export async function publishHcsEvent(cfg: HcsConfig & { topicId: string }, message: unknown) {
  const client = makeClient(cfg);
  const bytes = Buffer.from(JSON.stringify(message));
  const tx = await new TopicMessageSubmitTransaction({ topicId: cfg.topicId, message: bytes }).execute(client);
  const receipt = await tx.getReceipt(client);
  const status = receipt.status.toString();
  return { status, topicId: cfg.topicId, txId: tx.transactionId?.toString() ?? "" };
}
