import { allBatches, batchTitle, domainStats, getBatch, recipientRows } from "@/lib/mock/batches";
import { campaignStore, isArchived } from "@/lib/mock/campaign-store";
import { type Campaign, campaignStatus, totals } from "@/lib/mock/campaigns";
import { type Company, type CompanyQuery, DEFAULT_COMPANY_STATUS, companies, countryLabel, isicLabel, matchCompanies } from "@/lib/mock/companies";
import { getContacts, safetyCounts } from "@/lib/mock/contacts";
import { agentMatches, checkUpload, commonFilters, filtersSummary, readSessionUpload } from "@/lib/mock/lead-agent";
import { withReplies } from "@/lib/mock/replies";
import { allTemplates, currentCampaigns, detailsFor, templateBatches } from "@/lib/mock/templates";
import { readUnlocked } from "@/lib/mock/unlocks";
import { groupBy, rank, resolveSpan, sentIn, sum } from "../../overview/_components/metrics";
import { type NewEntry, type RunState, freshRun, n, push } from "./run-model";

// The dock's page answers (PATTERNS 9.21, designer 2026-11-30, after Gemini's side panel): beside a page the dock
// offers three questions about that page; a click sends one and the agent answers straight away from the numbers the
// page shows, through the same mock helpers the page uses (one data source, PATTERNS 9.7): one or two sentences with
// the key numbers in bold, sometimes a small table, and the way to the page that has the rest. No options card. Each
// answer ends with its follow-ups (Gemini, designer 2026-11-30), specific to what it just said: one proposal to confirm,
// 2–3 actions, or 2 related questions. Rates are of delivered (bounce of sent), blank when nothing is under them, small
// samples called out. Pure helpers, like leads-session.ts; the hook (use-agent-run.ts) starts the session.

export type PageKey = "overview" | "campaigns" | "report" | "templates" | "find" | "unlocked" | "upload";

/** The page the dock sits beside: its key, its name in the question, and what it is showing (the report's batch, the
 *  companies' URL filters). */
export type PageRef = { key: PageKey; name: string; batchId?: string; search?: string };

/** `asked`: the questions answered and actions taken in this chat, so the follow-ups never offer them again. */
export type PageSession = { page: PageRef; title: string; asked: string[] };

/** A small table in the answer card. A cell is text, or a rate with its count in grey ("12.2% (93)", PATTERNS 9.7).
 *  `noun`: what a row is, for the compact box of a long table ("12 campaigns"). */
export type AnswerCell = string | { text: string; count?: string; muted?: boolean };
export type AnswerTable = { title: string; meta?: string; noun?: string; columns: string[]; rows: AnswerCell[][] };
/**
 * An answer too long for the chat, as a document in the result modal (PATTERNS 9.19 "Trả lời tự do"): sections with an
 * H2, rich text (rich-text.tsx), a table, and H3 parts. The chat keeps the summary and one compact box.
 */
export type AnswerDoc = {
  title: string;
  description: string;
  sections: { title: string; text?: string; table?: AnswerTable; parts?: { title: string; text: string }[] }[];
};
export type AnswerLink = { label: string; href: string };

/**
 * A follow-up at the end of an answer: a question (`key`, one of the page's or "<page>.<key>" of another page that
 * needs no context), or an action Saella can do (`reply`, decided when offered: one line and the link that opens the
 * real screen, prefilled where it reads the URL). Never a promise the app can't keep.
 */
/** `recommended`: the one the agent would pick, tagged "Recommended" (designer 2026-12-07). */
export type FollowItem = { key: string; text: string; reply?: { say: string; link: AnswerLink }; recommended?: boolean };
/** confirm: one proposal as a question and a "Yes" chip; actions: 2–3 rows; explore: 2 related questions as cards. */
export type PageFollow = { form: "confirm" | "actions" | "explore"; lead: string; items: FollowItem[] };

type Answer = { say: string; table?: AnswerTable; doc?: AnswerDoc; link?: AnswerLink; card?: NewEntry; follow?: PageFollow };
type Question = { key: string; text: string };

const ask = (key: string, text: string): FollowItem => ({ key, text });
const go = (key: string, text: string, say: string, link: AnswerLink): FollowItem => ({ key, text, reply: { say, link } });
const confirm = (lead: string, item: FollowItem): PageFollow => ({ form: "confirm", lead, items: [{ ...item, text: "Yes" }] });
// Actions come most useful first (the biggest problem, the best campaign), so the first is the agent's pick when there is a
// choice. Questions to explore carry no pick.
const actions = (lead: string, ...items: FollowItem[]): PageFollow => ({
  form: "actions",
  lead,
  items: items.map((x, i) => (i === 0 && items.length > 1 ? { ...x, recommended: true } : x)),
});
const explore = (lead: string, ...items: FollowItem[]): PageFollow => ({ form: "explore", lead, items });

/** New batch with a template picked (the wizard starts at Recipients, batch-wizard.tsx `?template=`). */
const sendAgain = (t: { id: string; name: string }, text: string) =>
  go(`batch:${t.id}`, text, `New batch is open with ${b(t.name)} picked. Choose who gets it; nothing goes out until you review and send.`, {
    label: "Open New batch",
    href: `/batches/new?template=${t.id}`,
  });
/** A template's editor. */
const editTemplate = (t: { id: string; name: string }, text: string, why: string) =>
  go(`edit:${t.id}`, text, `Here's ${b(t.name)} in the editor. ${why}`, { label: `Edit ${t.name}`, href: `/templates/${t.id}/edit` });

