import {
  type Campaign,
  CURRENT_USER,
  type Template,
  campaignStatus,
  sampleCampaigns,
} from "@/lib/mock/campaigns";
import { type ReportBatch, allBatches, linkStats } from "@/lib/mock/batches";
import { applyCampaignStore, campaignStore, isArchived } from "@/lib/mock/campaign-store";
import { blocksToHtml } from "@/lib/mock/templates-html";
import { WORKSPACE, members, senders, type Sender } from "@/lib/mock/workspace";
import { type ActivityEntry, type EditedContent, type TemplateStoreState, templateStore } from "@/lib/mock/template-store";

// Template-level data the Campaigns mock doesn't carry: kind, subject, preheader, default sender, body and
// replies. Keyed by the template ids in campaigns/data.ts (t1..t9). Names fictional, numbers illustrative.
// Sample copy follows one company story and the writing rules in PATTERNS 9.27 (tiles from Bat Trang, Linh signs).

export type TemplateKind = "letter" | "design";

// ---------------------------------------------------------------------------------------------------------
// Body blocks. A first build of the editor: a template is a list of blocks instead of free HTML.
// Letter = rich text read top to bottom; design (poster) = the same list rendered as centred poster sections
// plus a hero block. AC-EC-T-01: the kind can be switched per template.
// ---------------------------------------------------------------------------------------------------------

export type HeroTone = "soft" | "muted" | "ink";

export type Block =
  | { id: string; type: "heading"; text: string }
  | { id: string; type: "paragraph"; text: string }
  | { id: string; type: "image"; file?: string; alt: string }
  | { id: string; type: "button"; label: string; url: string }
  | { id: string; type: "divider" }
  | { id: string; type: "hero"; headline: string; subline: string; tone: HeroTone };

export type BlockType = Block["type"];

export const BLOCK_LABEL: Record<BlockType, string> = {
  heading: "Heading",
  paragraph: "Text",
  image: "Image",
  button: "Button",
  divider: "Divider",
  hero: "Hero",
};

/** Blocks offered per kind, in menu order (Text first; a Design may have headings too). */
export const BLOCKS_FOR: Record<TemplateKind, BlockType[]> = {
  letter: ["heading", "paragraph", "image", "button", "divider"],
  design: ["paragraph", "heading", "image", "button", "divider", "hero"],
};

let blockSeq = 0;
export const newBlockId = () => `b${Date.now().toString(36)}${(blockSeq++).toString(36)}`;

export function emptyBlock(type: BlockType): Block {
  const id = newBlockId();
  switch (type) {
    case "heading":
      return { id, type, text: "New heading" };
    case "paragraph":
      return { id, type, text: "Write something for {{recipient_first_name}}." };
    case "image":
      return { id, type, alt: "" };
    case "button":
      return { id, type, label: "Learn more", url: "https://" };
    case "divider":
      return { id, type };
    case "hero":
      return { id, type, headline: "Your headline", subline: "One line that says why it matters", tone: "soft" };
  }
}

// Switching kind keeps every block's words: hero ↔ heading.
export function convertBlocks(blocks: Block[], to: TemplateKind): Block[] {
  return blocks.map((b) => {
    if (to === "letter" && b.type === "hero") return { id: b.id, type: "heading", text: b.headline };
    if (to === "design" && b.type === "heading") return { id: b.id, type: "hero", headline: b.text, subline: "", tone: "soft" };
    return b;
  });
}

// Merge tags from the live app (Repo src/lib/email/templating.ts MERGE_TAGS). unsubscribe_url is a system tag:
// the renderer appends an unsubscribe footer when the body has none (Repo src/lib/email/render.ts:153).
export const MERGE_TAGS = [
  { tag: "recipient_first_name", label: "First name", example: "Jane", fallback: "there" },
  { tag: "recipient_name", label: "Full name", example: "Jane Nguyen", fallback: "there" },
  { tag: "company_name", label: "Company", example: "Lotus Riverside Hotel", fallback: "your company" },
  { tag: "recipient_email", label: "Email", example: "jane@lotus-riverside.vn", fallback: "" },
  { tag: "sender_name", label: "Sender name", example: "Linh Tran", fallback: "" },
  { tag: "sender_email", label: "Sender email", example: "linh@northwind-ceramics.com", fallback: "" },
] as const;

