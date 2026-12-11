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

const seeded = new Set<string>();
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
  /** A preview's sample posts (`/social?state=many`) join the session once, so they edit, duplicate and delete like any
   *  post; one deleted stays deleted until reload. */
  seedPosts(key: string, list: readonly SocialPost[]) {
    if (seeded.has(key)) return;
    seeded.add(key);
    const have = new Set(state.posts.map((p) => p.id));
    set({ posts: [...state.posts, ...list.filter((p) => !have.has(p.id))] });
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
  /** A new collection, made on Collections or inline from the composer. Returns its id. */
  addCollection(name: string) {
    const id = newId();
    set({ collections: [...state.collections, { id, name }] });
    return id;
  },
  renameCollection(id: number, name: string) {
    set({ collections: state.collections.map((c) => (c.id === id ? { ...c, name } : c)) });
  },
  /** A collection deleted. Every post belongs to one (designer 2026-12-09), so its posts move to `moveTo` first; with
   *  posts and nowhere to move them, nothing is deleted. */
  removeCollection(id: number, moveTo?: number) {
    const has = state.posts.some((p) => p.collectionId === id);
    if (has && (moveTo === undefined || moveTo === id || !state.collections.some((c) => c.id === moveTo))) return;
    set({
      collections: state.collections.filter((c) => c.id !== id),
      posts: has ? state.posts.map((p) => (p.collectionId === id ? { ...p, collectionId: moveTo! } : p)) : state.posts,
    });
  },
};
