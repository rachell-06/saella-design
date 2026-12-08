import { useSyncExternalStore } from "react";
import {
  networkPrompts,
  socialAccounts,
  socialCollections,
  socialInbox,
  socialPosts,
  type InboxItem,
  type SocialAccount,
  type SocialCollection,
  type SocialNetwork,
  type SocialPost,
} from "./social";

// What changes Social in this session (mock): posts written, scheduled, published or retried; accounts reconnected or
// configured; inbox replies. One store so Posts, New post, Inbox and Accounts see the same data. Module state: it
// survives moving between screens and resets on reload, so the server and the first client render agree (same as
// campaign-store.ts).

export type SocialState = {
  posts: readonly SocialPost[];
  accounts: readonly SocialAccount[];
  prompts: Readonly<Partial<Record<SocialNetwork, string>>>;
  inbox: readonly InboxItem[];
  collections: readonly SocialCollection[];
};

const INITIAL: SocialState = {
  posts: socialPosts,
  accounts: socialAccounts,
  prompts: networkPrompts,
  inbox: socialInbox,
  collections: socialCollections,
};

let state = INITIAL;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => void listeners.delete(l);
};
function set(next: Partial<SocialState>) {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
}

/** The current Social data; the first render (server and hydration) sees the seed. */
export function useSocial() {
  return useSyncExternalStore(subscribe, () => state, () => INITIAL);
}
export const socialNow = () => state;

let seq = 0;
/** A fresh id for something made in this session, above every seeded id. */
export const newId = () => 10_000 + Date.now() % 1_000_000 + seq++;

export const socialActions = {
  /** Adds or replaces a post (same id). */
  savePost(p: SocialPost) {
    const exists = state.posts.some((x) => x.id === p.id);
    set({ posts: exists ? state.posts.map((x) => (x.id === p.id ? p : x)) : [p, ...state.posts] });
  },
  updatePost(id: number, fn: (p: SocialPost) => SocialPost) {
    set({ posts: state.posts.map((p) => (p.id === id ? fn(p) : p)) });
  },
  /** A new time for a post (Posts › Schedule › Week drag, PRD-12 AC-SOC-S-03): only the time changes; its pages keep
   *  their status. */
  reschedulePost(id: number, at: string | null) {
    set({ posts: state.posts.map((p) => (p.id === id ? { ...p, scheduledAt: at } : p)) });
  },
  removePost(id: number) {
    set({ posts: state.posts.filter((p) => p.id !== id) });
  },
  updateAccount(id: number, fn: (a: SocialAccount) => SocialAccount) {
    set({ accounts: state.accounts.map((a) => (a.id === id ? fn(a) : a)) });
  },
  setAccounts(fn: (all: readonly SocialAccount[]) => readonly SocialAccount[]) {
    set({ accounts: fn(state.accounts) });
  },
  setPrompt(n: SocialNetwork, prompt: string) {
    set({ prompts: { ...state.prompts, [n]: prompt } });
  },
  updateInbox(id: string, fn: (m: InboxItem) => InboxItem) {
    set({ inbox: state.inbox.map((m) => (m.id === id ? fn(m) : m)) });
  },
  /** A new conversation, e.g. the one a private reply to a comment opens in Messages (PRD-12 AC-SOC-I-13). */
  addInbox(m: InboxItem) {
    set({ inbox: [m, ...state.inbox.filter((x) => x.id !== m.id)] });
  },
  /** A comment deleted on the network (PRD-12 AC-SOC-I-11): it leaves the inbox. */
  removeInbox(id: string) {
    set({ inbox: state.inbox.filter((m) => m.id !== id) });
  },
  /** A new collection (an optional tag), made inline from the composer. Returns its id. */
  addCollection(name: string) {
    const id = newId();
    set({ collections: [...state.collections, { id, name }] });
    return id;
  },
};