export const KNOWN_TAGS = new Set<string>([...MERGE_TAGS.map((m) => m.tag), "unsubscribe_url"]);

/** Splits text into plain parts and {{tag}} parts. */
export function splitTags(text: string): { text: string; tag?: string }[] {
  const parts: { text: string; tag?: string }[] = [];
  const re = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) parts.push({ text: text.slice(last, m.index) });
    parts.push({ text: m[0], tag: m[1] });
    last = m.index + m[0].length;
  }
  if (last < text.length) parts.push({ text: text.slice(last) });
  return parts;
}

export function resolveTags(text: string, values: Record<string, string>) {
  return splitTags(text)
    .map((p) => (p.tag ? (values[p.tag] ?? p.text) : p.text))
    .join("");
}

// ---------------------------------------------------------------------------------------------------------
// Per-template details
// ---------------------------------------------------------------------------------------------------------

export type TemplateDetails = {
  kind: TemplateKind;
  subject: string;
  preheader: string;
  /** Sticky default sender (AC-EC-SA-03, BR-RULE-EC-43). Unset = the admin-marked default. */
  senderId?: string;
  /** Design body. For a Letter: the same content as blocks, derived from `html` (lists, checks, the agent). */
  blocks: Block[];
  /** Letter body: rich-text HTML (live app body_html; TipTap). Seed letters get it from blocks. */
  html?: string;
  replies: number;
  updatedAt: string;
  /** Members the owner shared it with (BR-RULE-EC-41), by email. */
  sharedWith: string[];
  /** Click totals per link, across every send (live app TemplateLinkStat). A template with sent batches reads its
   *  links from them instead (templateLinks), so they add up to its Click KPI. */
  links: { url: string; clicks: number }[];
  /** Files sent with every email (AC-EC-T-04, 10 MB each); the mock keeps name and size only. */
  attachments?: { name: string; size: number }[];
};

/** Full sign-off for a first email; a follow-up signs with the first name only (PATTERNS 9.27). */
const signature = (name = "Linh Tran"): Block => ({
  id: newBlockId(),
  type: "paragraph",
  text: `${name}\n${WORKSPACE.company} · ${WORKSPACE.domain}`,
});
const firstName = (name = "Linh"): Block => ({ id: newBlockId(), type: "paragraph", text: name });

const B = {
  h: (text: string): Block => ({ id: newBlockId(), type: "heading", text }),
  p: (text: string): Block => ({ id: newBlockId(), type: "paragraph", text }),
  img: (file: string | undefined, alt: string): Block => ({ id: newBlockId(), type: "image", file, alt }),
  btn: (label: string, url: string): Block => ({ id: newBlockId(), type: "button", label, url }),
  hr: (): Block => ({ id: newBlockId(), type: "divider" }),
  hero: (headline: string, subline: string, tone: HeroTone = "soft"): Block => ({ id: newBlockId(), type: "hero", headline, subline, tone }),
};

