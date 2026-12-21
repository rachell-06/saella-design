"use client";

import { useSyncExternalStore } from "react";
import { type ListRow, type Scope, listRows } from "@/lib/mock/agent-run";
import { readUnlocked } from "@/lib/mock/unlocks";

// What the user did to the found list by hand, from the list view's selection (detail-panel.tsx): rows unlocked (paid
// at once through the credits store). `removed` stays for rows taken off the list (the list view no longer offers it,
// boss 2026-12-02: one action; the counts and the thread's preview still honour it). Kept outside the run state, like
// email-edits.ts, so the list view, the list card and the run's numbers read the same answer; one per run (its start
// time), so a new run starts with the whole list again and two at once never mix. The run's counts read it through
// planList (run-model.ts) and `isOpen`. The list view stops unlocking once sending has started, so those counts never
// move under a send. An unlock belongs to the workspace (lib/mock/unlocks.ts): a company an earlier job unlocked is open
// here too, never charged twice.
// Backend: unlock is the companies unlock route.

type Store = { removed: readonly string[]; unlocked: readonly string[] };

const FRESH: Store = { removed: [], unlocked: [] };
let stores: Readonly<Record<number, Store>> = {};
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** The edits for this run (a new run starts fresh). */
export const readListEdits = (run: number): Store => stores[run] ?? FRESH;

// listRows is deterministic per scope: built once each.
const rowsCache = new Map<string, ListRow[]>();
export function scopeRows(sc: Scope) {
  let rows = rowsCache.get(sc.key);
  if (!rows) rowsCache.set(sc.key, (rows = listRows(sc)));
  return rows;
}

/** The row's company in Leads (run-records.ts adds it once its email is unlocked). */
export const companyIdOf = (r: Pick<ListRow, "name" | "city">) => `ag-${`${r.name} ${r.city}`.toLowerCase().replace(/[^\p{L}\d]+/gu, "-")}`;
/** Companies each run's Send took, from the click: in its Undo window they aren't unlocked yet, and another chat sending
 *  to the same ones then must not pay for them again. */
const claims = new Map<number, ReadonlySet<string>>();
export const claim = (run: number, ids: string[]) => void claims.set(run, new Set([...(claims.get(run) ?? []), ...ids]));
export const release = (run: number, ids: string[]) => void claims.set(run, new Set([...(claims.get(run) ?? [])].filter((id) => !ids.includes(id))));
/** Another chat's send has this company. */
export const claimedElsewhere = (run: number, id: string) => [...claims].some(([r, ids]) => r !== run && ids.has(id));
/** A row's email shows in full: unlocked before the run, by hand in this run, or by this or another job's send. */
export const isOpen = (r: ListRow, st: Store, run: number) =>
  r.email === "free" || st.unlocked.includes(r.id) || readUnlocked().has(companyIdOf(r)) || claimedElsewhere(run, companyIdOf(r));

export function useListEdits(run: number) {
  const st = useSyncExternalStore(subscribe, () => stores, () => stores)[run] ?? FRESH;
  return {
    ...st,
    unlock: (ids: string[]) => {
      const now = readListEdits(run);
      stores = { ...stores, [run]: { ...now, unlocked: [...new Set([...now.unlocked, ...ids])] } };
      subs.forEach((f) => f());
    },
  };
}
