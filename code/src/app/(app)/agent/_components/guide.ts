"use client";

import { useEffect } from "react";
import { DOMAIN_RE, FREE_MAIL, ME, domainOf, normaliseDomain } from "@/app/(app)/settings/_components/data";
import { type InstructionsChoice, mergeWebsiteDraft, readSavedCompany, saveCompany } from "@/app/(app)/settings/_components/company-store";
import { SOCIAL_IN_MENU } from "@/components/layout/app-sidebar";
import { guideHref } from "@/components/saella/guide-hint";
import type { Company } from "@/lib/mock/companies";
import { readCreditBalance } from "@/lib/mock/credits";
import { type AgentFilters, agentMatches } from "@/lib/mock/lead-agent";
import { unlockCompanies } from "@/lib/mock/unlocks";
import { WORKSPACE } from "@/lib/mock/workspace";
import {
  type GuideLine,
  type GuideStatus,
  type NewGuideLine,
  REQUIRED_STEPS,
  STEPS,
  type SetupStep,
  type SetupStepKey,
  type WebsiteDraft,
  readSetupProgress,
  runGuideAction,
  setupActions,
  useSetupDone,
  useSetupProgress,
} from "@/lib/mock/setup-progress";
import { isQuestion } from "./brief";
import { asksForJob } from "./finished";
import { isPlainYes, isRefusal } from "./plain-yes";
import { type Entry, type RunState, push } from "./run-model";

// Getting started (PRD-03 AC-AG-HOME-06, AG-GUIDE-002; Organization AC-ORG-GS-09, BR-RULE-ORG-13, EC-ORG-10): a chat of
// its own, opened once per workspace after onboarding (welcome screen → /agent?start=1). It replaces the product tour
// and the old floating chat's guided start. The chat is computed text, kept in the setup store (setup-progress.ts `log`),
// so it outlives the page, a reload and New task, and sits in Recents to reopen. Each question is a card
// (guide-card.tsx): the greeting shows the whole route up front (the six steps, what to have ready) with Start step n /
// the checklist, then one step at a time (Step n of N with its dots, its action, Skip for now).
// - Guided: the agent offers the first step not done and not skipped. Buttons only open the step's screen or, for the
//   data step, show the companies here; nothing is created or sent from the chat (BR-RULE-ORG-13). A step's screen
//   opens with the chat in the dock beside it (AC-ORG-GS-09, guide-card useStepRoute), so the guide stays in sight.
// - A step done (proven, or ticked on the Overview checklist) → the next one comes after a short pause (AG-GUIDE-001
//   pacing), wherever the user is: the driver runs in the app shell. A step ticked by hand is never offered.
// - The checklist: one line, then quiet; no reminders (EC-ORG-10).
// - Step 1 by the website (AC-AG-HOME-02 "Paste my website", AC-ORG-W): "Use my website" asks which site (the work
//   email's domain suggested), reads it (mock: WEBSITE_DRAFT) and shows a draft of Company details with Confirm / Edit in
//   Settings. Confirm saves it without overwriting what the user wrote (company-store mergeWebsiteDraft; their
//   instructions: Add below / Replace / Keep mine, AC-ORG-W-07) and proves step 1. Nothing saves before Confirm.
// - Once the six are done (or skipped), the optional Social step is offered once with the last line, Connect pages /
//   Not now (designer 2026-12-07, beyond the PRD); it never holds up "Setup is done".

/** The id `run.view()` opens the chat with, in place of the live run (as a past chat). */
export const GUIDE_CHAT = "guide";
export const GUIDE_TITLE = "Getting started";
/** Pause before the next suggestion (AG-GUIDE-001 "idle-pause pacing"). */
const PAUSE_MS = 700;
/** The mock's search for the data step. */
const SEARCH_MS = 900;