export const templateDetails: Record<string, TemplateDetails> = {
  t1: {
    kind: "letter",
    subject: "The 2026 tile catalog for {{company_name}}",
    preheader: "Song Hong tiles in eight glazes, hotel prices inside",
    senderId: "s1",
    blocks: [
      B.p("Hi {{recipient_first_name}},"),
      B.p("I'm Linh and I look after hotel projects at Northwind Ceramics. We make glazed wall and floor tiles at our workshop in Bat Trang, plus the matching bathroom pieces."),
      B.img("catalog-cover.jpg", "Cover of the Northwind 2026 catalog: a hotel bathroom wall in green Song Hong tiles"),
      B.p("The catalog shows our Song Hong range in all eight glazes, with hotel prices from 280,000 VND per m². If {{company_name}} has rooms to redo next year, samples cost you nothing."),
      B.btn("View the catalog", "https://northwind-ceramics.com/catalog-2026"),
      B.hr(),
      signature(),
    ],
    replies: 19,
    updatedAt: "2026-10-25T01:12:00Z",
    sharedWith: ["an@northwind-ceramics.com"],
    links: [
      { url: "northwind-ceramics.com/catalog-2026", clicks: 61 },
      { url: "northwind-ceramics.com/hotel-pricing", clicks: 13 },
    ],
  },
  t2: {
    kind: "letter",
    subject: "Who buys tiles at {{company_name}}?",
    preheader: "Hotel prices for the Song Hong range, on one page",
    senderId: "s1",
    blocks: [
      B.p("Hi {{recipient_first_name}},"),
      B.p("I sent our tile catalog last week, but you may not be the one who buys for {{company_name}}. If it's someone else, a forward is all I need."),
      B.p("Hotel prices are on one page here:"),
      B.btn("See hotel pricing", "https://northwind-ceramics.com/hotel-pricing"),
      firstName(),
    ],
    // Matches batch b2, still sending (412 of 640): 17 clicked, 10 replied (batches/_components/data.ts).
    replies: 10,
    updatedAt: "2026-10-23T20:40:00Z",
    sharedWith: [],
    links: [{ url: "northwind-ceramics.com/hotel-pricing", clicks: 17 }],
  },
  t3: {
    kind: "letter",
    // Kept rough on purpose: it shows the content check (spam words, caps, a missing alt text).
    subject: "FREE holiday pricing – act now!!",
    preheader: "",
    blocks: [
      B.h("Holiday pricing for {{company_name}}"),
      B.p("Order before December 10 and we guarantee delivery before the new year, with 100% free shipping on orders over 500 pieces."),
      B.img("holiday-set.jpg", ""),
      B.btn("Get the price list", "https://northwind-ceramics.com/holiday"),
      signature(),
    ],
    replies: 0,
    updatedAt: "2026-10-26T03:05:00Z",
    sharedWith: [],
    links: [],
  },
  t4: {
    kind: "letter",
    subject: "Great to meet you in Bangkok, {{recipient_first_name}}",
    preheader: "The tiles you picked out, with lead times",
    senderId: "s1",
    blocks: [
      B.p("Hi {{recipient_first_name}},"),
      B.p("Thanks for stopping by our booth in Bangkok. As promised, here are the tiles you picked out, with lead times and minimum orders for each glaze."),
      B.img("fair-booth.jpg", "Northwind booth at the Bangkok fair with the celadon Song Hong tiles on display"),
      B.btn("Request samples", "https://northwind-ceramics.com/samples"),
      signature(),
    ],
    replies: 23,
    updatedAt: "2026-09-11T02:00:00Z",
    sharedWith: [],
    links: [{ url: "northwind-ceramics.com/samples", clicks: 41 }],
  },
  t5: {
    kind: "letter",
    subject: "Your samples are ready to ship",
    preheader: "Send me an address and they go out this week",
    senderId: "s1",
    blocks: [
      B.p("Hi {{recipient_first_name}},"),
      B.p("Your sample box is packed: the celadon and the sand glaze, in both wall sizes. Send me the delivery address for {{company_name}} and it ships this week."),
      firstName(),
    ],
    replies: 11,
    updatedAt: "2026-09-14T19:00:00Z",
    sharedWith: [],
    links: [],
  },
  t6: {
    kind: "letter",
    subject: "2026 prices end December 15",
    preheader: "The 2027 price list starts on January 1",
    senderId: "s2",
    blocks: [
      B.p("Hello {{recipient_first_name}},"),
      B.p("Our 2027 price list starts on January 1. Orders confirmed by December 15 keep this year's prices."),
      B.p("If you plan to reorder for the first quarter, send me the quantities and I'll hold the stock for you."),
      B.btn("Reorder now", "https://northwind-ceramics.com/reorder"),
      signature("Minh Pham"),
    ],
    replies: 64,
    updatedAt: "2026-10-19T23:30:00Z",
    sharedWith: [],
    links: [
      { url: "northwind-ceramics.com/reorder", clicks: 171 },
      { url: "northwind-ceramics.com/price-list-2027", clicks: 34 },
    ],
  },
  t7: {
    kind: "design",
    subject: "Our new tile range, in pictures",
    preheader: "Eight glazes in three sizes, samples at no cost for hotels",
    senderId: "s1",
    blocks: [
      B.hero("Song Hong tiles", "Eight glazes, made in Bat Trang", "ink"),
      B.img("lookbook-hero.jpg", "Bathroom wall in green Song Hong tiles with brass fittings"),
      B.p("Each batch is numbered and we keep one fired tile from it, so a reorder two years later matches the first."),
      B.btn("Open the lookbook", "https://northwind-ceramics.com/song-hong"),
    ],
    replies: 1,
    updatedAt: "2026-10-23T02:00:00Z",
    sharedWith: [],
    links: [{ url: "northwind-ceramics.com/song-hong", clicks: 3 }],
  },
  t8: {
    kind: "design",
    subject: "Song Hong lookbook",
    preheader: "",
    senderId: "s2",
    blocks: [
      B.hero("All eight Song Hong glazes", "Wall and floor tiles for hotels", "soft"),
      B.img("lookbook-grid.jpg", "Grid of eight tile glazes"),
      B.btn("Open the lookbook", "https://northwind-ceramics.com/song-hong"),
    ],
    replies: 0,
    updatedAt: "2026-10-22T01:00:00Z",
    sharedWith: [CURRENT_USER],
    links: [],
  },
  t9: {
    kind: "design",
    subject: "Our spring 2027 glazes",
    preheader: "Samples from February",
    blocks: [B.hero("Spring 2027 glazes", "Samples from February", "soft"), B.img(undefined, ""), B.btn("Preview the range", "https://")],
    replies: 0,
    updatedAt: "2026-10-18T21:00:00Z",
    sharedWith: [],
    links: [],
  },
};