const QUESTIONS: Record<PageKey, Question[]> = {
  overview: [
    { key: "week", text: "Summarize this week" },
    { key: "best", text: "Which campaign is doing best?" },
    { key: "attention", text: "What needs my attention?" },
  ],
  campaigns: [
    { key: "active", text: "List active campaigns" },
    { key: "opens", text: "Compare open rates" },
    { key: "followup", text: "Which campaign needs a follow-up?" },
  ],
  report: [
    { key: "summary", text: "Summarize this send" },
    { key: "meet", text: "Who wants to meet?" },
    { key: "bounces", text: "Why did emails bounce?" },
  ],
  templates: [
    { key: "opens", text: "Which template opens best?" },
    { key: "replies", text: "Compare reply rates" },
    { key: "unused", text: "Which templates aren't used?" },
  ],
  find: [
    { key: "email", text: "How many have an email?" },
    { key: "industries", text: "Top industries here" },
    { key: "more", text: "Find more like my unlocked" },
  ],
  unlocked: [
    { key: "summary", text: "Summarize my unlocked companies" },
    { key: "notEmailed", text: "Which haven't been emailed?" },
    { key: "more", text: "Find more like these" },
  ],
  upload: [
    { key: "check", text: "Check my last upload" },
    // "How many have no email?": every contact has one (Self-upload needs it), so the honest question is who can't get one.
    { key: "noEmail", text: "How many can't be emailed?" },
    { key: "dupes", text: "Duplicates in my contacts" },
  ],
};

/** The page for a path, or null where the dock keeps the three jobs (settings, social, the wizards…). */
export function pageOf(pathname: string, search = ""): PageRef | null {
  const report = pathname.match(/^\/batches\/([^/]+)\/report\/?$/);
  if (report) return { key: "report", name: "this report", batchId: decodeURIComponent(report[1]) };
  const map: Record<string, Omit<PageRef, "search">> = {
    "/overview": { key: "overview", name: "Overview" },
    "/campaigns": { key: "campaigns", name: "Campaigns" },
    "/templates": { key: "templates", name: "Templates" },
    "/companies": { key: "find", name: "Find companies" },
    "/companies/unlocked": { key: "unlocked", name: "Unlocked" },
    "/contacts": { key: "upload", name: "Self-upload" },
  };
  const p = map[pathname.replace(/\/$/, "")];
  return p ? { ...p, search } : null;
}

export const pageQuestions = (page: PageRef) => QUESTIONS[page.key];

// ---------- formatting ----------

const LOW = 20; // below 20 a rate is too few to judge (PATTERNS 9.7, BR-RULE-EC-21)
const pct = (part: number, whole: number) => (whole > 0 ? `${((part / whole) * 100).toFixed(1)}%` : null);
/** A rate cell: blank ("–") with nothing under it, grey under 20. */
const rateCell = (part: number, whole: number): AnswerCell =>
  whole > 0 ? { text: pct(part, whole)!, count: `(${n(part)})`, muted: whole < LOW } : "–";
const many = (k: number, one: string, more = `${one}s`) => `${n(k)} ${k === 1 ? one : more}`;
const b = (s: string | number) => `**${typeof s === "number" ? n(s) : s}**`;
const listWords = (xs: string[]) => (xs.length <= 1 ? (xs[0] ?? "") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);
const tally = <K extends string>(keys: K[]) => {
  const m = new Map<K, number>();
  keys.forEach((k) => m.set(k, (m.get(k) ?? 0) + 1));
  return [...m.entries()].sort((a, c) => c[1] - a[1]);
};
const NUMBER_WORD = ["No", "One", "Two", "Three", "Four", "Five"];

// ---------- the data each page shows ----------

/** Campaigns as Overview and the board read them now (this session's edits included). */
const campaignsNow = () => currentCampaigns();
const onBoard = (c: Campaign) => !isArchived(c.id);

/** Find companies / Unlocked as the screen reads its URL (companies-screen.tsx): Active status unless ?status=any. */
function companiesQuery(search = ""): CompanyQuery {
  const p = new URLSearchParams(search);
  return {
    query: p.get("q") ?? "",
    country: p.get("country") ?? undefined,
    isic: p.get("isic")?.split(",").filter(Boolean) ?? [],
    status: p.get("status") === "any" ? undefined : (p.get("status") ?? DEFAULT_COMPANY_STATUS),
    founded: p.get("founded") ?? undefined,
    quality: (p.get("data")?.split(",").filter((q) => ["email", "phone", "fdi"].includes(q)) ?? []) as CompanyQuery["quality"],
  };
}
/** What the tab lists: Find companies the locked matches, Unlocked the unlocked ones. */
function listed(page: PageRef): Company[] {
  const unlocked = readUnlocked();
  const all = matchCompanies(companiesQuery(page.search));
  return all.filter((c) => (page.key === "unlocked" ? unlocked.has(c.id) : !unlocked.has(c.id)));
}
/** The same page's URL with one more filter. */
function withParam(path: string, search: string | undefined, key: string, value: string) {
  const p = new URLSearchParams(search);
  p.set(key, value);
  p.delete("state");
  return `${path}?${p}`;
}

/** Template reply count as the template page reads it: its batches' replies, else the mock's. */
const templateReplies = (id: string) => {
  const own = templateBatches(id);
  return own.length ? own.reduce((k, x) => k + x.metrics!.replies, 0) : detailsFor(id).replies;
};

// ---------- the answers ----------