export const GREETING = "Let's get you ready to send.";
// Not everyone has a website or a domain of their own (designer 2026-12-07): ready if they have them, not a must.
export const HAVE_READY = "If you have a website or a domain, have them handy.";
export const STOP_ANYTIME = "You can stop anytime.";
export const GUIDE_CHECKLIST = "I'll use the checklist";
export const USE_SITE = "Use my website";
export const DRAFT_CONFIRM = "Confirm";
export const DRAFT_EDIT = "Edit in Settings";
const SITE_ASK = "Which website should I read? I'll draft your company details from it.";
const SITE_FAIL = "I couldn't read that website. Add your details by hand, or try another address.";
const draftSay = (site: string) => `Here's a draft from ${site}. Nothing is saved until you confirm.`;
/** The mock's read of the website. */
const READ_MS = 1400;
export const GUIDE_SKIP = "Skip for now";
export const GUIDE_NOT_NOW = "Not now";
const CHECKLIST_SAY = "Sure. Your checklist is on Overview. Ask me anytime.";
/** The end when steps were skipped: which ones are still open, by name, so nobody has to look elsewhere to know. */
const restSay = (done: ReadonlySet<SetupStepKey>) => {
  const open = REQUIRED_STEPS.filter((s) => !done.has(s.key)).map((s) => s.label);
  // Up to three by name; more is a count (six names in a sentence is a wall, not a list).
  const what = open.length <= 3 ? `Still open: ${open.join(", ")}.` : `${open.length} steps are still open.`;
  return `That's all for now. ${what} Pick them up anytime on the Overview checklist.`;
};
// It already knows what they sell and to whom (step 1): the next thing to ask for, not the same question again.
const FINISHED_SAY = "Setup is done. Ask me anytime to find more buyers or write your next email.";

/** The workspace's targeting as Find companies filters (mock Settings › Company: Vietnam; construction and stays). */
export const DATA_FILTERS: AgentFilters = { country: "VN", isic: ["4330", "5510"], quality: ["email"] };
const DATA_SAY = "I found the companies that match your market.";
/** The website "Use my website" suggests: the work email's domain, unless it is a free-mail one. */
export const SUGGESTED_SITE = FREE_MAIL.includes(domainOf(ME.email)) ? "" : domainOf(ME.email);

/**
 * The greeting's value line (AC-ORG-GS-03): how many companies match the workspace's countries and industries, the
 * same count the data step's card shows. Null while the targeting is empty (step 1 sets it).
 */
export function matchCount(unlocked: ReadonlySet<string>, targeting: { countries: string[]; industries: string[] }) {
  if (!targeting.countries.length || !targeting.industries.length) return null;
  return agentMatches(DATA_FILTERS, unlocked).length;
}

/** The data step's ask, the same words the Overview checklist's "Show me" puts in the agent. */
const DATA_TURN = STEPS.find((s) => s.key === "data")?.prompt;

/** Where a step sits: "Step 3 of 6", or "Optional" for the Social step. */
export const stepPlace = (step: SetupStep) =>
  step.optional ? "Optional" : `Step ${REQUIRED_STEPS.indexOf(step) + 1} of ${REQUIRED_STEPS.length}`;

/** The first required step not done: where "Start step n" goes (skips are cleared when the guide starts). */
export const firstOpen = (done: ReadonlySet<SetupStepKey>) => REQUIRED_STEPS.find((s) => !done.has(s.key));
export const startLabel = (done: ReadonlySet<SetupStepKey>) => {
  const step = firstOpen(done);
  return step ? `Start step ${REQUIRED_STEPS.indexOf(step) + 1}` : "Start";
};

// ---------- what the user does in the chat ----------

/**
 * What the user typed, while guideText answers a card with it: shown as their message. A button press posts no bubble
 * of its own (designer 2026-12-07: the card already collapses to the decision, "· skipped", so a "Skip for now" bubble
 * said it twice).
 */
let typedNow: string | null = null;
const echo = (): NewGuideLine[] => (typedNow ? [{ t: "user", text: typedNow }] : []);
const postEcho = () => {
  const lines = echo();
  if (lines.length) setupActions.post(lines);
};

/** A pick on the greeting's card (or typed yes / checklist). Start step n opens that step at once: its screen with the
 *  guide in the dock, or for the data step the companies here. */
