"use client";

import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { LetterEditor } from "@/app/(app)/templates/_components/editor/letter-editor";
import { Label } from "@/components/ui/label";
import { guideHref } from "@/components/saella/guide-hint";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ArrowRightIcon,
  AtSignIcon,
  CheckIcon,
  ChevronLeftIcon,
  ChevronRightIcon,
  CircleDashedIcon,
  InfoIcon,
  GlobeIcon,
  SendIcon,
  SkipForwardIcon,
  SparklesIcon,
  SquarePenIcon,
} from "lucide-react";
import { useSavedCompany } from "@/app/(app)/settings/_components/company-store";
import { type DomainRecord, WEBSITE_DRAFT } from "@/app/(app)/settings/_components/data";
import { CopyButton } from "@/components/saella/copy-button";
import { Hint } from "@/components/saella/hint";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Field, FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { requestLeave } from "@/lib/leave-guard";
import { openAgentDock } from "@/lib/mock/agent-status";
import { isicLabel } from "@/lib/mock/companies";
import { SHARED_MONTHLY_CAP, countryLabel } from "@/lib/mock/constants";
import { agentMatches, filtersSummary, findCompaniesHref } from "@/lib/mock/lead-agent";
import {
  REQUIRED_STEPS,
  STEPS,
  type SetupStep,
  type SetupStepKey,
  setupActions,
  useSetupDone,
  useSetupProgress,
} from "@/lib/mock/setup-progress";
import { UNLOCK_COST, useUnlocks } from "@/lib/mock/unlocks";
import { newDomainRecords } from "@/app/(app)/settings/_components/data";
import { WORKSPACE } from "@/lib/mock/workspace";
import { Spinner } from "@/components/ui/spinner";
import { senders } from "@/lib/mock/workspace";
import { cn } from "@/lib/utils";
import { useAgentRun } from "./agent-run-provider";
import { DecidedBox, OkCard, ShortOfCredits } from "./gate-card";
import { CompanyRows, PageLink } from "./leads-cards";
import { DOC_TABLE_FRAME, ModalPage } from "./modal-page";
import { RESULT_MODAL } from "./result-modal";
import {
  DATA_FILTERS,
  DRAFT_CONFIRM,
  DRAFT_EDIT,
  FIRST_EMAIL,
  GUIDE_CHAT,
  GUIDE_CHECKLIST,
  GUIDE_NOT_NOW,
  GUIDE_SKIP,
  HAVE_READY,
  STOP_ANYTIME,
  SUGGESTED_SITE,
  answerGreeting,
  confirmDraft,
  dnsGoTo,
  dnsHostOf,
  domainVerified,
  haveDomain,
  sendFromShared,
  editDraft,
  keepFirstEmail,
  prepareSend,
  sendFirst,
  sentToIt,
  showRecords,
  matchCount,
  readSite,
  showData,
  skipStep,
  writeEmail,
  startLabel,
  stepPlace,
} from "./guide";
import type { Entry } from "./run-model";
import { SendToItDialog } from "./send-to-it-dialog";

const n = (v: number) => v.toLocaleString("en-US");
/** The first send's size, as the live app advises ("a first batch of about 50 recipients"). */
const FIRST_BATCH = 50;
/** Step 6's name and line in the chat follow the real audience: never "50" when fewer companies match. */
const sendCopy = (k: number) =>
  k >= FIRST_BATCH
    ? { label: `Send your first ${FIRST_BATCH}`, desc: `${FIRST_BATCH} of your matches, to start.` }
    : { label: "Send your first emails", desc: `To your ${n(k)} ${k === 1 ? "match" : "matches"}.` };
/** The workspace can already send from Saella's shared domain (PRD AC-EC-I, AC-ONB-P-05; mock sender s0). */
/** Saella's shared address for this workspace (PRD AC-EC-I-01..03), when it is ready to send. */
const SHARED = senders.find((s) => s.shared && s.status === "confirmed");
const SHARED_SENDER = !!SHARED;

/**
 * A step's screen, opened with the Getting started chat in the dock beside it (PRD AC-ORG-GS-09): the guide stays in
 * sight while the user works on the page, and its next card comes there. On /agent the chat is the page itself.
 * `here`: the step's own screen is open, so its button would only reload it.
 */
export function useStepRoute() {
  const run = useAgentRun();
  const router = useRouter();
  const pathname = usePathname();
  const keep = () => {
    if (run.viewing !== GUIDE_CHAT) run.view(GUIDE_CHAT);
    openAgentDock();
  };
  return {
    keep,
    go: (href: string) => {
      keep();
      if (requestLeave(href)) router.push(href);
    },
    here: (step: SetupStep) => !!step.href && (pathname === step.href || pathname.startsWith(`${step.href}/`)),
    /** Overview shows the same steps as its checklist: the guide doesn't repeat them there. */
    onChecklist: pathname === "/overview",
  };
}

/**
 * A question of the Getting started chat as a card (AG-GUIDE-002, guide.ts), in the agent's bubble as the outreach
 * flow's cards (gate-card OkCard).
 * - The greeting: how many companies match first (AC-ORG-GS-03), then the whole route (the six steps in order, done
 *   ones ticked; what to have ready; stop anytime), then Start step n (solid) · I'll use the checklist. Answered, the
 *   buttons go (the user's bubble says the pick) and the route stays.
 * - A step: Step n of 6 with a dot per step (done ones filled), its name and one line, its action solid (opens its
 *   screen with the guide in the dock; none while that screen is open), Skip for now outline. Step 1 adds Use my
 *   website (the agent drafts it); step 5 offers its two paths, I'll do it myself (the walk-through, DnsGuideCard) or
 *   Send to my IT (then DnsCheckCard) and, while the shared sender exists, that sending can go on meanwhile. The optional Social step: Optional, Not now. Answered, a step collapses to its box: done, skipped,
 *   from the website, or still open on the checklist.
 * - Step 1 by the website: which site (the work email's domain filled in), then the draft with Confirm / Edit in
 *   Settings; answered, the draft collapses to its box.
 */
