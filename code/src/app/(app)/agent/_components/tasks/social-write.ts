// The social task of the agent (moved from the /social/post-3 draft, designer 2026-12-04): the user types only an intent
// ("promote our new mugs this week"); Saella plans the post (what, where, when), then writes it (hook, detail, offer,
// call to action, hashtags). Mock: a small product catalogue of the sample workspace (Northwind Ceramics) and keyword
// rules, no NLU. Deterministic, so the same intent always gives the same post.
// Only facts the user gave (M5, QC 2026-12-07): the offer and its code come from the user's words, never made up; the
// one line Saella adds about the product (`detail`) is marked for the user to check before anything goes out.
import type { SocialAccount } from "@/lib/mock/social";
import { blockedReason, POST_ACCOUNTS } from "@/app/(app)/social/_components/adapt";

type Product = {
  key: string;
  match: RegExp;
  /** How the agent names it back ("A post about the new mugs"). */
  label: string;
  /** Its name in the Plan and the agent's sentence ("Ember mugs"). */
  name: string;
  /** The opening line: names the product, claims nothing about it. */
  hook: { warm: string; playful: string };
  /** A line about the product the user didn't give: added only when the post isn't short, and marked for checking. */
  detail: string;
  cta: string;
  link: string;
  tags: string[];
  /** Sold to businesses (cafés, hotels): LinkedIn suits it better than the café's Facebook page. */
  b2b?: boolean;
  /** The café page's guests see it every day. */
  cafe?: boolean;
};

const PRODUCTS: Product[] = [
  {
    key: "mugs",
    match: /\b(mugs?|cups?|ember)\b/i,
    label: "the new mugs",
    name: "Ember mugs",
    hook: { warm: "Meet the Ember mugs, new in the studio.", playful: "Your morning coffee deserves a better mug. Meet Ember." },
    detail: "Each one holds the heat longer and sits just right in the hand.",
    cta: "Pick your colour",
    link: "northwind.vn/ember",
    tags: ["#handmade", "#ceramics", "#coffeemug", "#slowmornings"],
    cafe: true,
  },
  {
    key: "tableware",
    match: /\b(bowls?|plates?|tableware|dinnerware|dinner)\b/i,
    label: "the Tide tableware",
    name: "Tide tableware",
    hook: { warm: "Set the table with Tide, our bowls and plates.", playful: "Dinner just looks better on Tide." },
    detail: "Stoneware that goes from oven to table to dishwasher.",
    cta: "See the set",
    link: "northwind.vn/tide",
    tags: ["#tableware", "#stoneware", "#tablesetting", "#handmade"],
  },
  {
    key: "vases",
    match: /\b(vases?|flowers?)\b/i,
    label: "the bud vases",
    name: "bud vases",
    hook: { warm: "Small vases for one stem: our new bud vases are in.", playful: "One flower, one vase, zero effort." },
    detail: "Five shapes, each glazed by hand, so no two are alike.",
    cta: "Find your shape",
    link: "northwind.vn/vases",
    tags: ["#budvase", "#ceramics", "#homedecor", "#handmade"],
  },
  {
    key: "workshop",
    match: /\b(workshops?|class(es)?|lessons?|wheel)\b/i,
    label: "the pottery workshop",
    name: "pottery workshop",
    hook: { warm: "Make your own mug at our Saturday pottery workshop.", playful: "Get your hands muddy this Saturday." },
    detail: "Two hours on the wheel, clay and glazes included, and we fire your piece for you.",
    cta: "Book a seat",
    link: "northwind.vn/workshop",
    tags: ["#potteryclass", "#saigonweekend", "#handmade", "#ceramics"],
    cafe: true,
  },
  {
    key: "partners",
    match: /\b(caf[eé]s|partners?|wholesale|hotels?|restaurants?|trade|b2b)\b/i,
    label: "the café partner program",
    name: "café partner program",
    hook: { warm: "Our café partner program is open.", playful: "Your latte art deserves a better canvas." },
    detail: "Trade prices from 50 pieces, your logo in the glaze, and replacements within a week.",
    cta: "Ask for the trade price list",
    link: "northwind.vn/partners",
    tags: ["#cafeowners", "#specialtycoffee", "#horeca", "#ceramics"],
    b2b: true,
  },
  {
    key: "sale",
    match: /\b(sale|clearance|seconds)\b/i,
    label: "the studio sale",
    name: "studio sale",
    hook: { warm: "Our studio sale is on.", playful: "Studio sale! Come and find something for your shelf." },
    detail: "Seconds, samples and one-off pieces, Saturday and Sunday only, at the studio and online.",
    cta: "Shop the sale",
    link: "northwind.vn/sale",
    tags: ["#studiosale", "#ceramics", "#handmade", "#saigon"],
    cafe: true,
  },
  {
    key: "gifts",
    match: /\b(gifts?|christmas|holidays?|t[eế]t|birthday)\b/i,
    label: "the gift sets",
    name: "gift sets",
    hook: { warm: "Our gift sets are back.", playful: "Sorted: the gift for the person who has everything." },
    detail: "A mug and a bowl in a matching glaze, packed in a box that's ready to give.",
    cta: "Choose a set",
    link: "northwind.vn/gifts",
    tags: ["#giftideas", "#handmade", "#ceramics", "#holidaygifts"],
  },
];