export function detailsFor(id: string): TemplateDetails {
  const s = templateStore();
  const found = s.copies.find((c) => c.template.id === id)?.details ?? baseDetails(id);
  // What the editor saved this session wins over the seed / created content.
  const edited = s.content[id] ? { ...found, ...s.content[id] } : found;
  // Seed letters were written as blocks: their HTML is made once from them.
  const base = edited.kind === "letter" && edited.html === undefined ? { ...edited, html: blocksToHtml(edited.blocks) } : edited;
  const shares = s.shares[id];
  return shares ? { ...base, sharedWith: [...shares] } : base;
}

function baseDetails(id: string): TemplateDetails {
  return (
    templateDetails[id] ?? {
      kind: "letter",
      subject: "",
      preheader: "",
      blocks: [],
      replies: 0,
      updatedAt: "2026-10-26T17:00:00Z",
      sharedWith: [],
      links: [],
    }
  );
}

/** The email a batch carries: what it kept when it was sent (a later edit doesn't change its report); a draft follows
 *  the template until then; a sample batch shows the template as it was before this session's edits. */
export function sentEmail(b: ReportBatch): EditedContent {
  if (b.email) return b.email;
  if (b.status === "draft") return detailsFor(b.templateId);
  const d = baseDetails(b.templateId);
  return d.kind === "letter" && d.html === undefined ? { ...d, html: blocksToHtml(d.blocks) } : d;
}

/** What a batch keeps of the template when it is sent. */
export function emailSnapshot(templateId: string): EditedContent {
  const { kind, subject, preheader, senderId, blocks, html, attachments } = detailsFor(templateId);
  return { kind, subject, preheader, senderId, blocks, html, attachments };
}

/**
 * How a Design starts (live app StarterPicker, poster step): blank, or one of the four prebuilt posters
 * (Repo src/lib/email/posters/presets.ts). Images are empty placeholders to upload, as in the live presets.
 * `description` is the purpose in a few words: the gallery cards have one short line for it.
 */
