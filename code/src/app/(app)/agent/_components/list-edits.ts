"use client";

import { useSyncExternalStore } from "react";
import { type ListRow, type Scope, listRows } from "@/lib/mock/agent-run";

// What the user did to the found list by hand, from the list panel's selection bar (detail-panel.tsx): rows unlocked
// (paid at once through the credits store) and rows taken off the list. Kept outside the run state, like name-fixes.ts,
// so the panel, the list card and the run's numbers read the same answer; keyed by the run (its start time), so a new
// run starts with the whole list again. The run's counts read it through `listCounts`: unlockCost (what the agent's
// "Unlock all" still charges), recipients (who the campaign goes to). The panel stops both actions once sending has
// started, so those counts never move under a send.
// Backend: unlock is the companies unlock route; remove drops the rows from the run's audience.

type Store = { run: number; removed: readonly string[]; unlocked: readonly string[] };

const fresh = (run: number): Store => ({ run, removed: [], unlocked: [] });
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

/** The edits for this run (a new run starts fresh). */
export const readListEdits = (run: number): Store => (store.run === run ? store : fresh(run));

// listRows is deterministic per scope: built once each.
const rowsCache = new Map<string, ListRow[]>();
export function scopeRows(sc: Scope) {
  let rows = rowsCache.get(sc.key);
  if (!rows) rowsCache.set(sc.key, (rows = listRows(sc)));
  return rows;
}

/** A row's email shows in full: unlocked before the run, by the agent (`all`), or by hand in this run. */
export const isOpen = (r: ListRow, st: Store, all: boolean) => all || r.email === "free" || st.unlocked.includes(r.id);

/**
 * The list after the user's edits: `total` rows still on it, `open` of them unlocked, `locked` the rest. `all`: the
 * agent has unlocked every email.
 */
export function listCounts(run: number, sc: Scope, all: boolean) {
  const st = readListEdits(run);
  if (!st.removed.length && !st.unlocked.length) return { total: sc.email, open: all ? sc.email : sc.unlocked, locked: all ? 0 : sc.email - sc.unlocked };
  const gone = new Set(st.removed);
  const kept = scopeRows(sc).filter((r) => !gone.has(r.id));
  const open = kept.filter((r) => isOpen(r, st, all)).length;
  return { total: kept.length, open, locked: kept.length - open };
}

export function useListEdits(run: number) {
  const snap = useSyncExternalStore(subscribe, () => store, () => store);
  const st = snap.run === run ? snap : fresh(run);
  const put = (patch: Partial<Store>) => set({ ...readListEdits(run), ...patch, run });
  return {
    ...st,
    unlock: (ids: string[]) => put({ unlocked: [...new Set([...readListEdits(run).unlocked, ...ids])] }),
    remove: (ids: string[]) => put({ removed: [...new Set([...readListEdits(run).removed, ...ids])] }),
    restore: (ids: string[]) => {
      const back = new Set(ids);
      put({ removed: readListEdits(run).removed.filter((id) => !back.has(id)) });
    },
  };
}
