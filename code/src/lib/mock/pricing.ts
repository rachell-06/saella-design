import { useSyncExternalStore } from "react";
import { WORKSPACE } from "@/lib/mock/workspace";

// What a credit costs in money, so screens that spend credits can also say it in dollars ("$0.54" reads more easily
// than "6 credits"). PRD-05 pack price a credit by plan, the same for
// every pack size (live app lib/credits/pricing.ts). Settings › Billing sells packs at these rates.

export type Tier = "free" | "starter" | "business" | "expansion" | "enterprise";

export const PACK_RATE: Record<Tier, number> = { free: 0.1, starter: 0.09, business: 0.08, expansion: 0.07, enterprise: 0.07 };

/** The workspace's plan as a tier ("Starter" → "starter") when the session starts. */
export const WORKSPACE_TIER = WORKSPACE.credits.plan.toLowerCase() as Tier;

// The plan for the session (mock): one value that Settings › Billing changes on a plan switch and every price reads
// (Billing's packs, the Top up dialog, "$" next to credit costs), so prices match after an upgrade.
// Resets on reload. Backend: the workspace's subscription tier.
let tier: Tier = WORKSPACE_TIER;
// A lower plan picked in Billing starts at the next renewal (live api/billing/subscribe: an upgrade applies now, a
// downgrade at the end of the period), so until then the plan, its limits and its prices stay.
let nextTier: Tier | null = null;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};

/** The plan tier now (outside React, or for a one-off price). */
export const readPlanTier = () => tier;

/** The plan tier, re-rendering when it changes. */
export function usePlanTier() {
  return useSyncExternalStore(subscribe, () => tier, () => WORKSPACE_TIER);
}

/** The lower plan that starts at the next renewal, or null. */
export function useNextPlanTier() {
  return useSyncExternalStore(subscribe, () => nextTier, () => null);
}

/** Switch the session's plan now (Billing's Upgrade). Drops a downgrade that was waiting. */
export function setPlanTier(next: Tier) {
  tier = next;
  nextTier = null;
  listeners.forEach((l) => l());
}

/** Move to a lower plan at the next renewal; null = keep the current plan. */
export function setNextPlanTier(next: Tier | null) {
  nextTier = next;
  listeners.forEach((l) => l());
}

/** Credits each plan adds at a renewal (PRD-05). Free adds none: its credits come once, at sign-up (live app). */
const RENEWAL_CREDITS: Record<Tier, number> = {
  free: 0,
  starter: 600,
  business: 2_500,
  expansion: 12_000,
  enterprise: WORKSPACE.credits.monthlyGrant,
};

const PLAN_NAME: Record<Tier, string> = {
  free: "Free",
  starter: "Starter",
  business: "Business",
  expansion: "Expansion",
  enterprise: "Enterprise",
};

/** What the next renewal brings: the plan it starts (the current one unless a lower one is waiting) and its credits. */
export function useNextRenewal() {
  const current = usePlanTier();
  const next = useNextPlanTier();
  const plan = next ?? current;
  return { changes: next !== null, plan: PLAN_NAME[plan], credits: RENEWAL_CREDITS[plan] };
}

/** PRD-05 credit packs, smallest first (live app lib/credits/pricing.ts PACK_SIZES; nothing in between). Free can't buy
 *  5,000 (FREE_PACK_MAX 2,000). Shared by Settings › Billing and the Top up dialog. */
export const PACK_SIZES = [500, 1_000, 2_000, 5_000] as const;
const FREE_PACK_MAX = 2_000;
/** The packs a plan may buy (live app packsForTier). */
export const packsForTier = (tier: Tier): number[] => PACK_SIZES.filter((c) => tier !== "free" || c <= FREE_PACK_MAX);

/** "$0.54": credits at the workspace plan's pack price (the current plan unless one is given). */
export function creditsUsd(credits: number, plan: Tier = tier) {
  return (credits * PACK_RATE[plan]).toLocaleString("en-US", { style: "currency", currency: "USD" });
}
