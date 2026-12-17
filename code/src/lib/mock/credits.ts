"use client";

import { useSyncExternalStore } from "react";
import { WORKSPACE } from "@/lib/mock/workspace";

// The workspace credit balance for the session (mock). One store so every place that shows or spends credits agrees:
// the sidebar, screens that charge (Leads unlock, PATTERNS 9.18) and Settings › Billing › Usage, which lists this
// session's entries on top of its seeded history. Starts from WORKSPACE.credits.balance and lives in module state, so
// it survives moving between screens and resets on reload.
// Backend: the balance and ledger come from the credits API; spending happens server-side in the charging route.

/** One movement of credits made in this session. `amount` is negative for a spend. */
export type CreditEntry = {
  id: string;
  at: string;
  /** Usage kinds as Billing › Usage names them ("unlock", "topup", "plan"…). */
  kind: string;
  /** Short description, e.g. "Unlocked 3 companies". */
  label: string;
  amount: number;
  /** What was paid, for purchases (e.g. "$90.00"). */
  price?: string;
  /** A refund: the kind it gives back ("unlock" for an undone send); an agent prompt when not said. */
  of?: string;
};

/** A ledger row as Billing › Usage lists it (live app api/credits/usage). */
export type UsageKind = "agent" | "unlock" | "export" | "video" | "plan" | "topup" | "refund" | "welcome" | "other";
export type UsageRow = {
  at: string;
  what: string;
  kind: UsageKind;
  /** Member who did it; null for plan grants and gifts (the admin's to see). */
  who: string | null;
  credits: number | null;
  amount?: number;
  /** Price text from this session's purchase (the store keeps it as a string). */
  price?: string;
  status: "Completed" | "Refunded" | "Failed";
};

/** What each kind is called on Billing › Usage and in the top-bar credits popover. */
export const KIND_LABEL: Record<UsageKind, string> = {
  agent: "Agent actions",
  unlock: "Unlocks",
  export: "Exports",
  video: "Videos",
  plan: "Monthly credits",
  topup: "Top-ups",
  refund: "Refunds",
  welcome: "Gifts",
  other: "Other",
};

/** The signed-in user in the mock (Linh Tran, CURRENT_USER_ID u1). This session's spending is theirs. */
export const SIGNED_IN_NAME = "Linh Tran";

/** Seeded ledger, newest first: Billing › Usage lists it and the credits popover sums this cycle's spending from it.
 *  Spending since the Oct 12 grant nets to 280 (cycleTotal 1,100 − balance 820), so the popover and the bar agree. */
export const CREDIT_HISTORY: UsageRow[] = [
  { at: "2026-10-26T09:10:00Z", what: "Agent actions", kind: "agent", who: "Linh Tran", credits: -18, status: "Completed" },
  { at: "2026-10-25T08:00:00Z", what: "Exported 25 records", kind: "export", who: "An Vo", credits: -25, status: "Completed" },
  { at: "2026-10-24T03:30:00Z", what: "Unlocked 12 companies", kind: "unlock", who: "Minh Pham", credits: -12, status: "Completed" },
  { at: "2026-10-23T05:15:00Z", what: "Unlocked 5 companies", kind: "unlock", who: "Linh Tran", credits: -5, status: "Completed" },
  { at: "2026-10-22T07:45:00Z", what: "Agent prompt failed", kind: "refund", who: "Linh Tran", credits: 1, status: "Refunded" },
  { at: "2026-10-21T04:20:00Z", what: "Agent actions", kind: "agent", who: "Minh Pham", credits: -9, status: "Completed" },
  { at: "2026-10-20T02:05:00Z", what: "Credit pack · 1,000 credits", kind: "topup", who: "Linh Tran", credits: 1000, amount: 90, status: "Completed" },
  { at: "2026-10-19T06:30:00Z", what: "Agent actions", kind: "agent", who: "Minh Pham", credits: -64, status: "Completed" },
  { at: "2026-10-18T08:20:00Z", what: "Exported 40 records", kind: "export", who: "Linh Tran", credits: -40, status: "Completed" },
  { at: "2026-10-16T03:10:00Z", what: "Unlocked 60 companies", kind: "unlock", who: "An Vo", credits: -60, status: "Completed" },
  { at: "2026-10-15T04:00:00Z", what: "Credit pack · 500 credits", kind: "topup", who: "Linh Tran", credits: null, amount: 45, status: "Failed" },
  { at: "2026-10-14T02:40:00Z", what: "Agent actions", kind: "agent", who: "Linh Tran", credits: -48, status: "Completed" },
  { at: "2026-10-12T00:00:00Z", what: "Starter plan · monthly credits", kind: "plan", who: null, credits: 600, amount: 25, status: "Completed" },
  { at: "2026-10-01T02:00:00Z", what: "Welcome credits from Saella", kind: "welcome", who: null, credits: 200, status: "Completed" },
];

/** `cycleTotal`: credits available this cycle (plan grant + carried over + packs bought since the grant). */
type State = { balance: number; cycleTotal: number; ledger: readonly CreditEntry[] };