export function GuideCard({ e }: { e: Extract<Entry, { t: "guide" }> }) {
  const { done } = useSetupDone();
  const { ownDomain } = useSetupProgress();
  const route = useStepRoute();
  const { unlocked } = useUnlocks();
  /** Step 6 goes to the companies that match, at most a first batch (live app: "about 50"). */
  const firstBatch = Math.min(agentMatches(DATA_FILTERS, unlocked).length, FIRST_BATCH);
  if (e.kind === "matches") return <MatchesRow />;
  if (e.kind === "email") {
    if (e.outcome === "saved") return <SavedEmail />;
    return e.live ? <EmailCard /> : null;
  }
  if (e.kind === "dns") {
    if (e.outcome === "saved") return <DecidedBox icon={CheckIcon} title={WORKSPACE.domain} meta="verified" />;
    // Left for the other path (or a later step): what this card got to, nothing more.
    if (e.outcome)
      return e.via === "it" ? (
        <DecidedBox icon={SendIcon} title="DNS records" meta={`sent to ${e.to}`} muted />
      ) : (
        <DecidedBox icon={CircleDashedIcon} title="DNS records" meta="not checked yet" muted />
      );
    if (!e.live) return null;
    return e.via === "it" ? <DnsCheckCard /> : <DnsGuideCard />;
  }
  if (e.kind === "batch") {
    if (e.outcome === "saved") return <DecidedBox icon={CheckIcon} title="First send" meta="sent" />;
    return e.live ? <SendCard /> : null;
  }
  if (e.kind === "site") return e.live ? <SiteCard /> : null;
  if (e.kind === "draft") {
    if (e.outcome === "saved") return <DecidedBox icon={CheckIcon} title="Company details" meta="saved" />;
    if (e.outcome === "edit") return <DecidedBox icon={SquarePenIcon} title="Company details" meta="opened in Settings" muted />;
    return e.live ? <DraftCard go={route.go} /> : null;
  }
  if (!e.step) return <RouteCard live={!!e.live} done={done} go={route.go} />;
  const base = STEPS.find((s) => s.key === e.step);
  // Step 6 is named after the real audience everywhere in the chat, folded boxes included.
  const step = base?.key === "send" ? { ...base, ...sendCopy(firstBatch) } : base;
  if (!step) return null;
  if (e.outcome === "done") return <DecidedBox icon={CheckIcon} title={step.label} meta="done" />;
  if (e.outcome === "written")
    return (
      <DecidedBox
        // Step 5 is the user's work (or IT's), not the agent's writing: no sparkles there.
        icon={step.key === "domain" ? (e.via === "it" ? SendIcon : CircleDashedIcon) : SparklesIcon}
        title={step.label}
        meta={
          step.key === "template"
            ? "written by Saella"
            : step.key === "domain"
              ? e.via === "it"
                ? "sent to your IT"
                : "adding the records"
              : "ready below"
        }
        muted
      />
    );
  if (e.outcome === "skipped") return <DecidedBox icon={SkipForwardIcon} title={step.label} meta={step.optional ? "not now" : "skipped"} muted />;
  if (e.outcome === "website") return <DecidedBox icon={GlobeIcon} title={step.label} meta="from your website" muted />;
  if (e.outcome) return <DecidedBox icon={CircleDashedIcon} title={step.label} meta="on the checklist" muted />;
  // On Overview the checklist is right there: the waiting step is one quiet line, not a second copy of the step
  // (designer 2026-12-07). Leaving Overview brings the card back.
  if (route.onChecklist) {
    const doneCount = REQUIRED_STEPS.filter((s) => done.has(s.key)).length;
    return (
      <p className="text-[15px] text-muted-foreground tabular-nums">
        Your checklist is on this page · {doneCount} of {REQUIRED_STEPS.length} done.
      </p>
    );
  }
  // The optional Social step after the six: set apart from the closing line as its own framed box (icon, name with an
  // "Optional" tag, one line), an outline button and Not now as a link, so it never reads as a required step
  // (designer 2026-12-07, "phân cấp").
  if (step.optional && step.href)
    return (
      <div className="flex flex-col gap-3 rounded-xl border bg-background p-4">
        <div className="flex items-start gap-3">
          <span aria-hidden className="flex size-8 shrink-0 items-center justify-center rounded-full border text-muted-foreground">
            <AtSignIcon className="size-4" />
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-0.5">
            <span className="flex flex-wrap items-center gap-2 font-medium">
              {step.label}
              <Badge variant="secondary">Optional</Badge>
            </span>
            <span className="text-sm text-muted-foreground">{step.desc}</span>
          </div>
        </div>
        <div role="group" aria-label={step.label} className="flex items-center gap-4 pl-11">
          {!route.here(step) && (
            <Button size="sm" variant="outline" asChild>
              <Link href={guideHref(step.key, step.href)} onClick={route.keep}>
                {step.cta}
              </Link>
            </Button>
          )}
          <Button
            variant="link"
            className="-mx-1 h-auto rounded-sm px-1 py-0.5 text-sm font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
            onClick={() => skipStep(step.key)}
          >
            {GUIDE_NOT_NOW}
          </Button>
        </div>
      </div>
    );
  // No website or domain of their own (free email, "I don't have a website"): step 5 is the shared address, no DNS
  // (designer 2026-12-07: onboarding fits every user). "I have a domain" goes back to the usual card.
  if (step.key === "domain" && ownDomain === false && SHARED) {
    return (
      <StepFrame
        label={step.label}
        place={stepPlace(step)}
        dots={<StepDots current={step.key} done={done} />}
        title="Your sending address"
        actions={
          <>
            <Button size="sm" onClick={() => sendFromShared(SHARED.email, n(SHARED_MONTHLY_CAP))}>
              Use this address
            </Button>
            <Button size="sm" variant="outline" onClick={haveDomain}>
              I have a domain
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          No domain needed. You send from <span className="font-medium text-foreground">{SHARED.email}</span>, up to {n(SHARED_MONTHLY_CAP)} emails a month.
        </p>
      </StepFrame>
    );
  }
  return (
    <StepFrame
      label={step.label}
      place={stepPlace(step)}
      dots={!step.optional && <StepDots current={step.key} done={done} />}
      title={step.key === "send" ? sendCopy(firstBatch).label : step.label}
      skip={
        <Button size="sm" variant="ghost" className="ml-auto text-muted-foreground" onClick={() => skipStep(step.key)}>
          {step.optional ? GUIDE_NOT_NOW : GUIDE_SKIP}
        </Button>
      }
      actions={
        <>
          {/* Steps 4–6 are done here, in the chat, no jump to their screens (designer 2026-12-07). Step 5 has two paths:
              the user adds the records, walked through one at a time (solid), or sends them to IT (outline). */}
          {step.key === "template" || step.key === "domain" || step.key === "send" ? (
            <Button size="sm" onClick={() => (step.key === "template" ? writeEmail(false) : step.key === "domain" ? showRecords(false) : prepareSend(false))}>
              {step.key === "template" ? "Write it for me" : step.key === "domain" ? "I'll do it myself" : "Get it ready"}
            </Button>
          ) : step.key === "company" ? (
            // Step 1 lives in /setup now (one question per screen, the agent drafts it from the website): the chat sends
            // there instead of asking again here (designer 2026-12-07).
            <Button size="sm" asChild>
              <Link href="/setup">Set up with Saella</Link>
            </Button>
          ) : (
            !route.here(step) &&
            (step.href ? (
              <Button size="sm" asChild>
                <Link href={guideHref(step.key, step.href)} onClick={route.keep}>
                  {step.cta}
                </Link>
              </Button>
            ) : (
              <Button size="sm" onClick={() => showData()}>
                {step.cta}
              </Button>
            ))
          )}
          {step.key === "domain" && <SendToItDialog onSent={sentToIt} />}
        </>
      }
    >
      {/* Step 5 says why in plain words, not what DNS is (designer 2026-12-07: for a non-technical user). */}
      <p className="text-sm text-muted-foreground">
        {step.key === "domain" ? "This helps your emails reach inboxes, not spam." : step.key === "send" ? sendCopy(firstBatch).desc : step.desc}
        {step.key === "domain" && SHARED_SENDER && ` Meanwhile, you can send from Saella's shared address, up to ${n(SHARED_MONTHLY_CAP)} emails a month.`}
      </p>
    </StepFrame>
  );
}

/**
 * A setup step as its own white card inside the agent's bubble (designer 2026-12-07: "clean, clear hierarchy"): the
 * agent's words stay in the bubble above; the card has where it stands (Step n of 6 left, dots right), the step's name,
 * one muted line, then its buttons (the main one solid), Skip for now pushed right as a quiet ghost.
 */
function StepFrame({
  label,
  place,
  dots,
  title,
  actions,
  skip,
  children,
}: {
  label: string;
  place: React.ReactNode;
  dots?: React.ReactNode;
  title: React.ReactNode;
  actions: React.ReactNode;
  skip?: React.ReactNode;
  children?: React.ReactNode;
}) {
  return (
    <section role="group" aria-label={label} className="flex flex-col gap-4 rounded-xl border bg-background p-4">
      <div className="flex items-center justify-between gap-3 text-sm text-subtle-foreground tabular-nums">
        <span>{place}</span>
        {dots}
      </div>
      <div className="flex flex-col gap-1">
        <h3 className="text-base font-semibold text-pretty">{title}</h3>
        {children}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {actions}
        {skip}
      </div>
    </section>
  );
}

/** The companies behind the greeting's count, in full, in the agent's result modal: the same filters, the same masked
 *  emails as the data step's card, and Find companies for more. × or Esc closes it. */
function MatchesModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { unlocked } = useUnlocks();
  const found = agentMatches(DATA_FILTERS, unlocked);
  // No DialogTrigger here, so keep what had focus ("See them") and give it back on close.
  const returnTo = useRef<HTMLElement | null>(null);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        tabIndex={-1}
        // The page takes focus, not × (its "Close · Esc" tooltip would open and eat the first Esc), as in result-modal.
        onOpenAutoFocus={(e) => {
          returnTo.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        onCloseAutoFocus={(e) => {
          e.preventDefault();
          if (returnTo.current?.isConnected) returnTo.current.focus();
        }}
        className={RESULT_MODAL}
      >
        <ModalPage
          pill="Matching companies"
          title={`${n(found.length)} ${found.length === 1 ? "company matches" : "companies match"} your market`}
          description={filtersSummary(DATA_FILTERS)}
        >
          <div className="flex flex-col gap-4">
            <div className={DOC_TABLE_FRAME}>
              <CompanyRows rows={found} open={false} />
            </div>
            <div className="flex justify-end">
              <PageLink href={findCompaniesHref(DATA_FILTERS)}>Open in Find companies</PageLink>
            </div>
          </div>
        </ModalPage>
      </DialogContent>
    </Dialog>
  );
}

/** What the match was made on, one chip each: industries, the country, the email filter. Never cut off. */
const MATCH_CRITERIA = [
  ...DATA_FILTERS.isic.map(isicLabel),
  ...(DATA_FILTERS.country ? [countryLabel(DATA_FILTERS.country)] : []),
  ...(DATA_FILTERS.quality.includes("email") ? ["Has email"] : []),
];

/** The data step's result, two levels (designer 2026-12-08: the one-line row read flat and cut the filters off): the
 *  count and what it is, with See them beside it; under it, quiet chips for what the match was made on. */
function MatchesRow() {
  const { unlocked } = useUnlocks();
  const found = agentMatches(DATA_FILTERS, unlocked);
  const [seeing, setSeeing] = useState(false);
  return (
    <div className="flex flex-col gap-3 rounded-xl border bg-background p-4">
      <div className="flex items-center gap-3">
        <p className="flex min-w-0 flex-1 items-baseline gap-2">
          <span className="font-heading text-3xl leading-none font-medium tabular-nums">{n(found.length)}</span>
          <span className="text-muted-foreground">{found.length === 1 ? "company matches" : "companies match"}</span>
        </p>
        <Button variant="outline" size="sm" className="shrink-0" onClick={() => setSeeing(true)}>
          See them
          <ArrowRightIcon aria-hidden data-icon="inline-end" />
        </Button>
      </div>
      <ul aria-label="Matched on" className="flex flex-wrap gap-1.5">
        {MATCH_CRITERIA.map((c) => (
          <li key={c}>
            <Badge variant="outline" className="font-normal text-muted-foreground">
              {c}
            </Badge>
          </li>
        ))}
      </ul>
      <MatchesModal open={seeing} onOpenChange={setSeeing} />
    </div>
  );
}

/** The greeting's route: the match count, the six steps in order (the one list, setup-progress.ts), what to have ready. */
function RouteCard({ live, done, go }: { live: boolean; done: ReadonlySet<SetupStepKey>; go: (href: string) => void }) {
  const { unlocked } = useUnlocks();
  const saved = useSavedCompany();
  // The market comes from step 1: until Company details are done there is nothing to match against, so no number
  // (a count before the user said who they sell to read as made up, designer 2026-12-07).
  const count = done.has("company") ? matchCount(unlocked, saved) : null;
  const [seeing, setSeeing] = useState(false);
  const doneCount = REQUIRED_STEPS.filter((s) => done.has(s.key)).length;
  const next = REQUIRED_STEPS.find((s) => !done.has(s.key))?.key;
  // Three levels, top to bottom (designer 2026-12-07): the value (a framed stat: what Saella already found), the route
  // (done steps quiet with a green tick, the next one strong, the rest muted), then what to have ready as a small note.
  return (
    <div className="flex flex-col gap-4">
      {count !== null && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xl border bg-background px-4 py-3">
          <span className="font-heading text-2xl font-medium tabular-nums">{n(count)}</span>
          <span className="min-w-48 flex-1">companies already match your market</span>
          {/* The number is a promise, so it opens: the full list in the agent's result modal (PATTERNS 9.19 "Mở
              kết quả"), the chat untouched underneath. Seeing them is the data step, so it is proven too. Neutral link,
              not orange (PATTERNS 9.19 "Màu"). */}
          <Button
            variant="link"
            className="-mx-1 h-auto shrink-0 gap-1 rounded-sm px-1 py-0.5 text-sm font-medium text-foreground hover:bg-muted"
            onClick={() => {
              setSeeing(true);
              setupActions.dataShown();
            }}
          >
            See them
            <ArrowRightIcon aria-hidden data-icon="inline-end" />
          </Button>
          <MatchesModal open={seeing} onOpenChange={setSeeing} />
        </div>
      )}
      <div className="flex flex-col gap-2.5">
        <p className="text-sm text-muted-foreground tabular-nums">
          {doneCount ? `${doneCount} of ${REQUIRED_STEPS.length} done` : `${REQUIRED_STEPS.length} steps`}
        </p>
        <ol className="flex flex-col gap-2">
          {REQUIRED_STEPS.map((s, i) => {
            const isDone = done.has(s.key);
            const isNext = s.key === next;
            return (
              <li key={s.key} className="flex items-center gap-2.5">
                <span
                  aria-hidden
                  className={cn(
                    "flex size-5 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums",
                    isDone
                      ? "border-transparent bg-success text-success-foreground"
                      : isNext
                        ? "border-primary text-primary-soft-foreground"
                        : "text-subtle-foreground"
                  )}
                >
                  {isDone ? <CheckIcon className="size-3" /> : i + 1}
                </span>
                <span className={cn(isDone ? "text-subtle-foreground" : isNext ? "font-medium" : "text-muted-foreground")}>
                  {s.label}
                  {isDone && <span className="sr-only"> (done)</span>}
                  {isNext && <span className="sr-only"> (next)</span>}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
      <p className="flex gap-2 border-t pt-3 text-sm text-muted-foreground">
        <InfoIcon aria-hidden className="mt-0.5 size-4 shrink-0" />
        <span>
          {HAVE_READY} {STOP_ANYTIME}
        </span>
      </p>
      {live && (
        <div role="group" aria-label="Guided setup" className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => answerGreeting(true, done, go)}>
            {startLabel(done)}
          </Button>
          <Button size="sm" variant="outline" onClick={() => answerGreeting(false, done, go)}>
            {GUIDE_CHECKLIST}
          </Button>
        </div>
      )}
    </div>
  );
}

/** Which website to read: the work email's domain filled in; Read it sends the agent to draft from it. */
function SiteCard() {
  const [site, setSite] = useState(SUGGESTED_SITE);
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      noValidate
      aria-label="Your website"
      className="flex flex-col gap-2 pt-1"
      onSubmit={(ev) => {
        ev.preventDefault();
        setError(readSite(site));
      }}
    >
      <Field data-invalid={error ? true : undefined}>
        <div className="flex items-center gap-2">
          <Input
            aria-label="Your website"
            placeholder="yourcompany.com"
            value={site}
            aria-invalid={error ? true : undefined}
            className="bg-background"
            onChange={(ev) => {
              setSite(ev.target.value);
              setError(null);
            }}
          />
          <Button size="sm" type="submit" className="shrink-0">
            Read it
          </Button>
        </div>
        {error && <FieldError>{error}</FieldError>}
      </Field>
    </form>
  );
}

/**
 * The Company details drafted from the website (mock: WEBSITE_DRAFT), over what is saved and never overwriting it:
 * the name stays, countries and industries only gain new ones ("adds …"), and instructions the user wrote stay as they
 * are (AC-ORG-W-07's Keep mine; the merge choices Add below / Replace live in Settings › Company, where the two texts
 * sit side by side). One button and one link (designer 2026-12-07: five buttons were too many): Confirm saves; Edit in
 * Settings opens the draft there, unsaved.
 */
/** The first email the agent wrote (step 4), in its bubble: the subject, the body as it reads (merge tags as chips),
 *  Use this email (solid), and Edit in Templates as a quiet link for who wants the full editor. */
function EmailCard() {
  const email = useFirstEmail();
  const [editing, setEditing] = useState(false);
  return (
    <OkCard
      label="Your first email"
      title="Your first email"
      actions={
        <>
          <Button size="sm" onClick={keepFirstEmail}>
            Use this email
          </Button>
          {/* Opens the email itself in the agent's modal, in the Templates editor (designer 2026-12-08: it went to the
              Templates list, away from the chat). */}
          <Button variant="link" className={QUIET_LINK} onClick={() => setEditing(true)}>
            Edit email
          </Button>
          <EmailEditModal open={editing} onOpenChange={setEditing} email={email} />
        </>
      }
    >
      <div className="rounded-lg border bg-background p-4">
        <EmailBody email={email} />
      </div>
    </OkCard>
  );
}

/** "{{company_name}}" → a quiet "company name" chip. */
const TagChips = ({ text }: { text: string }) =>
  text.split(/(\{\{[a-z_]+\}\})/).map((part, i) =>
    i % 2 ? (
      <span key={i} className="rounded bg-muted px-1 text-sm font-normal text-muted-foreground">
        {part.slice(2, -2).replace(/_/g, " ")}
      </span>
    ) : (
      part
    )
  );

/** The email as it reads: the subject, then the body with merge tags as quiet chips. */
function EmailBody({ email }: { email: FirstEmail }) {
  return (
    <div className="flex flex-col gap-3 text-[15px]">
      <p className="font-medium">
        <TagChips text={email.subject} />
      </p>
      <p className="leading-relaxed whitespace-pre-line text-pretty">
        <TagChips text={email.body} />
      </p>
    </div>
  );
}

/** Step 4 done: one line, "Your first email · ready". A click opens the email in the agent's modal, as every other
 *  result in the chat opens (designer 2026-12-08: was expanding in place), where it can be read and edited. */
function SavedEmail() {
  const email = useFirstEmail();
  const [open, setOpen] = useState(false);
  return (
    <>
      <DecidedBox icon={CheckIcon} title="Your first email" meta="ready" label="Open your first email" onClick={() => setOpen(true)} />
      <EmailEditModal open={open} onOpenChange={setOpen} email={email} />
    </>
  );
}

// ---------- the first email, as edited (mock: kept for the browser session) ----------

type FirstEmail = { subject: string; body: string };
const EMAIL_KEY = "saella.firstEmail";
const EMAIL_EVENT = "saella:first-email";
const readEmailRaw = () => {
  try {
    return sessionStorage.getItem(EMAIL_KEY);
  } catch {
    return null;
  }
};
const subscribeEmail = (cb: () => void) => {
  window.addEventListener(EMAIL_EVENT, cb);
  return () => window.removeEventListener(EMAIL_EVENT, cb);
};
/** The first email the agent wrote, with the user's edits if they saved any. */
function useFirstEmail(): FirstEmail {
  const raw = useSyncExternalStore(subscribeEmail, readEmailRaw, () => null);
  return useMemo(() => {
    try {
      return raw ? (JSON.parse(raw) as FirstEmail) : FIRST_EMAIL;
    } catch {
      return FIRST_EMAIL;
    }
  }, [raw]);
}
function saveFirstEmail(e: FirstEmail) {
  try {
    sessionStorage.setItem(EMAIL_KEY, JSON.stringify(e));
  } catch {}
  window.dispatchEvent(new Event(EMAIL_EVENT));
}
/** Plain text (paragraphs split by a blank line) ⇄ the editor's HTML. */
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const toHtml = (text: string) =>
  text
    .split("\n\n")
    .map((p) => `<p>${esc(p).replace(/\n/g, "<br>")}</p>`)
    .join("");
const toText = (html: string) => {
  const doc = new DOMParser().parseFromString(html.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>\s*<p[^>]*>/gi, "\n\n"), "text/html");
  return (doc.body.textContent ?? "").trim();
};

/** "Edit email": the email in the agent's result modal (PATTERNS 9.19), in the Templates editor (merge tags as chips),
 *  subject above. Save keeps it for this chat's card; × or Esc leaves it as it was. */
function EmailEditModal({ open, onOpenChange, email }: { open: boolean; onOpenChange: (open: boolean) => void; email: FirstEmail }) {
  const [subject, setSubject] = useState(email.subject);
  const [html, setHtml] = useState(() => toHtml(email.body));
  const [saving, setSaving] = useState(false);
  const [subjectError, setSubjectError] = useState(false);
  // Each opening starts from what is saved.
  const [seen, setSeen] = useState(open);
  if (open !== seen) {
    setSeen(open);
    if (open) {
      setSubject(email.subject);
      setHtml(toHtml(email.body));
      setSubjectError(false);
    }
  }
  const save = () => {
    // Said under the field, not in a toast (PATTERNS 9.11).
    if (!subject.trim()) {
      setSubjectError(true);
      document.getElementById("fe-subject")?.focus();
      return;
    }
    setSaving(true);
    window.setTimeout(() => {
      saveFirstEmail({ subject: subject.trim(), body: toText(html) });
      setSaving(false);
      onOpenChange(false);
      toast.success("Email saved");
    }, 500);
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        tabIndex={-1}
        // The page takes focus, not × (its "Close · Esc" tooltip would open), as in MatchesModal.
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          (e.currentTarget as HTMLElement | null)?.focus();
        }}
        className={RESULT_MODAL}
      >
        <ModalPage pill="Your first email" title="Edit your first email" description="It goes to the companies that match. Saella fills in the tags for each one.">
          <div className="flex flex-col gap-5">
            <Field data-invalid={subjectError || undefined}>
              <Label htmlFor="fe-subject" className="font-semibold">
                Subject
              </Label>
              <Input
                id="fe-subject"
                value={subject}
                aria-invalid={subjectError || undefined}
                aria-describedby={subjectError ? "fe-subject-error" : undefined}
                onChange={(e) => {
                  setSubject(e.target.value);
                  if (subjectError) setSubjectError(false);
                }}
              />
              {subjectError && <FieldError id="fe-subject-error">Add a subject.</FieldError>}
            </Field>
            <div className="flex flex-col gap-2">
              <Label className="font-semibold">Email</Label>
              {open && <LetterEditor key={String(seen)} value={html} onChange={setHtml} />}
            </div>
            <div className="flex items-center justify-end gap-3">
              <Button variant="ghost" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={save} disabled={saving} aria-busy={saving || undefined}>
                {saving && <Spinner data-icon="inline-start" />}
                Save
              </Button>
            </div>
          </div>
        </ModalPage>
      </DialogContent>
    </Dialog>
  );
}

