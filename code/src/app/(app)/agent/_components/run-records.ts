import { type ListRow, SENDER, leadEmail } from "@/lib/mock/agent-run";
import { type BatchMetrics, type ReportBatch, addCreatedBatch, isCreatedBatch, updateCreatedBatch } from "@/lib/mock/batches";
import { campaignActions } from "@/lib/mock/campaign-store";
import type { Campaign } from "@/lib/mock/campaigns";
import { type Company, companies, countryLabel } from "@/lib/mock/companies";
import { CURRENT_USER, CURRENT_USER_ID, type CountryCode, NOW } from "@/lib/mock/constants";
import { type EditedContent, templateActions } from "@/lib/mock/template-store";
import { htmlToBlocks } from "@/lib/mock/templates-html";
import { markUnlocked } from "@/lib/mock/unlocks";
import { senders } from "@/lib/mock/workspace";
import { farPlace } from "./brief";
import { companyIdOf } from "./list-edits";
import { emailList } from "./result-cards";
import { type RunState, areaOf, batchRows, batchStats, campaignName, n, target } from "./run-model";

// What an outreach job leaves in the app, where the chat says it is (2026-12-16): the companies it unlocked in Leads ›
// Unlocked, its campaign with the 3 emails in Campaigns and Templates, and a report per send. RunClock calls it as the
// run moves; nothing is written before the Undo window ends. Mock: the session stores every screen reads. Backend: the
// agent's own unlock, campaign and batch calls.

const ABROAD: [RegExp, CountryCode][] = [
  [/singapore/i, "SG"],
  [/malaysia|kuala lumpur|penang|johor/i, "MY"],
  [/indonesia|jakarta|bali|surabaya/i, "ID"],
  [/philippines|manila|cebu|davao/i, "PH"],
];
const countryOf = (area: string): CountryCode | null => ABROAD.find(([re]) => re.test(area))?.[1] ?? (farPlace(area) ? null : "VN");
/** The registry's industry for these buyers (ISIC). */
const INDUSTRY: [RegExp, string][] = [
  [/hotel|resort|homestay|khách sạn/i, "5510"],
  [/restaurant|caf|coffee|bar|baker|nhà hàng/i, "5610"],
  [/architect/i, "7110"],
  [/interior|designer/i, "7410"],
  [/contractor|builder/i, "4100"],
  [/developer/i, "6810"],
];
const industryOf = (who: string) => INDUSTRY.find(([re]) => re.test(who))?.[1] ?? "4649";

/** These rows' emails are unlocked and paid: the companies show in Leads › Unlocked. */
export function landUnlocked(s: RunState, rows: ListRow[]) {
  const country = countryOf(areaOf(s));
  const isic = industryOf(target(s));
  const known = new Set(companies.map((c) => c.id));
  if (country)
    for (const r of rows) {
      const id = companyIdOf(r);
      if (known.has(id)) continue;
      const k = [...id].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 900_000_000, 7);
      companies.push({
        id,
        name: r.name,
        registrationNo: String(100_000_000 + k),
        country,
        isic,
        status: "active",
        incorporatedOn: `${2002 + (k % 20)}-0${1 + (k % 9)}-15`,
        city: r.city,
        address: `${1 + (k % 180)} ${country === "VN" ? "Tran Phu Street" : "Market Street"}, ${r.city}`,
        email: leadEmail(r),
        fdi: false,
        subIndustries: [],
      } satisfies Company);
    }
  markUnlocked(rows.map(companyIdOf));
}

const sender = senders.find((x) => SENDER.endsWith(x.email)) ?? senders[0];
const escape = (t: string) => t.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

/** The 3 emails as templates: the sample company and contact become the merge fields. */
function contents(s: RunState, subjectB: boolean): EditedContent[] {
  const sample = batchRows(s, 1)[0].name;
  return emailList(s, { subjectB }).map((e) => {
    const fill = (t: string) => t.replaceAll(sample, "{{company_name}}").replace(/^Hi [^,\n]+,/, "Hi {{recipient_first_name}},");
    const html = fill(e.body)
      .split(/\n{2,}/)
      .map((p) => `<p>${escape(p).replace(/\n/g, "<br>")}</p>`)
      .join("");
    return { kind: "letter", subject: fill(e.subject), preheader: "", senderId: sender.id, html, blocks: htmlToBlocks(html) };
  });
}

/** Why the rest of a batch hasn't gone out, and what moves it on: the report's words. */
const HELD_WHY: Record<NonNullable<ReportBatch["held"]>, (left: number) => string> = {
  limit: (left) => `The other ${n(left)} go out tomorrow: daily limit.`,
  stopped: (left) => `${n(left)} haven't gone out. Continue in the agent chat.`,
  mailbox: (left) => `Reconnect it in the agent chat to send the other ${n(left)}.`,
};