export function answerGreeting(yes: boolean, done: ReadonlySet<SetupStepKey>, go: (href: string) => void) {
  if (readSetupProgress().guide !== "offered") return;
  postEcho();
  runGuideAction(yes ? "guide:start" : "guide:checklist");
  const step = yes ? firstOpen(done) : undefined;
  if (step) doStep(step, go, false);
}

export function skipStep(key: SetupStepKey) {
  postEcho();
  runGuideAction(`guide:skip:${key}`);
}

let searching = false;
/** The data step: the user's ask (`ask`; not when Start step n already said it), then the companies for the
 *  workspace's targeting, which proves the step. */
export function showData(ask = true) {
  if (searching) return;
  searching = true;
  if (ask) postEcho();
  window.setTimeout(() => {
    searching = false;
    setupActions.post([{ t: "say", text: DATA_SAY }, { t: "data" }]);
    setupActions.dataShown();
  }, SEARCH_MS);
}

/** The step's main button: its screen, or for the data step the companies here; the email is written here too. */
export function doStep(step: SetupStep, go: (href: string) => void, ask = true) {
  // Step 1 (and 2–3 with it) is /setup now, not Settings › Company.
  if (step.key === "company") go("/setup");
  else if (step.key === "template") writeEmail(ask);
  else if (step.key === "domain") showRecords(ask);
  else if (step.key === "send") prepareSend(ask);
  else if (step.href) go(guideHref(step.key, step.href));
  else showData(ask);
}

// ---------- from /setup into the chat ----------

/** After the arrival (the "You're all set" screen and the route change). */
const HANDOFF_START_MS = 1900;
/** Between lines: time to read one before the next (designer 2026-12-07: too fast for a newcomer). */
const HANDOFF_GAP_MS = 1600;

/**
 * /setup finished: the chat opens on what the agent did, one line at a time, then step 4's card. `said` is set to the
 * next step so the guide driver doesn't post its card early; the last beat posts it.
 */
export function handOffFromSetup(campaign: string, created: boolean) {
  // A clean chat that starts with what /setup did; the workspace counts as new (the mock's sent batches don't count as
  // done), and `said` holds the next step back so the driver doesn't post its card early.
  setupActions.restartGuide();
  setupActions.said("template");
  const beats: NewGuideLine[][] = [
    [{ t: "say", text: "I saved your company details. These companies match your market:" }],
    [{ t: "data" }],
    [{ t: "say", text: `${created ? `I created your campaign "${campaign}".` : `Your campaign "${campaign}" is ready.`} You can rename it anytime. Next: your first email.` }],
    [{ t: "step", key: "template" }],
  ];
  beats.forEach((lines, i) => window.setTimeout(() => setupActions.post(lines), HANDOFF_START_MS + i * HANDOFF_GAP_MS));
}

// ---------- step 4 in the chat ----------

/** The first email the agent writes for the workspace (mock; live: the agent's writer with the company details).
 *  {{company_name}} is the recipient's company; the workspace's own name is written out (PATTERNS 9.27). */
export const FIRST_EMAIL = {
  subject: "Wall tiles for {{company_name}}",
  body: [
    "Hi {{recipient_first_name}},",
    `I'm {{sender_name}} from ${WORKSPACE.company}, a tile workshop in Bat Trang. We make glazed wall and floor tiles for hotels and resorts, with matching bathroom pieces.`,
    "Our Song Hong range comes in eight glazes and starts at 280,000 VND per m². If {{company_name}} has a renovation coming up, I can send you samples at no cost.",
    `{{sender_name}}\n${WORKSPACE.company}`,
  ].join("\n\n"),
};
const WRITE_MS = 1400;

/** "Write it for me" on step 4: the agent writes the first email right here (designer 2026-12-07: the agent does the
 *  step in the chat, no jump to Templates beside it). The user uses it, or opens it to read it in full. */
export function writeEmail(ask = true) {
  if (readSetupProgress().log.some((l) => l.t === "email")) return;
  if (ask) postEcho();
  setupActions.post([{ t: "say", text: "Writing your first email from your company details…" }]);
  window.setTimeout(() => {
    setupActions.post([{ t: "say", text: "Here's your first email. Check it, then use it: it goes to the companies that match." }, { t: "email" }]);
  }, WRITE_MS);
}

