"use client";

import { useSyncExternalStore } from "react";

// Rewrites the user accepted from the selection toolbar on the emails (detail panel, selection-actions.tsx): a part of
// an email replaced by the agent's proposal. Kept outside the run state (which only edits follow-ups when they're
// approved, EmailEdit), like name-fixes.ts: the panel and the thread's card read the same answer; keyed by the run (its
// start time), so a new run starts clean. Each edit holds the body it was made on: when the run changes that email
// again ("Make the emails shorter", an edited follow-up), the edit no longer applies and the new text shows.
// Backend: saved to the campaign's email like any edit in the editor.

type Edit = { base: string; body: string };
type Store = { run: number; edits: Readonly<Record<string, Edit>> };

let store: Store = { run: 0, edits: {} };
const subs = new Set<() => void>();
const subscribe = (f: () => void) => {
  subs.add(f);
  return () => void subs.delete(f);
};

/** This run's accepted rewrites, by email day ("Day 1"…). */
export const readEmailEdits = (run: number) => (store.run === run ? store.edits : {});

/** An email's body with its accepted rewrite, if it was made on this very text. */
export function editedBody(run: number, day: string, body: string) {
  const e = readEmailEdits(run)[day];
  return e && e.base === body ? e.body : body;
}

/** Save the email's new body (`base`: the run's own text it was made on). */
export function saveEmailEdit(run: number, day: string, base: string, body: string) {
  const edits = { ...readEmailEdits(run) };
  if (body === base) delete edits[day];
  else edits[day] = { base, body };
  store = { run, edits };
  subs.forEach((f) => f());
}

/** Re-render when a rewrite is accepted. */
export function useEmailEdits(run: number) {
  const snap = useSyncExternalStore(subscribe, () => store, () => store);
  return snap.run === run ? snap.edits : {};
}
