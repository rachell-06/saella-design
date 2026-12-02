"use client";

import { useSyncExternalStore } from "react";
import { WITH_EMAIL } from "@/lib/mock/agent-run";

// The one data edit the agent makes to the found list: registry names that would read oddly as {{company}} in an email
// ("CORAL GARDEN HOTEL", "… Co., Ltd.") → the plain hotel name. Used by default (boss 2026-12-02: no diff to approve);
// the list view says so in one note, with the names behind "Show the N names" and a quiet "Keep registry names" to undo
// it. Only the hotels whose registry name differs (LEAD_ROWS `registry`). Kept outside the run state so the list view
// and the cards read the same answer; keyed by the run (its start time), so a new run starts tidy again.
// Backend: a "tidy names" tool over the found list; the original stays in the registry, the campaign uses the new one.

export type NameFix = { id: string; from: string; to: string; city: string };

export const NAME_FIXES: NameFix[] = WITH_EMAIL.flatMap((r, i) => (r.registry ? [{ id: `h${i}`, from: r.registry, to: r.name, city: r.city }] : []));

export type FixStatus = "applied" | "dismissed";
type Store = { run: number; status: FixStatus };

const fresh = (run: number): Store => ({ run, status: "applied" });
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

/** The name the list shows for a row: the tidy one unless the user kept the registry names. */
export function shownName(row: { id: string; name: string; registry?: string }, st: Store) {
  if (!row.registry) return row.name;
  return st.status === "applied" ? row.name : row.registry;
}

export function useNameFixes(run: number) {
  const snap = useSyncExternalStore(subscribe, () => store, () => store);
  const st = snap.run === run ? snap : fresh(run);
  return {
    ...st,
    apply: () => set({ run, status: "applied" }),
    dismiss: () => set({ run, status: "dismissed" }),
  };
}