/** A quiet link beside a card's one solid button (Back, I'll do it myself): ink, not orange, a light background on
 *  hover, never underlined. */
const QUIET_LINK = "-mx-1 h-auto rounded-sm px-1 py-0.5 text-sm font-medium text-foreground hover:bg-muted";
/** Mock: how long the check takes. */
const CHECK_MS = 1500;
/** DNS changes don't show at once (live app dm4.helpbody: "usually minutes but can take up to 48h"). */
const PROPAGATION = "Changes usually show in a few minutes, sometimes longer.";

/** The shared-address line under step 5's cards, while the workspace has the shared sender. */
function SharedSenderNote() {
  if (!SHARED_SENDER) return null;
  return (
    <p className="text-sm text-muted-foreground">
      Until it&apos;s verified, Saella sends from its shared address, up to {n(SHARED_MONTHLY_CAP)} emails a month.
    </p>
  );
}

/** Check (the card's solid button): a spinner while it looks, then step 5 done (PRD-02 AC-EC-D-04 manual re-check).
 *  Mock: the first check finds every record. */
function CheckButton() {
  const [checking, setChecking] = useState(false);
  return (
    <Button
      size="sm"
      disabled={checking}
      aria-busy={checking || undefined}
      onClick={() => {
        setChecking(true);
        window.setTimeout(domainVerified, CHECK_MS);
      }}
    >
      {checking && <Spinner data-icon="inline-start" />}
      {checking ? "Checking" : "Check now"}
    </Button>
  );
}