function overview(key: string): Answer {
  const cs = campaignsNow();
  const archived = campaignStore().archived;
  if (key === "week") {
    const span = resolveSpan("7");
    const list = sentIn(cs, span);
    const t = sum(list);
    if (t.sends === 0)
      return {
        say: "Nothing was sent in the last 7 days. Send a batch and I'll summarize how it does.",
        follow: confirm(
          "Want to start a new batch now?",
          go("batch:new", "", "New batch is open. Pick a template and who gets it; nothing goes out until you review and send.", { label: "Open New batch", href: "/batches/new" })
        ),
      };
    const before = sum(
      sentIn(cs, { ...span, since: new Date(new Date(span.since).getTime() - 7 * 86_400_000).toISOString(), until: span.since })
    ).sends;
    const change = before > 0 ? ` That's ${t.sends >= before ? "up" : "down"} from ${n(before)} the week before.` : "";
    const rows = groupBy(list, "campaign", cs, archived);
    const lead = rows.toSorted((a, c) => c.totals.replies - a.totals.replies || c.totals.sends - a.totals.sends)[0];
    return {
      follow: actions(
        "How would you like to look into this week?",
        go(`ov:${lead.id}`, `See ${lead.name} on Overview`, `Here's ${b(lead.name)} on Overview for the last 7 days: its sends, rates and batches.`, {
          label: `Open ${lead.name}`,
          href: `/overview?window=7&campaign=${lead.id}`,
        }),
        go("ov:template7", "Compare this week by template", "Overview shows the same 7 days by template, so you can see which email did the work.", {
          label: "Open by template",
          href: "/overview?window=7&view=template",
        })
      ),
      // Rich text (rich-text.tsx): a bold lead, then the numbers as bold-term bullets.
      say:
        `**You sent ${n(t.sends)} emails in ${many(t.batches, "batch", "batches")} over the last 7 days.**${change}\n\n` +
        `- **Opened** — ${pct(t.opens, t.delivered) ?? "–"} of the ${n(t.delivered)} delivered\n` +
        `- **Replied** — ${many(t.replies, "person", "people")} (${pct(t.replies, t.delivered) ?? "–"})`,
      table: {
        title: "Last 7 days by campaign",
        meta: "Rates of delivered",
        noun: "campaigns",
        columns: ["Campaign", "Sent", "Open", "Reply"],
        rows: rows.map((r) => [r.name, n(r.totals.sends), rateCell(r.totals.opens, r.totals.delivered), rateCell(r.totals.replies, r.totals.delivered)]),
      },
      link: { label: "Open Overview", href: "/overview?window=7" },
    };
  }
  const span = resolveSpan("30");
  const list = sentIn(cs, span);
  if (key === "best") {
    const rows = groupBy(list, "campaign", cs, archived);
    // Overview's campaign board: ranked by reply rate, each with enough delivered to judge (metrics.ts rank()).
    const { ranked } = rank(rows, "reply", "top", { limit: 3 });
    const top = ranked[0];
    if (!top) return { say: "No campaign sent enough in the last 30 days to judge. Send a few batches first.", link: { label: "Open Overview", href: "/overview" } };
    const t = top.totals;
    // Its email with the most replies, if it can still be sent: the one to send to more companies.
    const best = cs
      .find((c) => c.id === top.id)
      ?.templates.filter((x) => x.status === "active" && x.delivered > 0)
      .toSorted((a, c) => templateReplies(c.id) - templateReplies(a.id))[0];
    return {
      follow: best && confirm(`Want to send ${b(best.name)}, its best email, to more companies?`, sendAgain(best, "")),
      say: `${b(top.name)} has the best reply rate over the last 30 days: ${b(pct(t.replies, t.delivered)!)} (${b(t.replies)} replies of ${b(t.delivered)} delivered), with ${b(pct(t.opens, t.delivered)!)} opened.`,
      table: {
        title: "Top campaigns, last 30 days",
        meta: "By reply rate · rates of delivered",
        columns: ["Campaign", "Reply", "Open"],
        rows: ranked.map((r) => [r.name, rateCell(r.totals.replies, r.totals.delivered), rateCell(r.totals.opens, r.totals.delivered)]),
      },
      link: { label: "Open Overview", href: "/overview" },
    };
  }
  // What needs my attention: what Overview and the reports would flag, most actionable first.
  // Each item with the one thing to do about it, as an action row (the screen that does it); `group` is its section in
  // the document a long answer opens.
  const items: { group: string; what: string; detail: string; say: string; act: FollowItem }[] = [];
  const meetBy = list
    .map((x) => ({ x, k: withReplies(x, recipientRows(x)).filter((r) => r.reply?.intent === "meet").length }))
    .filter((m) => m.k > 0)
    .sort((a, c) => c.k - a.k);
  const meet = meetBy.reduce((k, m) => k + m.k, 0);
  if (meet) {
    const { x, k } = meetBy[0];
    items.push({
      group: "Replies to answer",
      what: "Willing to meet",
      detail: `${many(meet, "person", "people")} asked to meet; the most in ${batchTitle(x)} (${n(k)}).`,
      say: `${b(meet)} ${meet === 1 ? "person wants" : "people want"} to meet`,
      act: go(`meet:${x.id}`, `See the ${many(k, "person", "people")} who want to meet in ${batchTitle(x)}`, `Here's ${b(batchTitle(x))}'s report, filtered to the ${b(k)} willing to meet. Reply while it's fresh.`, {
        label: "See them",
        href: `/batches/${x.id}/report?tab=recipients&event=replied&intent=meet`,
      }),
    });
  }
  const sending = allBatches().filter((x) => x.status === "sending" || x.status === "paused" || x.status === "failed");
  for (const x of sending)
    items.push({
      group: "Sends to check",
      what: batchTitle(x),
      detail: x.status === "sending" ? `Still sending · ${n(x.sent)} of ${n(x.recipients)} sent` : x.status === "paused" ? "Paused" : "Failed",
      say: x.status === "sending" ? `${b(batchTitle(x))} is still sending (${b(x.sent)} of ${b(x.recipients)})` : `${b(batchTitle(x))} is ${x.status}`,
      act: go(`report:${x.id}`, `Check ${batchTitle(x)}`, `Here's ${b(batchTitle(x))}'s report: where the send is and what has gone out.`, { label: "Open report", href: `/batches/${x.id}/report` }),
    });
  // Bounce at or over 5% of sent (DESIGN §2 thresholds), on a sample big enough to judge.
  for (const r of groupBy(list, "template", cs, archived)) {
    const rt = r.totals.sends >= LOW ? r.totals.bounces / r.totals.sends : 0;
    if (rt >= 0.05)
      items.push({
        group: "High bounces",
        what: r.name,
        detail: `Bounce ${pct(r.totals.bounces, r.totals.sends)} (${n(r.totals.bounces)} of ${n(r.totals.sends)} sent)`,
        say: `${b(r.name)} bounces ${b(pct(r.totals.bounces, r.totals.sends)!)}`,
        act: go(`tpl:${r.id}`, `See who ${r.name} went to`, `Here's ${b(r.name)} with its recipients, so you can see where the ${b(r.totals.bounces)} bounces came from.`, { label: `Open ${r.name}`, href: `/templates/${r.id}#recipients` }),
      });
  }
  for (const c of cs.filter((c) => onBoard(c) && campaignStatus(c) === "active" && c.templates.length === 0))
    items.push({
      group: "Campaigns with no email",
      what: c.name,
      detail: "Active, no email yet",
      say: `${b(c.name)} has no email yet`,
      act: go(`write:${c.id}`, `Write the first email for ${c.name}`, `The template editor is open with ${b(c.name)} picked. Write the email and save it to the campaign.`, {
        label: "Open the editor",
        href: `/templates/draft/edit?campaign=${c.id}&kind=letter`,
      }),
    });
  if (items.length === 0) return { say: "Nothing needs you right now: no replies waiting, no send stuck and bounces are low.", link: { label: "Open Overview", href: "/overview" } };
  const lead = items.length <= 5 ? NUMBER_WORD[items.length] : n(items.length);
  const groups = [...new Set(items.map((i) => i.group))];
  // A short list stays a table in the chat; a long one is a document, one section per kind, in the result modal.
  const long = items.length > 4 || groups.length >= 3;
  return {
    say: `**${lead} ${items.length === 1 ? "thing needs" : "things need"} a look.** ${listWords(items.slice(0, 2).map((i) => i.say.replaceAll("**", "")))}${items.length > 2 ? "; the rest is below" : ""}.`,
    ...(long
      ? {
          doc: {
            title: "Needs a look",
            description: `${lead} things from the last 30 days, the most urgent first.`,
            sections: groups.map((g) => ({ title: g, parts: items.filter((i) => i.group === g).map((i) => ({ title: i.what, text: i.detail })) })),
          },
          link: { label: "Open Overview", href: "/overview" },
        }
      : { table: { title: "Needs a look", meta: "Last 30 days", columns: ["What", "Why"], rows: items.map((i) => [i.what, i.detail]) } }),
    follow: actions("How would you like to handle these?", ...items.slice(0, 3).map((i) => i.act)),
  };
}