export type Angle = "launch" | "gift" | "plain";
export type Style = { short: boolean; playful: boolean; hashtags: boolean; discount: boolean };
export const BASE_STYLE: Style = { short: false, playful: false, hashtags: true, discount: false };

export type Intent = {
  /** Everything the user said about this post, joined. */
  text: string;
  product: Product | null;
  /** "15%", from the words, or set when the user asks for a discount. */
  percent: number | null;
  /** The discount code, only when the user typed one ("code EMBER15"); Saella never makes one up. */
  code: string | null;
  /** "This week", "This weekend"… */
  window: string | null;
  angle: Angle;
};

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;

export function readIntent(text: string, angle?: Angle): Intent {
  const product = PRODUCTS.find((p) => p.match.test(text)) ?? null;
  const pct = text.match(/(\d{1,2})\s*%/);
  const offerWords = /\b(discount|promo|deal|off|offer)\b/i.test(text);
  const code = text.match(/\bcode\s+([a-z0-9]{3,})\b/i)?.[1]?.toUpperCase() ?? null;
  const window = /\bthis week\b/i.test(text)
    ? "This week only"
    : /\b(this )?weekend\b/i.test(text)
      ? "This weekend only"
      : /\btoday\b/i.test(text)
        ? "Today only"
        : null;
  return {
    text,
    product,
    percent: pct ? Number(pct[1]) : offerWords ? 15 : null,
    code,
    window,
    angle: angle ?? (/\bgifts?\b/i.test(text) ? "gift" : "launch"),
  };
}

/** Too little to write from ("mugs", "post something"): Saella asks one question instead of guessing. */
export const isThin = (text: string) => words(text) < 3;

/** The one question for a thin intent, and its answers (the first is what Saella would do). */
export function clarify(text: string): { question: string; options: { value: string; title: string; recommended?: boolean }[] } {
  const p = PRODUCTS.find((x) => x.match.test(text));
  if (p)
    return {
      question: `A post about ${p.label}, got it. What's the angle?`,
      options: [
        { value: `${text} launch 15% off this week`, title: "New in, 15% off this week", recommended: true },
        { value: `${text} gift, free gift wrap`, title: "A gift idea, free gift wrap" },
        { value: `${text} plain`, title: "Just show them off, no offer" },
      ],
    };
  return {
    question: "Happy to. What should the post push?",
    options: [
      { value: "The new Ember mugs, 15% off this week", title: "The new Ember mugs", recommended: true },
      { value: "Saturday pottery workshop", title: "The Saturday pottery workshop" },
      { value: "Weekend studio sale", title: "The weekend studio sale" },
    ],
  };
}

/** The offer the post carries: a discount (with the user's own code, if they gave one), free gift wrap when they asked
 *  for it, or none. */
export function offerOf(intent: Intent, style: Style) {
  const plain = /\bplain\b/i.test(intent.text);
  const gift = intent.angle === "gift" && /\bwrap/i.test(intent.text) && !style.discount;
  const percent = gift ? null : style.discount ? (intent.percent ?? 15) : plain ? null : intent.percent;
  return { percent, gift, code: percent ? intent.code : null };
}

/** The line Saella added that the user didn't give (the product detail), for the Review to ask them to check. */
export const addedLine = (intent: Intent, style: Style) => (intent.product && !style.short ? intent.product.detail : null);

