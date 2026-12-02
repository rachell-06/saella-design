"use client";

import { useSyncExternalStore } from "react";

// Rewrites the user accepted from the selection toolbar on the emails (result modal, selection-actions.tsx): a part of
// an email replaced by the agent's proposal. Kept outside the run state (which only edits follow-ups when they're
// approved, EmailEdit), like list-edits.ts: the panel and the thread's card read the same answer; keyed by the run (its
// start time), so a new run starts clean. Each edit holds the body it was made on: when the run changes that email
// again ("Make the emails shorter", an edited follow-up), the edit no longer applies and the new text shows.
// Backend: saved to the campaign's email like any edit in the editor.

/** `base`/`baseSubject`: the run's own text each change was made on; `subject` only when the subject was edited. */
type Edit = { base: string; body: string; baseSubject?: string; subject?: string };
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

/** An email's subject with its edit, if it was made on this very subject. */
export function editedSubject(run: number, day: string, subject: string) {
  const e = readEmailEdits(run)[day];
  return e?.subject !== undefined && e.baseSubject === subject ? e.subject : subject;
}

/** Save the email's new body (`base`: the run's own text it was made on) and, from the modal's editor, its subject.
 *  A body-only save (the selection toolbar) keeps an earlier subject edit. */
export function saveEmailEdit(run: number, day: string, base: string, body: string, subject?: { base: string; value: string }) {
  const edits = { ...readEmailEdits(run) };
  const prev = edits[day];
  const subj = subject ? (subject.value !== subject.base ? { baseSubject: subject.base, subject: subject.value } : {}) : prev?.subject !== undefined ? { baseSubject: prev.baseSubject, subject: prev.subject } : {};
  if (body === base && !("subject" in subj)) delete edits[day];
  else edits[day] = { base, body, ...subj };
  store = { run, edits };
  subs.forEach((f) => f());
}

/** Who a follow-up goes to, picked on the flowchart's line (designer 2026-12-02), by email day. */
let conds: { run: number; who: Readonly<Record<string, string>> } = { run: 0, who: {} };

/** A follow-up's condition with the user's pick, if any. */
export function editedWho(run: number, day: string, who: string) {
  return (conds.run === run && conds.who[day]) || who;
}

export function saveEmailWho(run: number, day: string, who: string) {
  conds = { run, who: { ...(conds.run === run ? conds.who : {}), [day]: who } };
  store = { ...store };
  subs.forEach((f) => f());
}

/** Re-render when a rewrite is accepted. */
export function useEmailEdits(run: number) {
  const snap = useSyncExternalStore(subscribe, () => store, () => store);
  return snap.run === run ? snap.edits : {};
}