/** The one record a DNS host allows once: what to do when it's already there (two SPF or DMARC records break both). */
const RECORD_CAUTION: Partial<Record<DomainRecord["purpose"], string>> = {
  // Plain words: merging an SPF record is a job for IT, not a newcomer.
  SPF: "Already see one starting with v=spf1? Don't add another.",
  DMARC: "Already see one named _dmarc? Skip this one.",
};

/** Where the walk-through is, one bar per record: added ones green, this one orange, the rest faint (as StepDots). */
function RecordBars({ at, total }: { at: number; total: number }) {
  return (
    <span aria-hidden className="flex items-center gap-1">
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={cn("h-1 w-4 rounded-full", i < at ? "bg-success" : i === at ? "bg-primary" : "bg-border")} />
      ))}
    </span>
  );
}

/** A value to paste: in full (the user checks what they pasted against it), with Copy at its right. */
function PasteBox({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-start gap-1 rounded-lg border bg-background py-1 pr-1 pl-3">
      <code className="min-w-0 flex-1 py-1 font-mono text-sm break-all">{value}</code>
      <CopyButton value={value} label={label} />
    </div>
  );
}

/**
 * Step 5, path "I'll do it myself" (designer 2026-12-07: for a user with no IT, the agent guides them in the chat):
 * one card that moves on in place, kept in setup-progress `dnsAt`.
 * - Where: log in where the domain is managed (the detected DNS host by name, mock dnsHostOf), find its DNS settings;
 *   "Not sure where it's managed?" opens three plain ways to find out. I'm logged in (solid).
 * - Record k of n (Ownership first, AC-ORG-GS-06): what it does in plain words, then pick the type, paste Host, paste
 *   Value (each with Copy), save; a caution where a second one would break things. Done, next record (solid) · Back.
 * - All added: how long DNS takes to show, Check now (solid) · Back.
 * Send to my IT stays a link on every stage: stuck halfway, the user hands it over. Words are generic, true for any DNS
 * host: no host's menu names, links or screenshots.
 */
