"use client";

import { useSyncExternalStore } from "react";
import { NOW } from "./constants";
import type { AppNotification } from "./workspace";

// Notifications that come in during the session, shown in the bell above the sample ones (notifications-menu.tsx).
// Module state: it survives moving between screens and resets on reload, like the agent's chats that write to it.
// Backend: the in-app notification feed.

const NONE: AppNotification[] = [];
let notices: AppNotification[] = NONE;
const listeners = new Set<() => void>();

function set(next: AppNotification[]) {
  notices = next;
  for (const l of listeners) l();
}

/** Newest first. The same id again replaces the old one and is unread again. */
export const addNotice = (x: Omit<AppNotification, "at" | "read">) => set([{ ...x, at: NOW, read: false }, ...notices.filter((o) => o.id !== x.id)]);
/** Marks one read, or all of them. */
export const readNotice = (id?: string) => set(notices.map((x) => (id === undefined || x.id === id ? { ...x, read: true } : x)));

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
export const useNotices = () => useSyncExternalStore(subscribe, () => notices, () => NONE);