/** "Use this email": step 4 done (mock: kept as the campaign's template). */
export function keepFirstEmail() {
  setupActions.mark(["template"], true);
}

// ---------- steps 5 and 6 in the chat ----------

/**
 * Mock: where the workspace domain's DNS is run, as read from its nameservers (PRD-02 AC-EC-DV-01; the same mock as
 * Settings › Domain, domain-screen.tsx). Null: the nameservers couldn't be read. Only the name is used: the walk-through
 * stays generic, true for any DNS host (no menu names, links or screenshots of a real one). Live: the live app's
 * /api/email/domains/[id]/dns-provider.
 */
export const dnsHostOf = (domain: string) => (domain.endsWith(".vn") ? "PA Vietnam" : domain.endsWith(".com") ? "Cloudflare" : null);

/**
 * Step 5 here, path "I'll do it myself": the agent walks the user through the records one at a time, in the chat (no
 * jump to Settings › Domain): where to log in first, then each record with what to pick and paste, then Check. Again
 * after Send to my IT: a new walk-through card, resumed where the user was (setup-progress `dnsAt`).
 */
export function showRecords(ask = true) {
  const last = readSetupProgress().log.findLast((l) => l.t === "dns");
  if (last?.t === "dns" && last.via !== "it") return;
  if (ask) postEcho();
  const text =
    readSetupProgress().dnsAt >= 0
      ? "Let's carry on where you left off."
      : "Let's add them together, one at a time.";
  setupActions.post([{ t: "say", text }, { t: "dns", via: "self" }]);
}

/** Path "Send to my IT" (the dialog's Send, from the step card or the walk-through): a card to check once they're done. */
export function sentToIt(to: string) {
  setupActions.post([{ t: "say", text: `Sent to ${to}. When they've added the records, check them here.` }, { t: "dns", via: "it", to }]);
}

/** The walk-through moves to `at` (-1 where to log in, a record, or the count: all added). */
export function dnsGoTo(at: number) {
  setupActions.setDnsAt(at);
}

/** Check found the records (mock: always on the first check): step 5 done. */
export function domainVerified() {
  setupActions.mark(["domain"], true);
}

/** No domain of their own: step 5 is sending from Saella's shared address (PRD AC-EC-I-01..03), no DNS. */
export function sendFromShared(address: string, cap: string) {
  setupActions.mark(["domain"], true);
  setupActions.post([{ t: "say", text: `You'll send from ${address}, up to ${cap} emails a month. Add your own domain anytime in Settings.` }]);
}

/** "I have a domain" on the no-domain card: back to the usual step 5 with DNS. */
export function haveDomain() {
  setupActions.setOwnDomain(true);
}

/** Step 6 here: the agent lines up the first send; the user sends it (never the agent alone). */
export function prepareSend(ask = true) {
  if (readSetupProgress().log.some((l) => l.t === "batch")) return;
  if (ask) postEcho();
  setupActions.post([{ t: "say", text: "Your first send is ready. Check who it goes to, then send it." }, { t: "batch" }]);
}

/** Send on the first send: unlocks the companies it goes to, at the cost the card names (all or nothing), then step 6 is
 *  done (mock: the batch goes out). */
export function sendFirst(to: Company[]) {
  if (!readSetupProgress().marked.includes("send") && unlockCompanies(to, readCreditBalance())) setupActions.mark(["send"], true);
}

// ---------- step 1 by the website ----------

/** "Use my website" on step 1: the agent asks which site. */
export function askWebsite() {
  const w = readSetupProgress().website;
  if (w?.status === "asking" || w?.status === "reading") return;
  setupActions.post([...echo(), { t: "say", text: SITE_ASK }, { t: "site" }]);
  setupActions.setWebsite({ site: "", status: "asking" });
}