function DnsGuideCard() {
  const { dnsAt } = useSetupProgress();
  const domain = WORKSPACE.domain;
  const records = newDomainRecords(domain);
  const total = records.length;
  const at = Math.min(Math.max(dnsAt, -1), total);
  const toIt = <SendToItDialog asLink onSent={sentToIt} />;
  // One button per card (designer 2026-12-07: too many buttons): Back is a small arrow before the count, Send to my IT
  // stays on the first and the last card only.
  const place = (words: string, current: number) => (
    <span className="flex items-center gap-2 font-normal text-subtle-foreground">
      {current >= 0 && (
        <Hint label="Previous">
          <Button variant="ghost" size="icon-xs" aria-label="Previous" className="-ml-1 text-subtle-foreground" onClick={() => dnsGoTo(current - 1)}>
            <ChevronLeftIcon />
          </Button>
        </Hint>
      )}
      {words}
      <RecordBars at={current} total={total} />
    </span>
  );

  if (at === -1) {
    const host = dnsHostOf(domain);
    return (
      <OkCard
        label="Add your DNS records"
        title={
          <span aria-live="polite" className="flex flex-col gap-1">
            {place(`${total} records`, -1)}
            <span>Open your domain&apos;s DNS settings</span>
          </span>
        }
        actions={
          <>
            <Button size="sm" onClick={() => dnsGoTo(0)}>
              I&apos;m there
            </Button>
            {toIt}
          </>
        }
      >
        {/* Short and plain (designer 2026-12-07: too much technical text): where to go, one line; how to find out, two
            lines behind "Not sure where?". The shared-sender note is already on the step card above. */}
        <p className="text-[15px] text-pretty">
          Log in where you bought {domain}
          {host ? <> (looks like {host})</> : null} and open its DNS settings.
        </p>
        <Collapsible>
          <CollapsibleTrigger asChild>
            <Button variant="link" className={cn(QUIET_LINK, "group gap-1")}>
              <ChevronRightIcon aria-hidden data-icon="inline-start" className="transition-transform duration-150 group-data-[state=open]:rotate-90 motion-reduce:transition-none" />
              Not sure where?
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent>
            <ul className="mt-2 flex list-disc flex-col gap-1.5 pl-9 text-[15px] text-muted-foreground marker:text-subtle-foreground">
              <li>Look in your inbox for a receipt for {domain}.</li>
              <li>Or ask whoever set up your website.</li>
            </ul>
          </CollapsibleContent>
        </Collapsible>
      </OkCard>
    );
  }

  if (at === total) {
    return (
      <OkCard
        label="Check your DNS records"
        title={
          <span aria-live="polite" className="flex flex-col gap-1">
            {place(`All ${total} added`, total)}
            <span>Let me check them</span>
          </span>
        }
        actions={
          <>
            <CheckButton />
            {toIt}
          </>
        }
      >
        <p className="text-[15px] text-muted-foreground">{PROPAGATION}</p>
      </OkCard>
    );
  }

  // One record = three things to copy into a new record, nothing else to read (designer 2026-12-07: a non-technical user,
  // simple and easy). No record names (DKIM, SPF…), no field aliases, no numbered how-to.
  const r = records[at];
  const caution = RECORD_CAUTION[r.purpose];
  return (
    <OkCard
      label={`Record ${at + 1} of ${total}`}
      title={
        <span aria-live="polite" className="flex flex-col gap-1">
          {place(`${at + 1} of ${total}`, at)}
          <span>Add a new record with these</span>
        </span>
      }
      actions={
        <Button size="sm" onClick={() => dnsGoTo(at + 1)}>
          {at + 1 < total ? "Added, next" : "Added, that's all"}
        </Button>
      }
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-4 gap-y-2 text-[15px]">
        <dt className="text-muted-foreground">Type</dt>
        <dd className="font-mono text-sm font-medium">{r.type}</dd>
        <dt className="pt-2 text-muted-foreground">Name</dt>
        <dd className="flex flex-col gap-1">
          <PasteBox value={r.host} label="Copy name" />
          {r.host === "@" && <span className="text-sm text-muted-foreground">If @ isn&apos;t accepted, leave it empty.</span>}
        </dd>
        <dt className="pt-2 text-muted-foreground">Value</dt>
        <dd>
          <PasteBox value={r.value} label="Copy value" />
        </dd>
      </dl>
      {caution && (
        <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-muted-foreground">
          {caution}
          {/* The SPF line points to IT: the way there sits right in it. */}
          {r.purpose === "SPF" && toIt}
        </p>
      )}
    </OkCard>
  );
}

