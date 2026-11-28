"use client";

import { useSyncExternalStore } from "react";
import { WITH_EMAIL } from "@/lib/mock/agent-run";

// The one data edit the agent proposes in the run: registry names that would read oddly as {{company}} in an email
// ("CORAL GARDEN HOTEL", "… Co., Ltd.") → the plain hotel name. Proposed on the list (detail panel, diff-table.tsx),
// nothing changes until Apply; each row can be left out. Only the hotels whose registry name differs (LEAD_ROWS
// `registry`), so the count always matches the rows shown. Kept outside the run state so the panel and the card read
// the same answer; keyed by the run (its start time), so a new run asks again.
// Backend: a "tidy names" tool over the found list; the original stays in the registry, the campaign uses the new one.

export type NameFix = { id: string; from: string; to: string; city: string };

export const NAME_FIXES: NameFix[] = WITH_EMAIL.flatMap((r, i) => (r.registry ? [{ id: `h${i}`, from: r.registry, to: r.name, city: r.city }] : []));

export type FixStatus = "ask" | "applied" | "dismissed";
type Store = { run: number; status: FixStatus; skipped: readonly string[]; played: boolean };

const fresh = (run: number): Store => ({ run, status: "ask", skipped: [], played: false });
let store: Store = fresh(0);
const subs = new Set<() => void>();
const set = (next: Store) => {
  store = next;
  subs.forEach((f) => f());
};
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** The answer for this run (a new run starts fresh). */
export const readNameFixes = (run: number): Store => (store.run === run ? store : fresh(run));

/** Fixes still waiting for the user: shown on the list card's meta line until applied or dismissed. */
export const pendingFixes = (run: number) => (readNameFixes(run).status === "ask" ? NAME_FIXES.length : 0);

/** The name the list shows for a row: the tidy one once its fix is applied, else what the registry holds. */
export function shownName(row: { id: string; name: string; registry?: string }, st: Store) {
  if (!row.registry) return row.name;
  return st.status === "applied" && !st.skipped.includes(row.id) ? row.name : row.registry;
}

export function useNameFixes(run: number) {
  const snap = useSyncExternalStore(subscribe, () => store, () => store);
  const st = snap.run === run ? snap : fresh(run);
  const put = (patch: Partial<Store>) => set({ ...st, ...patch, run });
  return {
    ...st,
    toggle: (id: string) => put({ skipped: st.skipped.includes(id) ? st.skipped.filter((x) => x !== id) : [...st.skipped, id] }),
    setAll: (on: boolean) => put({ skipped: on ? [] : NAME_FIXES.map((f) => f.id) }),
    apply: () => put({ status: "applied", played: true }),
    dismiss: () => put({ status: "dismissed", played: true }),
    undo: () => put({ status: "ask", skipped: [], played: true }),
    markPlayed: () => put({ played: true }),
  };
}