function campaigns(key: string): Answer {
  const cs = campaignsNow().filter(onBoard);
  if (key === "active") {
    const act = cs.filter((c) => campaignStatus(c) === "active");
    if (act.length === 0)
      return {
        say: "No campaign is active right now. A campaign's status follows its start and end dates.",
        follow: confirm(
          "Want to start a new campaign?",
          go("campaign:new", "", "The new campaign form is open on Campaigns. Give it a name and dates; it turns active on its start date.", { label: "New campaign", href: "/campaigns?new=1" })
        ),
      };
    const most = act.toSorted((a, c) => totals(c).recipients - totals(a).recipients)[0];
    const mt = totals(most);
    const one = act.length === 1;
    return {
      follow: explore(
        "To explore your active campaigns further:",
        ask("opens", one ? `How does ${most.name} compare on opens?` : `How do the ${n(act.length)} compare on open rate?`),
        ask("followup", one ? `Does ${most.name} need a follow-up?` : `Do any of the ${n(act.length)} need a follow-up?`)
      ),
      say: `**You have ${many(act.length, "active campaign")}.**${mt.recipients > 0 ? ` ${most.name} has sent the most: ${n(mt.recipients)} emails.` : ""}`,
      table: {
        title: "Active campaigns",
        meta: "Rates of delivered",
        noun: "campaigns",
        columns: ["Campaign", "Templates", "Sent", "Open"],
        rows: act.map((c) => {
          const t = totals(c);
          // The board counts first emails only: follow-ups run from their automation (campaign-group.tsx).
          return [c.name, n(c.templates.filter((x) => !x.followUp).length), t.recipients ? n(t.recipients) : "–", rateCell(t.opens, t.delivered)];
        }),
      },
      link: { label: "Open Campaigns", href: "/campaigns" },
    };
  }
  if (key === "opens") {
    const sent = cs.map((c) => ({ c, t: totals(c) })).filter((x) => x.t.delivered > 0);
    if (sent.length === 0) return { say: "None of your campaigns has sent anything yet, so there are no open rates to compare." };
    const judged = sent.filter((x) => x.t.delivered >= LOW).sort((a, c) => c.t.opens / c.t.delivered - a.t.opens / a.t.delivered);
    const hi = judged[0];
    const lo = judged.at(-1);
    const few = sent.length - judged.length;
    // Every campaign under 20 delivered: too few to rank (PATTERNS 9.7), so no "best" or "lowest".
    if (!hi) return { say: `Your ${many(sent.length, "campaign")} each delivered fewer than ${LOW} emails, too few to compare open rates yet.` };
    // The first emails behind the best and the lowest rate: send the one again, rework the other's subject line.
    const firsts = (c: Campaign) => c.templates.filter((x) => !x.followUp && x.delivered > 0).toSorted((a, z) => z.opens / z.delivered - a.opens / a.delivered);
    const again = hi && firsts(hi.c).find((x) => x.status === "active");
    const weak = lo && lo !== hi ? firsts(lo.c).at(-1) : undefined;
    const rows = [
      again && sendAgain(again, `Send ${again.name} from ${hi.c.name} to more companies`),
      weak && editTemplate(weak, `Rework the subject line of ${weak.name}`, `It opens at ${b(pct(weak.opens, weak.delivered)!)}, the lowest in ${b(lo!.c.name)}; the subject line decides the open.`),
      go("ov:template", "Compare every email on Overview", "Overview's Template view puts every email side by side: sends, opens and replies.", { label: "Open by template", href: "/overview?view=template" }),
    ].filter((x) => !!x);
    return {
      follow: actions("How would you like to act on these campaigns?", ...rows),
      say:
        `${b(hi.c.name)} opens best at ${b(pct(hi.t.opens, hi.t.delivered)!)}` +
        (lo && lo !== hi ? `; ${b(lo.c.name)} is lowest at ${b(pct(lo.t.opens, lo.t.delivered)!)}` : "") +
        `. Rates are of delivered emails.${few ? ` ${many(few, "campaign")} sent too few to judge.` : ""}`,
      table: {
        title: "Open rate by campaign",
        meta: `${many(sent.length, "campaign")} that sent · rates of delivered`,
        noun: "campaigns",
        columns: ["Campaign", "Open", "Delivered"],
        rows: [...judged, ...sent.filter((x) => x.t.delivered < LOW)].map((x) => [x.c.name, rateCell(x.t.opens, x.t.delivered), n(x.t.delivered)]),
      },
      link: { label: "Open Campaigns", href: "/campaigns" },
    };
  }
  // Needs a follow-up: an active campaign whose first email went out and opened, with no follow-up after it.
  const need = cs
    .filter((c) => campaignStatus(c) === "active")
    .flatMap((c) => {
      const firsts = c.templates.filter((t) => !t.followUp && t.recipients > 0 && !c.templates.some((x) => x.followUp?.of === t.id));
      return firsts.map((t) => ({ c, t }));
    })
    .sort((a, c) => c.t.opens - a.t.opens);
  if (need.length === 0) return { say: "Every active campaign that has sent already has a follow-up. Nothing to add right now.", link: { label: "Open Campaigns", href: "/campaigns" } };
  const top = need[0];
  const second = need[1];
  return {
    // Follow-ups are added on the template's automation (template detail #automation, "Add follow-up").
    follow: confirm(
      `Want to add a follow-up to ${b(top.t.name)} now?`,
      go(`fu:${top.t.id}`, "", `Here's ${b(top.t.name)} at its automation. Click ${b("Add follow-up")} to choose who gets it and when.`, {
        label: `Open ${top.t.name}`,
        href: `/templates/${top.t.id}#automation`,
      })
    ),
    say:
      `${b(top.c.name)} needs one most: ${b(top.t.opens)} people opened ${b(top.t.name)} and nothing follows it yet.` +
      (second ? ` ${b(second.c.name)} has none either (${b(second.t.opens)} opened).` : ""),
    table: {
      title: "First emails with no follow-up",
      meta: "Active campaigns",
      noun: "emails",
      columns: ["Campaign", "Email", "Opened"],
      rows: need.map((x) => [x.c.name, x.t.name, rateCell(x.t.opens, x.t.delivered)]),
    },
    link: { label: `Open ${top.c.name}`, href: `/campaigns?c=${top.c.id}` },
  };
}