export const DESIGN_STARTS = [
  { key: "blank", name: "Blank", untitled: "Untitled poster", description: "Start empty" },
  { key: "esg-outreach", name: "ESG outreach", untitled: "Untitled ESG outreach", description: "For credibility-led outreach" },
  { key: "newsletter", name: "Newsletter", untitled: "Untitled newsletter", description: "For news and announcements" },
  { key: "product-launch", name: "Product launch", untitled: "Untitled product launch", description: "For launches and releases" },
  { key: "minimal", name: "Minimal", untitled: "Untitled minimal poster", description: "For short pitches" },
] as const;

export type DesignStart = (typeof DESIGN_STARTS)[number]["key"];

export const isDesignStart = (v: string | null | undefined): v is DesignStart => DESIGN_STARTS.some((s) => s.key === v);

/** The name a new template gets until someone names it (live app: "Untitled template", "Untitled poster", "Untitled <preset>"). */
export function untitledName(kind: TemplateKind, start?: DesignStart) {
  if (kind === "letter") return "Untitled template";
  return (DESIGN_STARTS.find((s) => s.key === start) ?? DESIGN_STARTS[0]).untitled;
}

/**
 * Starting body for a new template. Letter: a short outreach email in the workspace's own words (the live app's
 * FREEFORM_DEFAULT_BODY has the same parts, greeting, intro, offer, sign-off, but reads as a form letter), written to
 * be kept and edited. Design: the picked poster with sample copy for the workspace, or nothing for Blank. Sample copy
 * never invents figures (PATTERNS 9.27).
 */
export function starterBlocks(kind: TemplateKind, start: DesignStart = "blank"): Block[] {
  if (kind === "letter")
    return [
      B.p("Hi {{recipient_first_name}},"),
      B.p(`I'm {{sender_name}} from ${WORKSPACE.company}. We make glazed wall and floor tiles for hotels at our workshop in Bat Trang.`),
      B.p("If {{company_name}} plans to redo rooms or bathrooms next year, I can send a few samples so you can see the glazes in your own light."),
      B.p("Would that help?"),
      B.p(`{{sender_name}}\n${WORKSPACE.company}`),
    ];
  switch (start) {
    case "esg-outreach":
      return [
        B.hero("Where your tiles come from", "Made and fired at our workshop in Bat Trang", "ink"),
        B.img(undefined, "Photo of the kiln or the workshop"),
        B.p("Every Song Hong batch is numbered, and we keep one fired tile from each. When {{company_name}} reorders, we match the new batch against it."),
        B.p("Ask us for the product sheet of any tile you're considering."),
        B.btn("Ask for product sheets", "https://"),
        B.p(`{{sender_name}}\n${WORKSPACE.company}`),
      ];
    case "newsletter":
      return [
        B.hero(`News from ${WORKSPACE.company}`, "Winter 2026", "soft"),
        B.img(undefined, "Header photo"),
        B.h("New in the Song Hong range"),
        B.p("A deep celadon and a warm sand glaze are now in stock, in both wall sizes."),
        B.h("2026 prices end December 15"),
        B.p("Orders confirmed by December 15 keep this year's prices. The 2027 list starts on January 1."),
        B.btn("See the price list", "https://"),
      ];
    case "product-launch":
      return [
        B.hero("Song Hong tiles", "Eight glazes for hotel walls and floors", "ink"),
        B.img(undefined, "Product photo"),
        B.p("Our new range is glazed by hand in Bat Trang and starts at 280,000 VND per m²."),
        B.hr(),
        B.p("Hotels get samples at no cost. Pick up to six glazes and they reach you within a week."),
        B.btn("Order samples", "https://"),
      ];
    case "minimal":
      return [
        B.hero("Tile samples for hotels", "Any of our eight Song Hong glazes", "soft"),
        B.p("Hi {{recipient_first_name}},"),
        B.p("If {{company_name}} has rooms to redo next year, I can send samples so you can see the glazes on site."),
        B.btn("Pick your samples", "https://"),
        B.p(`{{sender_name}}\n${WORKSPACE.company}`),
      ];
    default:
      return [];
  }
}

