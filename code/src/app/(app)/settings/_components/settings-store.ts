"use client";

import { useState, useSyncExternalStore } from "react";
import { senders as everySender } from "@/lib/mock/workspace";
import {
  type DomainRow,
  type OrgMember,
  type SenderRow,
  domainForState,
  domainOf,
  initialDomains,
  initialMembers,
  initialSenders,
} from "./data";

// What the Settings pages save (members, senders, domain, language), one value per workspace for the session, so a
// change is still there after leaving the page and every page reads the same one. Settings › Company has its own
// (company-store.ts). Mock: sessionStorage. Backend: api/org/members, api/email/senders, api/email/domains, account.

type Store<T> = {
  initial: T;
  get: () => T;
  set: (next: T | ((value: T) => T)) => void;
  subscribe: (listener: () => void) => () => void;
};

function sessionStore<T>(key: string, initial: T, onValue?: (value: T) => void): Store<T> {
  const listeners = new Set<() => void>();
  let value = initial;
  if (typeof window !== "undefined") {
    try {
      const saved = sessionStorage.getItem(key);
      if (saved !== null) value = JSON.parse(saved) as T;
    } catch {
      // Unreadable: start from the sample.
    }
    onValue?.(value);
  }
  return {
    initial,
    get: () => value,
    set(next) {
      value = typeof next === "function" ? (next as (v: T) => T)(value) : next;
      onValue?.(value);
      try {
        sessionStorage.setItem(key, JSON.stringify(value));
      } catch {
        // Kept for this page load only.
      }
      listeners.forEach((l) => l());
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}

export const membersStore = sessionStore<OrgMember[]>("saella.members", initialMembers);
/** null = no domain. */
export const domainStore = sessionStore<DomainRow | null>("saella.domain", initialDomains[0] ?? null);
export const sendersStore = sessionStore<SenderRow[]>("saella.senders", initialSenders, (list) => {
  // A batch looks its sender up by id, even after the sender was removed: the shared list keeps every one there was.
  for (const s of list) if (!everySender.some((x) => x.id === s.id)) everySender.push(s);
});
/** "browser" = follow the browser. */
export const languageStore = sessionStore<string>("saella.language", "browser");

/**
 * A saved setting and its setter. On a `?state=` preview pass `sample`: the screen then works on that sample alone and
 * saves nothing.
 */
export function useSetting<T>(store: Store<T>, sample?: T) {
  const saved = useSyncExternalStore(store.subscribe, store.get, () => store.initial);
  const [local, setLocal] = useState(sample);
  return sample === undefined ? ([saved, store.set] as const) : ([local as T, setLocal as Store<T>["set"]] as const);
}

/** The workspace domain: the saved one, or the sample of a `?state=` preview. */
export function useDomain(preview: string) {
  return useSetting(domainStore, preview ? domainForState(preview) : undefined);
}

/** Exactly one default among confirmed senders (AC-EC-S-04, AC-EC-D-06); own domain preferred over shared. */
export function promoteDefault(list: SenderRow[]): SenderRow[] {
  if (list.some((s) => s.isDefault && s.status === "confirmed")) return list;
  const next = list.find((s) => s.status === "confirmed" && !s.shared) ?? list.find((s) => s.status === "confirmed");
  return list.map((s) => ({ ...s, isDefault: s.id === next?.id }));
}

/** The senders that go with a domain when it is removed. */
export const sendersOn = (list: SenderRow[], domain: string) =>
  list.filter((s) => !s.shared && domainOf(s.email) === domain);