function report(page: PageRef, key: string): Answer {
  const x = page.batchId ? getBatch(page.batchId) : undefined;
  if (!x) return { say: "I can't find this batch. It may have been made in another session.", link: { label: "Open Campaigns", href: "/campaigns" } };
  const m = x.metrics;
  const base = `/batches/${x.id}/report`;
  if (!m || x.sent === 0) return { say: `${b(batchTitle(x))} hasn't sent anything yet, so there is nothing to report. Ask me again once it goes out.` };
  // The report's other questions, with this send's numbers in them.
  const more = (lead: string, ...keys: string[]) =>
    explore(
      lead,
      ...keys.flatMap((k) =>
        k === "summary"
          ? [ask(k, `Summarize ${batchTitle(x)}`)]
          : k === "meet"
            ? m.replies ? [ask(k, `Which of the ${many(m.replies, "reply", "replies")} want to meet?`)] : []
            : k === "bounces"
              ? m.bounces ? [ask(k, `Why did ${many(m.bounces, "email")} bounce?`)] : []
              : [ask(k, "How many of my contacts can't be emailed?")]
      )
    );
  if (key === "summary") {
    const so = x.status === "sending" ? ` It is still sending: ${b(x.sent)} of ${b(x.recipients)} out.` : "";
    return {
      follow: more("To look closer at this send:", "meet", "bounces"),
      say: `${b(batchTitle(x))} went to ${b(x.sent)} people and ${b(m.delivered)} got it. ${b(pct(m.opens, m.delivered)!)} opened, ${b(pct(m.clicks, m.delivered)!)} clicked and ${b(many(m.replies, "person", "people"))} replied.${so}`,
      table: {
        title: "This send",
        meta: "Delivered and bounce of sent · the rest of delivered",
        noun: "results",
        columns: ["Result", "Rate"],
        rows: [
          ["Delivered", rateCell(m.delivered, x.sent)],
          ["Opened", rateCell(m.opens, m.delivered)],
          ["Clicked", rateCell(m.clicks, m.delivered)],
          ["Replied", rateCell(m.replies, m.delivered)],
          ["Bounced", rateCell(m.bounces, x.sent)],
        ],
      },
      link: { label: "See recipients", href: `${base}?tab=recipients` },
    };
  }
  const rows = recipientRows(x);
  if (key === "meet") {
    const meet = withReplies(x, rows).filter((r) => r.reply?.intent === "meet");
    if (meet.length === 0)
      return {
        say: `No one has asked to meet yet. ${m.replies ? `${b(many(m.replies, "person", "people"))} replied in all.` : "No replies have come in."}`,
        link: { label: "See replies", href: `${base}?tab=recipients&event=replied` },
        follow: more("To see more of this send:", "summary", "bounces"),
      };
    return {
      follow: more("To see more of this send:", "summary", "bounces"),
      say: `${b(meet.length)} ${meet.length === 1 ? "person is" : "people are"} willing to meet, out of ${b(many(m.replies, "reply", "replies"))}. Reply while it's fresh.`,
      table: {
        title: `Willing to meet · ${n(meet.length)}`,
        noun: "people",
        columns: ["Name", "Company"],
        rows: meet.map((r) => [r.name, r.company]),
      },
      link: { label: `See all ${n(meet.length)}`, href: `${base}?tab=recipients&event=replied&intent=meet` },
    };
  }
  // Why did emails bounce: the report keeps no reason per address, so the honest answer is how many and where.
  if (m.bounces === 0) return { say: `None bounced: all ${b(x.sent)} sent were delivered.` };
  const doms = domainStats(rows).filter((d) => d.bounced > 0).sort((a, c) => c.bounced - a.bounced);
  const tops = doms.filter((d) => d.bounced === doms[0].bounced).slice(0, 3);
  const rt = m.bounces / x.sent;
  const level = rt >= 0.1 ? " That's at the level where sending pauses itself." : rt >= 0.05 ? " That's high: check the list before the next send." : " That's within the normal range.";
  return {
    follow: more("To keep the next send clean:", "upload.noEmail", "summary"),
    say: `${b(m.bounces)} of ${b(x.sent)} sent bounced (${b(pct(m.bounces, x.sent)!)}), spread over ${b(many(doms.length, "domain"))}; the most at ${listWords(tops.map((d) => b(d.domain)))} (${b(doms[0].bounced)}${tops.length > 1 ? " each" : ""}).${level} The report doesn't keep a reason for each address.`,
    table: {
      title: "Bounces by domain",
      meta: "Bounce of sent to that domain",
      noun: "domains",
      columns: ["Domain", "Bounced"],
      rows: doms.map((d) => [d.domain, rateCell(d.bounced, d.sends)]),
    },
    link: { label: "See who bounced", href: `${base}?tab=recipients&event=bounced` },
  };
}