// ---------------------------------------------------------------------------------------------------------
// Rows for the all-templates list
// ---------------------------------------------------------------------------------------------------------

export type TemplateRow = Template & {
  campaignId: string;
  campaignName: string;
  campaignEnded: boolean;
  kind: TemplateKind;
  replies: number;
};

/** The template's sent batches (shared, history and newly created): the one set its totals, last send, links and the
 *  template page's Performance all read (PATTERNS 9.7 "one data source"). */
export function templateBatches(id: string): ReportBatch[] {
  return allBatches().filter((b) => b.templateId === id && b.sent > 0 && b.metrics);
}

/**
 * Counts as the Batches screen has them: a template with batches in the shared batch mock takes its numbers from
 * those batches (sent so far, delivered, opens, clicks, bounces, unsubs, last send), so a batch still sending
 * (Follow-up 1: 412 of 640) reads the same on Campaigns, Templates, the batch report and in the agent. Templates
 * without such a batch keep the Campaigns mock numbers.
 */
export function withBatchTotals(t: Template): Template {
  const own = templateBatches(t.id);
  if (own.length === 0) return t;
  const sum = (k: "delivered" | "opens" | "clicks" | "bounces" | "unsubs") =>
    own.reduce((n, b) => n + (b.metrics![k] ?? 0), 0);
  const lastSent = own.map((b) => b.sentAt).filter((x): x is string => Boolean(x)).sort().at(-1);
  return {
    ...t,
    recipients: own.reduce((n, b) => n + b.sent, 0),
    delivered: sum("delivered"),
    opens: sum("opens"),
    clicks: sum("clicks"),
    bounces: sum("bounces"),
    unsubs: sum("unsubs"),
    lastSent: lastSent ?? t.lastSent,
  };
}

/** Clicks per link (unique, machine traffic out) summed over the template's sent batches, the same batches as its
 *  Click KPI; a template without them keeps its mock list. Most clicked first. */
export function templateLinks(id: string): { url: string; clicks: number }[] {
  const own = templateBatches(id);
  if (own.length === 0) return detailsFor(id).links;
  const byUrl = new Map<string, number>();
  for (const b of own) for (const l of linkStats(b)) byUrl.set(l.url, (byUrl.get(l.url) ?? 0) + l.uniqueClicks);
  return [...byUrl].map(([url, clicks]) => ({ url, clicks })).sort((a, b) => b.clicks - a.clicks);
}

/**
 * Campaigns with this session's template changes applied (lib/mock/template-store.ts): status and owner, share
 * list, copies filed into them, moves between campaigns, deleted templates gone; numbers from the template's batches
 * (withBatchTotals). Templates of an ended campaign read inactive: the live end-of-campaign sweep switches them off
 * (PRD Master v1.1.9, Repo campaign-expiry.ts). An archived campaign's templates read inactive too, from the
 * campaign store's flag, so unarchiving brings back their own status. Screens pass the store
 * snapshot from useTemplateStore().
 */
export function applyTemplateStore(campaigns: Campaign[], s: TemplateStoreState = templateStore()): Campaign[] {
  const gone = new Set(s.deleted);
  // Every template the list holds (or a copy anywhere), with the campaign it sits in now.
  const pool = new Map<string, { t: Template; home: string }>();
  for (const c of campaigns) for (const t of c.templates) pool.set(t.id, { t, home: c.id });
  for (const x of s.copies) if (!pool.has(x.template.id)) pool.set(x.template.id, { t: x.template, home: x.campaign.id });
  const entries = [...pool.values()].filter((p) => !gone.has(p.t.id));
  return campaigns.map((c) => {
    const ended = campaignStatus(c) === "ended" || isArchived(c.id);
    return {
      ...c,
      templates: entries
        .filter((p) => (s.moves[p.t.id] ?? p.home) === c.id)
        .map(({ t }) => {
          const shares = s.shares[t.id];
          const live = { ...withBatchTotals(t), ...s.patch[t.id], shared: shares ? shares.includes(CURRENT_USER) : t.shared };
          return ended ? { ...live, status: "inactive" as const } : live;
        }),
    };
  });
}