const SERVER_STATE: State = { balance: WORKSPACE.credits.balance, cycleTotal: WORKSPACE.credits.cycleTotal, ledger: [] };
/** Preview: `?credits=<n>` on the first page load starts the session with that balance (e.g. 0 to try "Not enough
 *  credits" in the agent panel). The server and hydration render the seeded balance; the client switches after. */
function previewBalance() {
  if (typeof window === "undefined") return undefined;
  const v = new URLSearchParams(window.location.search).get("credits");
  return v !== null && /^\d+$/.test(v) ? Number(v) : undefined;
}
let state: State = { ...SERVER_STATE, balance: previewBalance() ?? SERVER_STATE.balance };
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const emit = () => listeners.forEach((l) => l());

export function useCreditBalance() {
  return useSyncExternalStore(subscribe, () => state.balance, () => SERVER_STATE.balance);
}

/** This session's entries, newest first. */
export function useCreditLedger() {
  return useSyncExternalStore(subscribe, () => state.ledger, () => SERVER_STATE.ledger);
}

export function readCreditBalance() {
  return state.balance;
}

/** Running low: under 20% of this cycle's credits. One rule for every place that warns: the
 *  sidebar credits block and Settings › Billing. */
export const LOW_SHARE = 0.2;

/** What is left of this cycle as a share (0–1, for the sidebar ring) and whether that is running low. */
export function creditStanding(balance: number, cycleTotal: number) {
  const share = cycleTotal > 0 ? Math.min(1, Math.max(0, balance / cycleTotal)) : 0;
  return { share, low: share < LOW_SHARE };
}

/** Balance, cycle total, share left and the low flag, live. */
export function useCreditStanding() {
  const s = useSyncExternalStore(subscribe, () => state, () => SERVER_STATE);
  return { balance: s.balance, cycleTotal: s.cycleTotal, ...creditStanding(s.balance, s.cycleTotal) };
}

let seq = 0;
function record(kind: string, label: string, amount: number, price?: string, of?: string) {
  const entry: CreditEntry = { id: `session-${++seq}`, at: new Date().toISOString(), kind, label, amount, price, of };
  return [entry, ...state.ledger];
}

/** Add credits (a pack bought, a plan upgrade, or `kind: "refund"` for a charge given back). */
export function addCredits(
  amount: number,
  entry: { kind: string; label: string; price?: string; of?: string } = { kind: "topup", label: "Credits added" }
) {
  // Bought and granted credits join this cycle's total, so the share left never passes 100%. A refund only gives back
  // what was spent from it, so the total stays.
  state = {
    balance: state.balance + amount,
    cycleTotal: entry.kind === "refund" ? state.cycleTotal : state.cycleTotal + amount,
    ledger: record(entry.kind, entry.label, amount, entry.price, entry.of),
  };
  emit();
}

/** Take `amount` credits, all or nothing. Returns false (and changes nothing) when the balance is short. */
export function spendCredits(amount: number, entry: { kind: string; label: string } = { kind: "other", label: "Credits used" }) {
  if (amount > state.balance) return false;
  state = { ...state, balance: state.balance - amount, ledger: record(entry.kind, entry.label, -amount) };
  emit();
  return true;
}

/** When this cycle began: one month before the next grant (live app lib/credits/cycle.ts, a Stripe plan's period). */
export function cycleStart(renewsOn: string = WORKSPACE.credits.renewsOn) {
  const d = new Date(`${renewsOn}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() - 1);
  return d.toISOString().slice(0, 10);
}

/** Credits spent this cycle by kind, net of refunds (a refund gives back an agent prompt), largest first. `who` keeps
 *  one member's spending: a member sees only their own, as on Billing › Usage (live app api/credits/usage). This
 *  session's entries are the signed-in user's. */
export function useCycleSpend(who?: string) {
  const session = useCreditLedger();
  const since = new Date(`${cycleStart()}T00:00:00Z`).getTime();
  const rows = [
    ...session.map((e) => ({ kind: e.kind, of: e.of, credits: e.amount, who: SIGNED_IN_NAME, at: Infinity })),
    ...CREDIT_HISTORY.filter((r) => r.status !== "Failed").map((r) => ({
      kind: r.kind as string,
      of: undefined as string | undefined,
      credits: r.credits ?? 0,
      who: r.who,
      at: new Date(r.at).getTime(),
    })),
  ].filter((r) => r.at >= since && (!who || r.who === who));
  const byKind = new Map<UsageKind, number>();
  for (const r of rows) {
    const kind: UsageKind | null =
      r.kind === "refund" ? (r.of && r.of in KIND_LABEL ? (r.of as UsageKind) : "agent") : r.credits < 0 ? (r.kind in KIND_LABEL ? (r.kind as UsageKind) : "other") : null;
    if (kind) byKind.set(kind, (byKind.get(kind) ?? 0) - r.credits);
  }
  return [...byKind.entries()]
    .filter(([, credits]) => credits > 0)
    .sort((a, b) => b[1] - a[1])
    .map(([kind, credits]) => ({ kind, label: KIND_LABEL[kind], credits }));
}