/** The post Saella writes: hook, detail, offer, call to action, hashtags (each line one job, no filler). */
export function writePost(intent: Intent, style: Style): string {
  const p = intent.product;
  const { percent, gift, code } = offerOf(intent, style);
  if (!p) {
    // Nothing in the catalogue: the user's own words, shaped as a post.
    const said = intent.text.replace(/^(post|write|promote|announce|share|tell (people|everyone))\s+(about\s+)?/i, "").replace(/[.!]+$/, "");
    return [
      `News from the studio: ${said}.`,
      percent && `${intent.window ?? "This week"}: ${percent}% off${code ? ` with code ${code}` : ""}.`,
      "Visit us or shop online: northwind.vn",
      style.hashtags && "#handmade #ceramics #northwindceramics",
    ]
      .filter(Boolean)
      .join("\n\n");
  }
  const hook = style.playful ? p.hook.playful : p.hook.warm;
  const offer = gift
    ? "Free gift wrap on every order this month."
    : percent
      ? `${intent.window ?? "This week only"}: ${percent}% off${code ? ` with code ${code}` : ""}.`
      : null;
  const body = [addedLine(intent, style), offer].filter(Boolean).join(" ");
  return [hook, body, `${p.cta}: ${p.link}`, style.hashtags && p.tags.join(" ")].filter(Boolean).join("\n\n");
}

/** Saella's pick of pages for the Plan, each with a few words on why (or why not). Blocked pages are never picked.
 *  Instagram is picked even without a photo: the check after writing asks for one (BR-RULE-SOC-05). */
export function suggestPages(intent: Intent, hasMedia: boolean, accounts: SocialAccount[] = POST_ACCOUNTS) {
  const p = intent.product;
  const picked: number[] = [];
  const why: Record<number, string> = {};
  for (const a of accounts) {
    const blocked = blockedReason(a);
    if (blocked) {
      why[a.id] = blocked.text;
      continue;
    }
    let pick = false;
    let reason = "";
    if (a.network === "facebook" && a.kind === "page" && /ceramics/i.test(a.name)) [pick, reason] = [true, "Your main page"];
    else if (a.network === "facebook") [pick, reason] = [!!p?.cafe, p?.cafe ? "Café guests see this every day" : "Café news only"];
    else if (a.network === "instagram") [pick, reason] = [true, "Photos do well here"];
    else if (a.network === "linkedin" && a.kind === "linkedin_org") [pick, reason] = [!!p?.b2b, p?.b2b ? "Reaches café owners" : "Better for trade news"];
    else if (a.network === "linkedin") reason = "Your personal profile";
    else if (a.network === "tiktok") reason = "Needs a video";
    else if (a.network === "pinterest") [pick, reason] = [hasMedia && !p?.b2b, hasMedia ? "Pins bring shop visits" : "Needs a photo"];
    else reason = "";
    if (pick) picked.push(a.id);
    why[a.id] = reason;
  }
  return { picked, why };
}

/** Saella's suggested time: tomorrow 9:00 GMT+7 (NOW is Tue Oct 27, 10:00 GMT+7). */
export const SUGGESTED_AT = "2026-10-28T02:00:00Z";

/** A typed change, read by keywords; null when it isn't one Saella can make here. */
export function readTweak(text: string, style: Style): Partial<Style> | null {
  const t = text.toLowerCase();
  const out: Partial<Style> = {};
  if (/\b(short|shorter|brief|less)\b/.test(t)) out.short = true;
  if (/\b(long|longer|more detail)\b/.test(t)) out.short = false;
  if (/\b(fun|funny|playful|casual|lighter)\b/.test(t)) out.playful = true;
  if (/\b(formal|serious|professional)\b/.test(t)) out.playful = false;
  if (/\b(no|without|remove|drop) (the )?hashtags?\b/.test(t)) out.hashtags = false;
  else if (/hashtag/.test(t)) out.hashtags = true;
  if (/\b(no|without|remove|drop) (the )?(discount|offer|code)\b/.test(t)) out.discount = false;
  else if (/\b(discount|offer|code|% off|sale price)\b/.test(t)) out.discount = true;
  // Only what differs from the post as it is, so the sentence names the change.
  const changed = (Object.keys(out) as (keyof Style)[]).filter((k) => out[k] !== style[k]);
  return changed.length ? Object.fromEntries(changed.map((k) => [k, out[k]])) : null;
}