/** Campaigns and their templates as of now: the seed list (or a preview's) with this session's campaign and template
 *  changes. */
export function currentCampaigns(seed: Campaign[] = sampleCampaigns): Campaign[] {
  return applyTemplateStore(applyCampaignStore(seed));
}

export function allTemplates(campaigns: Campaign[] = currentCampaigns()): TemplateRow[] {
  return campaigns.flatMap((c) =>
    c.templates.map((t) => {
      const d = detailsFor(t.id);
      return {
        ...t,
        // Sharing in campaigns/data.ts is a flag on the viewer; the details list is the owner's share list.
        shared: t.shared || d.sharedWith.includes(CURRENT_USER),
        campaignId: c.id,
        campaignName: c.name,
        campaignEnded: campaignStatus(c) === "ended",
        kind: d.kind,
        replies: d.replies,
      };
    })
  );
}

/** A template and the campaign it sits in now, with this session's changes (status, owner, moves, renames; ended
 *  campaign → inactive). Null when there is no id, or the template or its campaign was deleted. The one lookup for
 *  every screen (PATTERNS 9.7 "one data source"). */
export function findTemplate(id: string | null | undefined, campaigns?: Campaign[]) {
  const s = templateStore();
  if (!id || s.deleted.includes(id)) return null;
  for (const c of campaigns ?? currentCampaigns()) {
    const t = c.templates.find((x) => x.id === id);
    if (t) return { template: t, campaign: c };
  }
  // A copy filed into a campaign the list doesn't hold; gone with its campaign.
  const copy = s.copies.find((x) => x.template.id === id);
  if (!copy || campaignStore().deleted.includes(copy.campaign.id)) return null;
  const [campaign] = applyTemplateStore([{ ...copy.campaign, templates: [] }], s);
  return { template: campaign.templates.find((x) => x.id === id) ?? copy.template, campaign };
}

/** The template's campaign has ended: it can't be sent, scheduled or marked active (live campaign-expiry sweep). */
export function campaignEndedFor(id: string) {
  const found = findTemplate(id);
  return found ? campaignStatus(found.campaign) === "ended" : false;
}

/** The template's campaign is archived: like an ended one, it can't be sent, scheduled or marked active until the
 *  campaign is unarchived. */
export function campaignArchivedFor(id: string) {
  const found = findTemplate(id);
  return found ? isArchived(found.campaign.id) : false;
}

/** Session-made ids (copies, templates created in the editor) have no prerendered page; their routes must not 404 on the server. */
export const isSessionTemplateId = (id: string) => id.startsWith("copy-") || id.startsWith("tpl-");

// ---------------------------------------------------------------------------------------------------------
// Activity log (live app TemplateActivityModal, template-activity.ts): who changed or sent the template, newest
// first. Seeded from the mock (sends from the batch mock, the last edit, shares), then this session's actions.
// ---------------------------------------------------------------------------------------------------------

export function activityFor(id: string, s: TemplateStoreState = templateStore()): ActivityEntry[] {
  const found = findTemplate(id);
  if (!found) return [...(s.log[id] ?? [])];
  const isCopy = s.copies.some((c) => c.template.id === id);
  const seed: ActivityEntry[] = [];
  if (!isCopy) {
    // The seed history is the mock owner's, from before any transfer this session.
    const owner = sampleCampaigns.flatMap((c) => c.templates).find((t) => t.id === id)?.owner ?? found.template.owner;
    const d = baseDetails(id);
    seed.push({ id: `${id}-edit`, action: "edit", actor: owner, at: d.updatedAt, detail: "Subject, content" });
    const sharedAt = new Date(Date.parse(d.updatedAt) - 2 * 86_400_000).toISOString();
    for (const email of d.sharedWith)
      seed.push({ id: `${id}-share-${email}`, action: "share", actor: owner, at: sharedAt, detail: `with ${ownerName(email)}` });
    for (const b of allBatches().filter((x) => x.templateId === id && x.sent > 0 && x.sentAt)) {
      const operator = members.find((m) => m.id === b.operatorId)?.email ?? owner;
      const from = senders.find((x) => x.id === b.senderId)?.email ?? "";
      seed.push({
        id: `${id}-${b.id}`,
        action: "send",
        actor: operator,
        at: b.sentAt!,
        detail: `${b.sent.toLocaleString("en-US")} recipients · ${from}`,
      });
    }
  }
  return [...(s.log[id] ?? []), ...seed].sort((a, b) => b.at.localeCompare(a.at));
}