function templates(key: string): Answer {
  const rows = allTemplates(campaignsNow()).filter((t) => !isArchived(t.campaignId));
  if (key === "unused") {
    const unused = rows.filter((t) => t.recipients === 0);
    if (unused.length === 0) return { say: "Every template has been sent at least once." };
    return {
      say: `${b(unused.length)} ${unused.length === 1 ? "template has" : "templates have"} never been sent: ${listWords(unused.slice(0, 3).map((t) => b(t.name)))}.`,
      table: {
        title: "Never sent",
        noun: "templates",
        columns: ["Template", "Campaign", "Status"],
        rows: unused.map((t) => [t.name, t.campaignName, t.status === "active" ? "Active" : "Inactive"]),
      },
      link: { label: `Open ${unused[0].name}`, href: `/templates/${unused[0].id}` },
      // Active ones can go out now; inactive ones need marking active in the editor first.
      follow: actions(
        "How would you like to use them?",
        ...unused
          .slice(0, 3)
          .map((t) =>
            t.status === "active"
              ? sendAgain(t, `Send ${t.name} in a new batch`)
              : editTemplate(t, `Get ${t.name} ready to send`, "It's inactive: finish it and mark it active, then it can go out in a batch.")
          )
      ),
    };
  }
  const sent = rows.filter((t) => t.delivered > 0);
  if (sent.length === 0) return { say: "No template has been sent yet, so there are no rates to compare." };
  const part = (t: (typeof rows)[number]) => (key === "opens" ? t.opens : templateReplies(t.id));
  const judged = sent.filter((t) => t.delivered >= LOW).sort((a, c) => part(c) / c.delivered - part(a) / a.delivered);
  const few = sent.filter((t) => t.delivered < LOW);
  const hi = judged[0];
  const lo = judged.at(-1);
  const word = key === "opens" ? "opened" : "replied";
  if (!hi) return { say: `Each of the ${many(sent.length, "template")} delivered fewer than ${LOW} emails, too few to compare yet.` };
  const table: AnswerTable = {
    title: key === "opens" ? "Open rate by template" : "Reply rate by template",
    meta: "Rates of delivered",
    noun: "templates",
    columns: ["Template", key === "opens" ? "Open" : "Reply", "Delivered"],
    rows: [...judged, ...few].map((t) => [t.name, rateCell(part(t), t.delivered), n(t.delivered)]),
  };
  const fewNote = few.length ? ` ${many(few.length, "template")} sent too few to judge.` : "";
  if (key === "opens")
    return {
      say: `${b(hi.name)} opens best: ${b(pct(hi.opens, hi.delivered)!)} of ${b(hi.delivered)} delivered.${lo && lo !== hi ? ` ${b(lo.name)} is lowest at ${b(pct(lo.opens, lo.delivered)!)}.` : ""}${fewNote}`,
      table,
      link: { label: `Open ${hi.name}`, href: `/templates/${hi.id}` },
      follow: hi.status === "active" ? confirm(`Want to send ${b(hi.name)} to a new batch?`, sendAgain(hi, "")) : undefined,
    };
  return {
    follow: actions(
      "How would you like to use this?",
      ...[
        hi.status === "active" && sendAgain(hi, `Send ${hi.name} to a new batch`),
        lo && lo !== hi && editTemplate(lo, `Rework ${lo.name}`, `It gets the fewest replies (${b(pct(part(lo), lo.delivered)!)}); a clear, easy ask at the end often helps.`),
      ].filter((x) => !!x)
    ),
    say: `${b(hi.name)} gets the most replies: ${b(pct(part(hi), hi.delivered)!)} of delivered ${word} (${b(part(hi))}).${lo && lo !== hi ? ` ${b(lo.name)} is lowest at ${b(pct(part(lo), lo.delivered)!)}.` : ""}${fewNote}`,
    table,
    link: { label: `Open ${hi.name}`, href: `/templates/${hi.id}` },
  };
}

/** "Find more like these": the filters the group shares and what Find companies lists for them (leads-session.ts). */
function moreLike(group: Company[], who: string): Answer {
  if (group.length === 0) return { say: "Nothing is unlocked yet, so I have nothing to compare with. Unlock a few companies first.", link: { label: "Open Find companies", href: "/companies" } };
  const f = commonFilters(group);
  if (!f) return { say: `${who} have too little in common to search on. Narrow the list with a filter and ask me again.` };
  const found = agentMatches(f, readUnlocked()).length;
  return { say: `${who} mostly share ${b(filtersSummary(f))}. I found ${b(found)} more like them that you haven't unlocked.`, card: { t: "companies", filters: f } };
}