/** The site to read: an error for the field, or null once the agent reads it (then its draft, or that it failed). */
export function readSite(raw: string): string | null {
  const site = normaliseDomain(raw);
  if (!site) return "Enter your website.";
  if (!DOMAIN_RE.test(site)) return "That doesn't look like a website. Try yourcompany.com.";
  if (readSetupProgress().website?.status !== "asking") return null;
  // A typed sentence ("my website is …") shows as it was typed.
  setupActions.post([{ t: "user", text: typedNow ?? site }]);
  setupActions.setWebsite({ site, status: "reading" });
  window.setTimeout(() => {
    // Mock: a .invalid address can't be reached (AC-ORG-W-03: the manual way back, not a dead end).
    if (site.endsWith(".invalid")) {
      setupActions.post([{ t: "say", text: SITE_FAIL }, { t: "step", key: "company" }]);
      setupActions.setWebsite({ site, status: "failed" });
    } else {
      setupActions.post([{ t: "say", text: draftSay(site) }, { t: "draft", site }]);
      setupActions.setWebsite({ site, status: "draft" });
    }
  }, READ_MS);
  return null;
}

/** Confirm on the draft: saved over the Company details without overwriting the user's, step 1 proven. */
export function confirmDraft(choice: InstructionsChoice) {
  const w = readSetupProgress().website;
  if (w?.status !== "draft") return;
  saveCompany(mergeWebsiteDraft(readSavedCompany(), choice));
  postEcho();
  setupActions.setWebsite({ ...w, status: "saved" });
  setupActions.companySaved();
}

/** Edit in Settings: Settings › Company with the draft in its fields (marked Drafted, not saved), the guide beside. */
export function editDraft(go: (href: string) => void) {
  const w = readSetupProgress().website;
  if (w?.status !== "draft") return;
  postEcho();
  setupActions.setWebsite({ ...w, status: "edit" });
  go("/settings/workspace?draft=website");
}

/** The step card still waiting for the user, if any. */
function liveStep(done: ReadonlySet<SetupStepKey>): SetupStep | undefined {
  const s = readSetupProgress();
  if (s.guide !== "guided" && s.guide !== "finished") return undefined;
  const last = s.log.findLast((l) => l.t === "step");
  const step = last?.t === "step" ? STEPS.find((x) => x.key === last.key) : undefined;
  return step && !done.has(step.key) && !s.skipped.includes(step.key) ? step : undefined;
}

/** A card is waiting: the composer says any other answer works. */
export function guideAsks(done: ReadonlySet<SetupStepKey>) {
  const w = readSetupProgress().website?.status;
  return readSetupProgress().guide === "offered" || w === "asking" || w === "draft" || Boolean(liveStep(done));
}

/**
 * Words typed in the Getting started chat: an answer to the card waiting (yes / checklist, go / skip, a website). While
 * a card waits, anything else gets a short line here and the guide stays open (2026-12-16: "not yet" left it and started
 * a sales job). Only a task the agent does ("Find hotels in Hue") isn't handled here (false): the caller starts it.
 */
export function guideText(text: string, done: ReadonlySet<SetupStepKey>, go: (href: string) => void): boolean {
  typedNow = text.trim();
  try {
    return answerTyped(text, done, go);
  } finally {
    typedNow = null;
  }
}

/** The address in a sentence ("my website is tiles.vn"). */
const siteIn = (text: string) => text.match(/(?:https?:\/\/)?(?:[a-z0-9-]+\.)+[a-z]{2,}(?![a-z0-9@])/i)?.[0] ?? null;
/** The agent's line under what the user typed; the card waiting stays. */
const stay = (text: string) => {
  setupActions.post([...echo(), { t: "say", text }]);
  return true;
};