/** Step 5, path "Send to my IT": the records went to IT; Check now (solid) once they're in, or the user takes it on. */
function DnsCheckCard() {
  // Who it went to is in the agent's line just above: not said twice.
  return (
    <OkCard
      label="Check your DNS records"
      title={`Records for ${WORKSPACE.domain}`}
      actions={
        <>
          <CheckButton />
          <Button variant="link" className={QUIET_LINK} onClick={() => showRecords(false)}>
            I&apos;ll do it myself
          </Button>
        </>
      }
      notes={<SharedSenderNote />}
    >
      <p className="text-[15px] text-muted-foreground">{PROPAGATION}</p>
    </OkCard>
  );
}

/** Step 6 in the chat: who it goes to, from whom, which email, what it costs; Send is the user's (never the agent's). */
function SendCard() {
  const { unlocked, balance } = useUnlocks();
  const found = agentMatches(DATA_FILTERS, unlocked);
  const [open, setOpen] = useState(false);
  const { ownDomain } = useSetupProgress();
  // No domain of their own: the shared address; otherwise a confirmed address on their domain.
  const from = ownDomain === false ? SHARED : senders.find((s) => !s.shared && s.status === "confirmed");
  // A first batch: every match when there are fewer than 50, else the first 50 (the rest wait for the next batch).
  const k = Math.min(found.length, FIRST_BATCH);
  const cost = k * UNLOCK_COST;
  const email = useFirstEmail();
  const rows: [string, React.ReactNode][] = [
    [
      "To",
      <span key="to">
        {k < found.length ? `${n(k)} of the ${n(found.length)} companies that match` : `${n(k)} ${k === 1 ? "company" : "companies"} that match`} ·{" "}
        <Button variant="link" className="-mx-0.5 h-auto rounded-sm px-0.5 py-0 align-baseline text-[15px] font-medium text-foreground hover:bg-muted" onClick={() => setOpen(true)}>
          See them
        </Button>
      </span>,
    ],
    ["From", from ? `${from.name} <${from.email}>` : "Saella's shared address"],
    ["Email", email.subject],
    ["Credits", `${n(cost)} to unlock their emails · you have ${n(balance)}`],
  ];
  return (
    <OkCard
      label="First send"
      title="Your first send"
      actions={
        <Button size="sm" disabled={cost > balance} onClick={() => sendFirst(found.slice(0, k))}>
          Send to {n(k)} {k === 1 ? "company" : "companies"}
        </Button>
      }
      notes={cost > balance && <ShortOfCredits cost={cost} balance={balance} />}
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-pretty">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="text-sm text-muted-foreground">Nothing goes out until you press Send.</p>
      <MatchesModal open={open} onOpenChange={setOpen} />
    </OkCard>
  );
}