function leads(page: PageRef, key: string): Answer {
  const rows = listed(page);
  const path = page.key === "unlocked" ? "/companies/unlocked" : "/companies";
  /** Find companies with one more filter, as an action row. */
  const narrow = (k: string, value: string, text: string, say: string, label: string) =>
    go(`find:${k}=${value}`, text, say, { label, href: withParam(path, page.search, k, value) });
  const withEmail = rows.filter((c) => c.email).length;
  const onlyEmail = (text: string) =>
    narrow("data", "email", text, `Find companies now lists only the ${b(withEmail)} with an email. Unlock the ones you want.`, "Show only those");
  if (page.key === "find") {
    if (key === "more") {
      const unlocked = readUnlocked();
      const a = moreLike(companies.filter((c) => unlocked.has(c.id)), `Your ${b(unlocked.size)} unlocked companies`);
      return rows.length
        ? { ...a, follow: explore("To explore this list further:", ask("email", `How many of the ${n(rows.length)} listed have an email?`), ask("industries", `What industries are the ${n(rows.length)} in?`)) }
        : a;
    }
    if (rows.length === 0) return { say: "Nothing is listed with these filters. Clear a filter and ask me again." };
    if (key === "email") {
      const k = withEmail;
      return {
        say: `${b(k)} of the ${b(rows.length)} companies listed have an email (${b(pct(k, rows.length)!)}). Only those can be unlocked.`,
        follow: k > 0 ? confirm(`Want to see only the ${b(k)} with an email?`, onlyEmail("")) : undefined,
      };
    }
  }
  if (page.key === "unlocked") {
    if (rows.length === 0) return { say: "You haven't unlocked any company here yet. Unlock some on Find companies and ask me again.", link: { label: "Open Find companies", href: "/companies" } };
    if (key === "more")
      return {
        ...moreLike(rows, `The ${b(rows.length)} listed`),
        follow: explore("To explore your unlocked companies further:", ask("summary", `Summarize the ${n(rows.length)} unlocked`), ask("notEmailed", `Which of the ${n(rows.length)} haven't been emailed?`)),
      };
    if (key === "notEmailed") {
      // Emailed = its address is a contact a batch has reached (contacts.ts lastSent); batches don't keep company ids.
      const reached = new Set(getContacts().filter((c) => c.lastSent).map((c) => c.email.toLowerCase()));
      const fresh = rows.filter((c) => !reached.has((c.email ?? "").toLowerCase()));
      const ids = fresh.map((c) => c.id).join(",");
      return {
        follow: fresh.length
          ? confirm(
              `Want to email the ${b(fresh.length)} in a new batch?`,
              go("unlocked:batch", "", `New batch is open with the ${b(fresh.length)} companies picked. Choose a template; nothing goes out until you review and send.`, {
                label: "Open New batch",
                href: `/batches/new?companies=${ids}`,
              })
            )
          : undefined,
        say:
          fresh.length === rows.length
            ? `None of your ${b(rows.length)} unlocked companies has been emailed yet: no batch has reached their addresses.`
            : `${b(fresh.length)} of your ${b(rows.length)} unlocked companies haven't been emailed yet.`,
        table: {
          title: `Not emailed yet · ${n(fresh.length)}`,
          noun: "companies",
          columns: ["Company", "Email"],
          rows: fresh.map((c) => [c.name, c.email ?? ""]),
        },
      };
    }
  }
  // Summaries by industry: Top industries (Find companies) and the Unlocked summary.
  const inds = tally(rows.map((c) => c.isic));
  const emailIn = (code: string) => rows.filter((c) => c.isic === code && c.email).length;
  const table: AnswerTable = {
    title: "By industry",
    meta: `${many(rows.length, "company", "companies")} listed`,
    noun: "industries",
    columns: ["Industry", "Companies", "With email"],
    rows: inds.map(([code, k]) => [isicLabel(code), n(k), n(emailIn(code))]),
  };
  const top3 = inds.slice(0, 3).map(([code, k]) => `${b(isicLabel(code))} (${b(k)})`);
  if (page.key === "find")
    return {
      say: `The ${b(rows.length)} companies listed are mostly ${listWords(top3)}.`,
      table,
      follow: actions(
        "How would you like to narrow the list?",
        ...inds
          .slice(0, 2)
          .map(([code, k]) =>
            narrow("isic", code, `Show only ${isicLabel(code)} (${n(k)})`, `Find companies now lists only ${b(isicLabel(code))}: ${b(k)} companies, ${b(emailIn(code))} with an email.`, `Show ${isicLabel(code)}`)
          ),
        ...(withEmail ? [onlyEmail(`Show only the ${n(withEmail)} with an email`)] : [])
      ),
    };
  const [topCountry] = tally(rows.map((c) => c.country));
  return {
    say: `You have ${b(rows.length)} unlocked ${rows.length === 1 ? "company" : "companies"} here, ${b(topCountry[1])} in ${b(countryLabel(topCountry[0]))}. Most are ${listWords(top3)}.`,
    table: { ...table, columns: ["Industry", "Companies"], rows: inds.map(([code, k]) => [isicLabel(code), n(k)]) },
    follow: explore(
      "To explore your unlocked companies further:",
      ask("notEmailed", `Which of the ${n(rows.length)} haven't been emailed?`),
      ask("more", `Find more companies like these ${n(rows.length)}`)
    ),
  };
}

function upload(key: string): Answer {
  const book = getContacts();
  const noEmail = ask("noEmail", `How many of the ${n(book.length)} contacts can't be emailed?`);
  const rest = (...items: FollowItem[]) => explore("To check the rest of your contacts:", ...items);
  if (key === "check") {
    const others = rest(noEmail, ask("dupes", "Are any contacts saved twice?"));
    const ids = readSessionUpload();
    if (!ids) return { say: "You haven't uploaded contacts in this session, so there is nothing to check. Upload a file here and ask me again.", follow: others };
    const set = new Set(ids);
    const fixes = checkUpload(book.filter((c) => set.has(c.id)), book);
    if (fixes.length === 0) return { say: `I checked the ${b(ids.length)} contacts from your last upload. Nothing needs fixing.`, follow: others };
    return {
      follow: others,
      say: `I checked the ${b(ids.length)} contacts from your last upload and found ${b(fixes.length)} to fix. Nothing changes until you apply them.`,
      card: { t: "clean", fixes, upload: [...ids] },
    };
  }
  if (key === "noEmail") {
    const s = safetyCounts(book);
    const why = tally(book.filter((c) => c.unreachable).map((c) => c.unreachable!));
    const label: Record<string, string> = { bad_format: "Not a usable address", no_mailbox: "Mailbox doesn't exist", low_quality: "Refused after failures", complained: "Marked as spam", bounced: "Bounced", flagged: "Flagged by you" };
    return {
      say: `Every contact has an email, but ${b(s.do_not_send)} of ${b(book.length)} can't be emailed (Do not send); they're left out when you send. Another ${b(s.caution)} are Send with caution: they still get emails but may bounce.`,
      table: { title: `Do not send · ${n(s.do_not_send)}`, noun: "reasons", columns: ["Why", "Contacts"], rows: why.map(([r, k]) => [label[r] ?? r, n(k)]) },
      // New batch on Self-upload (`?source=contacts`) leaves Do not send out by itself.
      follow: confirm(
        `Want to start a batch for the ${b(book.length - s.do_not_send)} who can be emailed?`,
        go("upload:batch", "", "New batch is open on Self-upload. Pick who gets it; Do not send contacts are left out on their own.", {
          label: "Open New batch",
          href: "/batches/new?source=contacts",
        })
      ),
    };
  }
  // Duplicates: the same address saved more than once (under different company spellings).
  const by = new Map<string, typeof book>();
  for (const c of book) by.set(c.email.toLowerCase(), [...(by.get(c.email.toLowerCase()) ?? []), c]);
  const dupes = [...by.entries()].filter(([, cs]) => cs.length > 1);
  const after = rest(noEmail, ask("check", "Check my last upload"));
  if (dupes.length === 0) return { say: `No duplicates: each of your ${b(book.length)} contacts has its own email.`, follow: after };
  const extra = dupes.reduce((k, [, cs]) => k + cs.length - 1, 0);
  return {
    follow: after,
    say: `${b(dupes.length)} ${dupes.length === 1 ? "email is" : "emails are"} saved more than once, ${b(many(extra, "extra contact"))} in all. Batches send to each address once, so no one gets the email twice.`,
    table: {
      title: `Saved more than once · ${n(dupes.length)}`,
      noun: "emails",
      columns: ["Email", "Saved as"],
      rows: dupes.map(([email, cs]) => [email, cs.map((c) => `${c.firstName} ${c.lastName}`.trim() || c.company).join(" · ")]),
    },
  };
}