function answerTyped(text: string, done: ReadonlySet<SetupStepKey>, go: (href: string) => void): boolean {
  const low = text.trim().toLowerCase();
  const { guide, website } = readSetupProgress();
  const w = website?.status;
  const step = liveStep(done);
  const offered = guide === "offered";
  // A task of its own, not a word about the user ("my website is…", "I have a small shop", "not yet").
  if (asksForJob(text)) return false;
  const waits = offered || w === "asking" || w === "reading" || w === "draft" || !!step;
  // Between two cards the next one is a moment away; with no step left the words are for the agent.
  if (!waits) return guide === "guided" && REQUIRED_STEPS.some((x) => !done.has(x.key) && !readSetupProgress().skipped.includes(x.key)) ? stay("One moment, your next step is coming.") : false;
  if (w === "reading") return stay("I'm reading your website now. One moment.");
  // A website said at any point of step 1 is read right away.
  const site = text.includes("@") ? null : siteIn(text);
  if (site && w !== "draft" && !done.has("company")) {
    if (offered) {
      runGuideAction("guide:start");
      setupActions.said("company");
    }
    setupActions.setWebsite({ site: "", status: "asking" });
    return readSite(site) === null;
  }
  if (offered) {
    const yes = isPlainYes(text, "start", startLabel(done)) || /^(?:guide|show)(?: me)?$/.test(low);
    if (!yes && !/checklist|^(?:no|no thanks|later|not now)[.!]?$/.test(low)) return stay(`${isQuestion(text) ? "I can't answer that here yet. " : "No rush. "}Press ${startLabel(done)} when you're ready, or take the checklist.`);
    answerGreeting(yes, done, go);
    return true;
  }
  // The website asked for, or the draft (confirm / edit).
  if (w === "asking") return stay(isRefusal(text) ? "No rush. Paste your website when you're ready, like yourcompany.com." : "That doesn't look like a website. Try yourcompany.com.");
  if (w === "draft") {
    if (isPlainYes(text, "save", DRAFT_CONFIRM)) confirmDraft("keep");
    else if (/^edit\b/.test(low)) editDraft(go);
    else return stay(`Nothing is saved yet. Press ${DRAFT_EDIT} to change it, or ${DRAFT_CONFIRM} when it looks right.`);
    return true;
  }
  if (!step) return false;
  if (/^(?:skip|skip it|skip for now|later|not now)[.!]?$/.test(low)) skipStep(step.key);
  else if (isPlainYes(text, "start", step.cta) || /^show(?: me)?$/.test(low)) doStep(step, go);
  else return stay(`${isQuestion(text) ? "I can't answer that here yet." : "No rush."} This step is here when you're ready, or press ${GUIDE_SKIP}.`);
  return true;
}

// ---------- the driver ----------

/**
 * Says the next thing in the chat when the progress calls for it (mounted once, in AgentRunProvider): the greeting once
 * offered, the checklist line, the next step, the end. Each is said once (`said`), so a reload repeats nothing.
 */
export function useGuideDriver() {
  const progress = useSetupProgress();
  const { done } = useSetupDone();
  useEffect(() => {
    const { guide, said, skipped } = progress;
    let next: { key: string; lines: NewGuideLine[]; finish?: boolean } | null = null;
    if (guide === "offered" && said !== "greeting") {
      next = { key: "greeting", lines: [{ t: "say", text: GREETING }, { t: "ask" }] };
    } else if (guide === "dismissed" && said !== "checklist") {
      next = { key: "checklist", lines: [{ t: "say", text: CHECKLIST_SAY }] };
    } else if (guide === "guided") {
      const step = REQUIRED_STEPS.find((s) => !done.has(s.key) && !skipped.includes(s.key));
      // The optional step comes once, with whichever closing line comes first.
      const social: NewGuideLine[] =
        SOCIAL_IN_MENU && !done.has("social") && !progress.log.some((l) => l.t === "step" && l.key === "social")
          ? [{ t: "step", key: "social" }]
          : [];
      // Start step n on the data step is already showing the companies: no card to offer for it.
      if (step) {
        if (said !== step.key && !(step.key === "data" && searching)) next = { key: step.key, lines: [{ t: "step", key: step.key }] };
      } else if (REQUIRED_STEPS.every((s) => done.has(s.key))) {
        next = { key: "finished", lines: [{ t: "say", text: FINISHED_SAY }, ...social], finish: true };
      } else if (said !== "rest") {
        next = { key: "rest", lines: [{ t: "say", text: restSay(done) }, ...social] };
      }
    }
    if (!next) return;
    const say = next;
    const timer = window.setTimeout(
      () => {
        if (readSetupProgress().said === say.key || (say.key === "data" && searching)) return;
        setupActions.post(say.lines, say.key);
        if (say.finish) setupActions.setGuide("finished");
      },
      say.key === "greeting" ? 0 : PAUSE_MS
    );
    return () => window.clearTimeout(timer);
  }, [progress, done]);
}

