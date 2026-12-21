// Who commented on and who reacted to a live page, for the network previews in the post sheet (designer 2026-12-08:
// the counts open like on the network). The Inbox's comments for that post and page are used as they are, so the two
// screens agree; the rest are made up from the page's id, so a reload shows the same people. Never more rows than
// the network's own count: what is past the list is "N more on {network}".
import { NOW } from "./constants";
import type { InboxItem, SocialTarget } from "./social";

export type NetPerson = { name: string; handle: string; headline: string };
export type NetComment = {
  id: string;
  person: NetPerson;
  text: string;
  at: string;
  likes: number;
  /** The page's answer, shown nested under the comment as the network does. */
  reply?: { text: string; at: string };
};

const NOW_MS = Date.parse(NOW);

// Fictional people (DESIGN.md §2 "Sample data"): name, handle, a LinkedIn-style line.
const PEOPLE: [string, string, string][] = [
  ["Ngoc Anh Tran", "ngocanh.tran", "Owner, Little Fern Café"],
  ["Bao Nguyen", "bao.ng", "Interior designer"],
  ["Linh Do", "linh.do.home", "Buyer at Saigon Living"],
  ["Kevin Truong", "kevtruong", "F&B Manager, Riverside Hotel"],
  ["Hoa Le", "hoa.le.makes", "Potter and teacher"],
  ["Minh Chau", "minhchau.eats", "Food writer"],
  ["Sarah Koh", "sarahkoh", "Hospitality consultant"],
  ["Tuan Pham", "tuanpham.design", "Product designer"],
  ["Yen Vo", "yen.vo", "Café owner"],
  ["David Lam", "davidlam", "Procurement, Lotus Resorts"],
  ["Phuong Mai", "phuongmai.studio", "Florist"],
  ["Huy Dang", "huy.dang", "Barista trainer"],
  ["Thu Ha", "thuha.table", "Food stylist"],
  ["Nam Bui", "nambui", "Restaurant owner"],
  ["Jenny Ho", "jenny.ho", "Retail buyer"],
  ["Quynh Nhu", "quynhnhu.home", "Home blogger"],
  ["Long Vu", "longvu.coffee", "Roaster, Highland Beans"],
  ["My Tran", "mytran.daily", "Marketing lead"],
  ["Khanh Ly", "khanhly", "Architect"],
  ["Vy Nguyen", "vy.nguyen.cooks", "Home cook"],
  ["Hieu Phan", "hieuphan", "Hotel GM"],
  ["Trang Le", "trangle.studio", "Ceramics collector"],
  ["Son Ha", "sonha", "Chef, Ember Kitchen"],
  ["Lan Chi", "lanchi.living", "Stylist"],
];

const TEXTS = [
  "These look beautiful 😍",
  "Need the oat one for my kitchen.",
  "Bought two last month, still my favourite cups.",
  "Do you sell gift cards?",
  "Is there a store in District 1?",
  "The colours are so calm.",
  "Tagging my sister, this is her style.",
  "How heavy are the plates?",
  "Love that they're made by hand.",
  "Can I pick up from the studio?",
  "Ordered! Can't wait.",
  "Perfect for our café counter.",
  "Rust is the one for me.",
  "Any chance of a matcha bowl?",
];

const REPLIES = [
  "Thank you so much! 🧡",
  "Yes! Send us a message and we'll help.",
  "So glad you like them!",
  "Coming soon, stay tuned.",
];

const personFromName = (who: string, salt: number): NetPerson => {
  const isHandle = !who.includes(" ") && who === who.toLowerCase();
  return { name: who, handle: isHandle ? who : who.toLowerCase().replace(/\s+/g, "."), headline: PEOPLE[salt % PEOPLE.length][2] };
};
const person = (k: number): NetPerson => {
  const [name, handle, headline] = PEOPLE[k % PEOPLE.length];
  return { name, handle, headline };
};

/** Up to 25 comments for this page (the network's count caps them), newest first, spam last. */
export function commentsOf(target: SocialTarget, inbox: readonly InboxItem[], postId: number): NetComment[] {
  const total = target.metrics?.comments ?? 0;
  if (!total) return [];
  const toComment = (m: InboxItem, i: number): NetComment => {
    const last = m.replies?.at(-1);
    return { id: m.id, person: personFromName(m.who, target.id + i), text: m.text, at: m.at, likes: m.spam ? 0 : (target.id + i) % 4, reply: last && { text: last.text, at: last.at } };
  };
  const fromInbox = inbox
    .filter((m) => m.kind === "Comment" && m.postId === postId && m.accountId === target.accountId && !m.hidden)
    .sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  // The network puts the spam last ("Most relevant"); newest first otherwise.
  const clean = fromInbox.filter((m) => !m.spam).map(toComment);
  const spam = fromInbox.filter((m) => m.spam).map((m, i) => toComment(m, clean.length + i));
  const pub = Date.parse(target.publishedAt ?? NOW);
  const room = Math.max(Math.min(total, 25) - fromInbox.length, 0);
  const made = Array.from({ length: room }, (_, k): NetComment => {
    const seed = target.id * 7 + k * 5;
    // Spread between the post going out and now, newest first.
    const at = new Date(pub + (NOW_MS - pub) * (0.85 - (0.8 * k) / Math.max(room, 1))).toISOString();
    const replied = k % 3 === 1;
    return {
      id: `g${target.id}-${k}`,
      person: person(seed),
      text: TEXTS[seed % TEXTS.length],
      at,
      likes: (seed * 3) % 13,
      reply: replied ? { text: REPLIES[seed % REPLIES.length], at: new Date(Math.min(Date.parse(at) + 25 * 60_000, NOW_MS)).toISOString() } : undefined,
    };
  });
  const newest = [...clean, ...made].sort((a, b) => Date.parse(b.at) - Date.parse(a.at));
  return [...newest, ...spam].slice(0, total);
}

/** Up to 20 people who reacted (the network's count caps them); the rest are "N more". */
export function likersOf(target: SocialTarget): NetPerson[] {
  const total = target.metrics?.likes ?? 0;
  return Array.from({ length: Math.min(total, 20) }, (_, k) => person(target.id * 3 + k));
}