/** `key` is one of the page's questions, or "<page>.<key>": another page's question that needs no context (report's
 *  bounces asks Self-upload's "can't be emailed"). */
export function answerPage(page: PageRef, key: string): Answer {
  const [other, sub] = key.split(".");
  if (sub) return answerPage({ ...page, key: other as PageKey }, sub);
  if (page.key === "overview") return overview(key);
  if (page.key === "campaigns") return campaigns(key);
  if (page.key === "report") return report(page, key);
  if (page.key === "templates") return templates(key);
  if (page.key === "upload") return upload(key);
  return leads(page, key);
}

/** The follow-ups that end an answer, minus what this chat already asked or did; none left (or none written), two of
 *  the page's questions not asked yet, as cards. */
function offered(page: PageRef, asked: string[], f?: PageFollow): PageFollow | null {
  const items = f?.items.filter((x) => !asked.includes(x.key)) ?? [];
  if (f && items.length) return { ...f, items };
  const rest = QUESTIONS[page.key].filter((q) => !asked.includes(q.key)).slice(0, 2);
  return rest.length ? explore(`To explore ${page.name} further:`, ...rest) : null;
}

/** The answer into the thread: the say line, its card (a table and/or the link, or a Leads card), then its follow-ups.
 *  `reply`: an action's answer, decided when it was offered. */
function answerInto(s: RunState, page: PageRef, key: string, reply?: Answer): RunState {
  const a = reply ?? answerPage(page, key);
  const asked = [...new Set([...(s.page?.asked ?? []), key])];
  const entries: NewEntry[] = [{ t: "say", text: a.say, rich: true }];
  if (a.card) entries.push(a.card);
  else if (a.table || a.doc || a.link) entries.push({ t: "pageCard", table: a.table, doc: a.doc, link: a.link });
  const follow = offered(page, asked, a.follow);
  if (follow) entries.push({ t: "pageFollow", ...follow });
  return push(s.page ? { ...s, page: { ...s.page, asked } } : s, ...entries);
}

/** A suggestion clicked in the dock: a new chat named after it, the user's words and the answer. */
export function startPage(page: PageRef, key: string): RunState {
  const q = QUESTIONS[page.key].find((x) => x.key === key) ?? QUESTIONS[page.key][0];
  const st: RunState = { ...freshRun(), mode: "run", startedAt: Date.now(), page: { page, title: q.text, asked: [] } };
  return answerInto(push(st, { t: "user", text: q.text }), page, q.key);
}

/** A page question picked inside a chat (the rows under "I can't answer that here yet"): asked and answered in the
 *  same chat, which keeps what was said before and becomes this page's session. `said`: typed in the user's own words. */
export function askInto(s: RunState, page: PageRef, key: string, said?: string): RunState {
  const q = QUESTIONS[page.key].find((x) => x.key === key) ?? QUESTIONS[page.key][0];
  const base = s.page ? s : { ...s, page: { page, title: q.text, asked: [] } };
  return answerInto(push(base, { t: "user", text: said ?? q.text }), page, q.key);
}

/** A follow-up clicked: its words as the user's ("Yes" for a proposal), then the answer or the action's reply. */
export function pageFollow(s: RunState, item: FollowItem): RunState {
  // An /agent job's what-next (run-model nextSteps): no page to answer about, only the action's own reply.
  if (!s.page)
    return item.reply ? push(s, { t: "user", text: item.text }, { t: "say", text: item.reply.say, rich: true }, { t: "pageCard", link: item.reply.link }) : s;
  return answerInto(push(s, { t: "user", text: item.text }), s.page.page, item.key, item.reply);
}

/**
 * The user's own words in a page session, after their bubble is in. Mock, no NLU: words close to one of the page's
 * questions get that answer; anything else one line on what it can answer, ending with the page's questions as cards.
 */
export function pageText(s: RunState, text: string): RunState {
  if (!s.page) return s;
  const page = s.page.page;
  const low = text.toLowerCase();
  const words = (t: string) => t.toLowerCase().match(/[a-z]{4,}/g) ?? [];
  const best = QUESTIONS[page.key]
    .map((q) => ({ q, hits: words(q.text).filter((w) => low.includes(w)).length }))
    .sort((a, c) => c.hits - a.hits)[0];
  if (best && best.hits >= 2) return answerInto(s, page, best.q.key);
  const follow = offered(page, s.page.asked);
  return push(
    s,
    { t: "say", text: `I can only answer from what ${page.name} shows for now, or you can start a new task to find companies or set up a campaign.`, rich: true },
    ...(follow ? [{ t: "pageFollow" as const, ...follow }] : [])
  );
}