// ---------- the chat as a thread ----------

/** The stored lines as thread entries (thread-view.tsx draws them): each card's outcome from the progress now. */
export function guideFeed(
  log: readonly GuideLine[],
  guide: GuideStatus,
  done: ReadonlySet<SetupStepKey>,
  skipped: readonly SetupStepKey[],
  website: WebsiteDraft | null
): Entry[] {
  const lastCard = log.findLast((l) => ["ask", "step", "site", "draft", "email", "dns", "batch"].includes(l.t))?.id;
  const lastSite = log.findLast((l) => l.t === "site")?.id;
  const lastDraft = log.findLast((l) => l.t === "draft")?.id;
  return log.map((l): Entry => {
    const base = { id: l.id, at: l.at };
    if (l.t === "say") return { ...base, t: "say", text: l.text };
    if (l.t === "user") return { ...base, t: "picked", text: l.text };
    // The data step's result is a compact row that opens the list in the result modal, not a table in the bubble (a
    // table squeezed into the dock, designer 2026-12-07).
    if (l.t === "data") return { ...base, t: "guide", kind: "matches" };
    if (l.t === "email" || l.t === "dns" || l.t === "batch") {
      const key = l.t === "email" ? "template" : l.t === "dns" ? "domain" : "send";
      // Done: the last card of its kind says so; an earlier one (step 5 by the other path) stays as it was left.
      const last = log.findLast((x) => x.t === l.t)?.id === l.id;
      const outcome = done.has(key) ? (last ? "saved" : "answered") : l.id === lastCard ? undefined : "answered";
      const path = l.t === "dns" ? { via: l.via ?? "self", to: l.to } : {};
      return { ...base, t: "guide", kind: l.t, ...path, outcome, live: !outcome };
    }
    if (l.t === "ask") {
      const outcome = guide === "offered" ? undefined : guide === "dismissed" ? "checklist" : "yes";
      return { ...base, t: "guide", outcome, live: !outcome };
    }
    if (l.t === "site") {
      const live = website?.status === "asking" && l.id === lastSite;
      return { ...base, t: "guide", kind: "site", outcome: live ? undefined : "answered", live };
    }
    if (l.t === "draft") {
      const now = l.id === lastDraft ? website?.status : undefined;
      const outcome = now === "draft" ? undefined : now === "saved" ? "saved" : now === "edit" ? "edit" : "answered";
      return { ...base, t: "guide", kind: "draft", site: l.site, outcome, live: !outcome };
    }
    // A step card the user left for its website path: "Use my website" asked right after it.
    const left = log.find((x) => x.id > l.id && (x.t === "step" || x.t === "site"))?.t === "site";
    // Step 4 answered by the agent writing the email under it: the card folds, the email card carries on.
    const inChat = { template: "email", domain: "dns", send: "batch" } as Partial<Record<SetupStepKey, string>>;
    const answer = inChat[l.key] ? log.find((x) => x.id > l.id && x.t === inChat[l.key]) : undefined;
    const wrote = !!answer;
    // Step 5: which path the user took from the card (the first records card after it).
    const via = answer?.t === "dns" ? (answer.via ?? "self") : undefined;
    const outcome = done.has(l.key)
      ? "done"
      : wrote
        ? "written"
      : skipped.includes(l.key)
        ? "skipped"
        : left
          ? "website"
          : (guide !== "guided" && guide !== "finished") || l.id !== lastCard
            ? "open"
            : undefined;
    return { ...base, t: "guide", step: l.key, via, outcome, live: !outcome };
  });
}

/**
 * The data step's ask sent in any chat (the Overview checklist's "Show me" fills it in the dock): the companies for the
 * workspace's targeting, never an outreach job. Null for any other words.
 */
export function dataAnswer(s: RunState, text: string): RunState | null {
  if (!DATA_TURN || text.trim() !== DATA_TURN) return null;
  return push({ ...s, mode: "run" }, { t: "user", text }, { t: "say", text: DATA_SAY }, { t: "companies", filters: DATA_FILTERS });
}