// ---------------------------------------------------------------------------------------------------------
// Permissions: the live app's four tiers (Repo src/lib/email/template-permissions.ts).
//   owner  = creator: everything.  admin = workspace admin: everything + transfer.
//   shared = on the share list: edit, send, automate, activate, copy (AC-EC-TO-02).
//   viewer = everyone else: view and copy (AC-EC-TO-03).
// A button someone may not press is disabled and says why, never hidden (same file, header comment).
// ---------------------------------------------------------------------------------------------------------

export type TemplateAccess = "owner" | "admin" | "shared" | "viewer";

export type Viewer = { email: string; isAdmin: boolean };

/** Linh is the workspace admin in the shared mock; `?state=member` previews her as a plain member. */
export function viewerFor(previewState: string | null): Viewer {
  const me = members.find((m) => m.email === CURRENT_USER);
  return { email: CURRENT_USER, isAdmin: previewState === "member" ? false : me?.role === "admin" };
}

export function accessFor(t: Pick<Template, "owner" | "shared">, viewer: Viewer): TemplateAccess {
  if (t.owner === viewer.email) return "owner"; // owner outranks admin so the labels stay honest
  if (viewer.isAdmin) return "admin";
  if (t.shared) return "shared";
  return "viewer";
}

export const canEdit = (a: TemplateAccess) => a === "owner" || a === "admin" || a === "shared";
export const canManage = (a: TemplateAccess) => a === "owner" || a === "admin";
export const canTransfer = (a: TemplateAccess, viewer: Viewer) => a === "admin" || (viewer.isAdmin && a === "owner");

export const ownerName = (email: string) => members.find((m) => m.email === email)?.name ?? email.split("@")[0];

/** Why an action is locked, in the viewer's words (≤10 words, PATTERNS 9.13). manage and transfer are the lines
 *  under the template ⋯ menu's greyed Share / View log / Delete and Transfer owner. */
export const lockReason = {
  edit: (owner: string) => `Only ${ownerName(owner)} or people they share with can do this.`,
  manage: (owner: string) => `Only ${ownerName(owner)} or an admin can share or delete.`,
  transfer: "Only an admin can change the owner.",
};

// ---------------------------------------------------------------------------------------------------------
// Senders. BR-RULE-EC-42: the picker offers the chooser's own confirmed sender plus admin-marked shared
// identities. AC-EC-SA-02: without a sticky choice the admin-marked default is pre-selected.
// ---------------------------------------------------------------------------------------------------------

/** `from`: the senders as Settings › Sending has them now (sendersStore). */
export function senderOptions<T extends Sender>(viewerEmail: string, from: T[]): T[] {
  const me = members.find((m) => m.email === viewerEmail);
  return from.filter((s) => s.status === "confirmed" && (s.shared || s.ownerId === me?.id));
}

/** The workspace default sender: the admin's own-domain address, as in Settings › Sending. The shared instant sender
 *  only becomes the default when there is no other (live api/email/senders/instant). */
export const DEFAULT_SENDER_ID = "s1";

export function senderById(id?: string) {
  return senders.find((s) => s.id === id);
}

/** Sample recipient for the preview (Repo templating.ts examples). */
export const SAMPLE_VALUES: Record<string, string> = Object.fromEntries(MERGE_TAGS.map((m) => [m.tag, m.example]));
