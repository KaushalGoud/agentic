export type Quote = {
  guardian: "G1" | "G2" | "G3";
  name: string;
  premiumUsdc: number;
  coverageDropBps: number;
  advanceCapUsdc: number;
  bondUsdc: number;
  deadlineSec: number;
  pStress: number;
  reason: string;
  buyable: boolean;
  marginUsdc: number;
};

export type Status = "idle" | "pending" | "active" | "danger" | "rescued" | "slashed";
export type Scenario = "happy" | "slash" | "reject";
export type Page = "landing" | "market" | "lifecycle" | "outcome" | "audit";
export type AppPage = Exclude<Page, "landing">;

export type EventItem = { t: string; msg: string; tone: "ok" | "warn" | "bad" | "info" };

export const QUOTES: Quote[] = [
  { guardian: "G1", name: "Tight Guardian", premiumUsdc: 27, coverageDropBps: 2500, advanceCapUsdc: 30, bondUsdc: 55, deadlineSec: 30, pStress: 0.4993, reason: "Best price for covered drop", buyable: true, marginUsdc: 4 },
  { guardian: "G2", name: "Deep Cover", premiumUsdc: 39.97, coverageDropBps: 2700, advanceCapUsdc: 50, bondUsdc: 80, deadlineSec: 30, pStress: 0.4993, reason: "Higher cap / deeper coverage", buyable: true, marginUsdc: 5 },
  { guardian: "G3", name: "Risky Max", premiumUsdc: 40.97, coverageDropBps: 3000, advanceCapUsdc: 50, bondUsdc: 80, deadlineSec: 30, pStress: 0.4993, reason: "Rejected: post-drop HF 0.98 < 1.02 floor", buyable: false, marginUsdc: 6 },
];

export const fmtUsd = (n: number) => `$${n.toFixed(2)}`;
export const fmtBps = (bps: number) => `${(bps / 100).toFixed(2)}%`;
export const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