type Made = { campaign: string; templates: string[] };
const made = new Map<number, Made>();
/** The id of a send's report: the campaign's, then "b1", "b2" for email 1's batches, "e2", "e3" for the follow-ups. */
const batchId = (m: Made, key: string) => `${m.campaign}-${key}`;
/** The report of batch `b` of email 1; undefined before anything went out. */
export function reportHref(s: RunState, b: number) {
  const m = made.get(s.startedAt);
  return m && `/batches/${batchId(m, `b${b}`)}/report`;
}

function makeCampaign(s: RunState): Made {
  const country = countryOf(areaOf(s));
  const fields: Omit<Campaign, "id" | "templates"> = {
    name: campaignName(s),
    description: `Sent by the agent to ${target(s)}, ${areaOf(s)}.`,
    startsOn: NOW.slice(0, 10),
    countries: country ? [countryLabel(country)] : [],
    industries: [industryOf(target(s))],
  };
  const campaign = campaignActions.add(fields);
  const templates = contents(s, false).map((c, i) => templateActions.create({ ...fields, id: campaign, templates: [] }, { name: `Email ${i + 1}`, status: "active" }, c, CURRENT_USER));
  return { campaign, templates };
}

/** Everything the run did up to now, in the app's own screens. Safe to call again: it only adds what is new. */
export function syncOutreach(s: RunState) {
  const going = s.work === "send" && !s.pending;
  const batches = going ? Math.max(s.batch, s.sizes.length) : s.sizes.length;
  if (!batches) return;
  for (let b = 1; b <= batches; b++) landUnlocked(s, batchRows(s, b).filter((r) => r.email !== "free"));
  let m = made.get(s.startedAt);
  if (!m) made.set(s.startedAt, (m = makeCampaign(s)));

  const put = (key: string, email: number, size: number, rows: ListRow[], x: Pick<BatchMetrics, "delivered" | "opens" | "clicks" | "bounces" | "replies"> & { sent: number }, held?: ReportBatch["held"]) => {
    const id = batchId(m, key);
    const now = {
      status: held ? ("paused" as const) : ("sent" as const),
      held,
      reason: held && HELD_WHY[held](size - x.sent),
      recipients: size,
      sent: x.sent,
      metrics: { delivered: x.delivered, opens: x.opens, clicks: x.clicks, bounces: x.bounces, replies: x.replies, unsubs: 0, complaints: 0, botOpens: 0, botClicks: 0, totalOpens: x.opens, totalClicks: x.clicks, forwarded: 0 },
    };
    if (isCreatedBatch(id)) return updateCreatedBatch(id, now);
    addCreatedBatch({
      id,
      templateId: m.templates[email - 1],
      campaignId: m.campaign,
      senderId: sender.id,
      tags: [],
      createdOn: NOW.slice(0, 10),
      sentAt: NOW,
      operatorId: CURRENT_USER_ID,
      name: key.startsWith("b") ? `Email 1, batch ${key.slice(1)}` : `Email ${email}`,
      email: contents(s, key === "b2")[email - 1],
      sentTo: rows.map((r) => ({ name: r.name, company: r.name, email: leadEmail(r), domain: leadEmail(r).split("@")[1] })),
      ...now,
    });
  };
  for (let b = 1; b <= batches; b++) {
    // While it goes out the report waits: the chat shows the count.
    if (going && b === s.batch && !s.stopped && !s.halt) continue;
    const x = batchStats(s, b);
    const rows = batchRows(s, b);
    const held = x.sent < rows.length ? (s.halt ? "mailbox" : s.stopped ? "stopped" : "limit") : undefined;
    put(`b${b}`, 1, rows.length, rows, { sent: x.sent, delivered: x.delivered, opens: x.opened, clicks: x.clicked, bounces: x.bounced, replies: x.replied }, held);
  }
  // A follow-up that went out: no opens yet, they come in later.
  for (const e of s.feed)
    if (e.t === "update" && e.email) put(`e${e.email.step}`, e.email.step, e.email.to, batchRows(s, 1).slice(-e.email.to), { sent: e.email.to, delivered: e.email.to, opens: 0, clicks: 0, bounces: 0, replies: 0 });
}
/** What moves it on. */
export const outreachKey = (s: RunState) => (s.job ? `${s.work === "send" && !s.pending}:${s.batch}:${s.sizes.join()}:${s.stopped}:${s.halt}:${s.deferred}:${s.replies}:${s.beat}` : "");