function DraftCard({ go }: { go: (href: string) => void }) {
  const saved = useSavedCompany();
  const adds = (mine: string[], theirs: string[]) => theirs.filter((x) => !mine.includes(x));
  const list = (mine: string[], theirs: string[]) => {
    const more = adds(mine, theirs);
    return [mine.join(", "), more.length ? `adds ${more.join(", ")}` : ""].filter(Boolean).join(" · ");
  };
  const drafted = WEBSITE_DRAFT.instructions;
  const mine = saved.instructions.trim();
  const rows: [string, string][] = [
    ["Company", saved.name.trim() || WEBSITE_DRAFT.name],
    ["What you sell", `${drafted.split(". ")[0]}.`],
    ["Countries", list(saved.countries, WEBSITE_DRAFT.countries)],
    ["Industries", list(saved.industries, WEBSITE_DRAFT.industries)],
  ];
  return (
    <OkCard
      label="Company details draft"
      title="Company details"
      actions={
        <>
          <Button size="sm" onClick={() => confirmDraft("keep")}>
            {DRAFT_CONFIRM}
          </Button>
          <Button variant="link" className={QUIET_LINK} onClick={() => editDraft(go)}>
            {DRAFT_EDIT}
          </Button>
        </>
      }
    >
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-[15px]">
        {rows.map(([k, v]) => (
          <div key={k} className="contents">
            <dt className="text-muted-foreground">{k}</dt>
            <dd className="text-pretty">{v}</dd>
          </div>
        ))}
      </dl>
      {mine && mine !== drafted && (
        <p className="text-sm text-muted-foreground">Your instructions for the agent stay as you wrote them.</p>
      )}
    </OkCard>
  );
}

/** Where setup stands, one dot per step: done filled, this one ringed, the rest faint. The words beside it say it. */
function StepDots({ current, done }: { current: SetupStepKey; done: ReadonlySet<SetupStepKey> }) {
  const count = REQUIRED_STEPS.filter((s) => done.has(s.key)).length;
  return (
    <span className="flex items-center gap-1">
      <span className="sr-only">, {count} done</span>
      {REQUIRED_STEPS.map((s) => (
        <span
          key={s.key}
          aria-hidden
          className={cn(
            "size-1.5 rounded-full",
            done.has(s.key) ? "bg-success" : s.key === current ? "ring-1 ring-primary" : "bg-border"
          )}
        />
      ))}
    </span>
  );
}
