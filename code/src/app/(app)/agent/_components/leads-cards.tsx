"use client";

import { useId, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, BuildingIcon, LockIcon, SendIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { type Company, companies, maskEmail } from "@/lib/mock/companies";
import { useCreditBalance } from "@/lib/mock/credits";
import { type CleanFix, agentMatches, filtersSummary, findCompaniesHref, useSessionUpload } from "@/lib/mock/lead-agent";
import { quoteUnlock, useUnlocks } from "@/lib/mock/unlocks";
import { cn } from "@/lib/utils";
import { DENSE, DIVIDER } from "./agent-tables";
import { ActionCard, type ChoiceOption, ChoiceShell, ValuePill } from "./choice-card";
import { Decided, ShortOfCredits, creditsCost, plural } from "./gate-card";
import { leadsOptions, whoOptions } from "./leads-session";
import { ResultShell } from "./result-cards";
import { type Entry, n } from "./run-model";
import type { AgentRun } from "./use-agent-run";

// A Leads session's cards in the thread (leads-session.ts, PATTERNS 9.20): the options card above the composer, then
// what the task made, in the /agent run's own shapes: result cards (companies found, companies ready to email) and
// cards that need the user (the unlock with its cost, the clean-up with Apply). Results stay in the chat: the table on
// the left doesn't change; each result card opens the real page.

const byId = new Map(companies.map((c) => [c.id, c]));
const pick = (ids: readonly string[]) => ids.map((id) => byId.get(id)).filter((c): c is Company => !!c);
const RISE = "animate-in fade-in slide-in-from-bottom-2 duration-300 ease-emphasized motion-reduce:animate-none";

/** "Select one of the following" (Apollo's AI Assistant): the Leads tasks, docked above the composer like the run's
 *  other questions. Numbers follow the unlocks and the upload as they change. */
export function LeadsAsk({ run }: { run: AgentRun }) {
  const { unlocked } = useUnlocks();
  const upload = useSessionUpload();
  const ctx = run.s.leads?.ctx;
  if (!ctx) return null;
  const options: ChoiceOption[] = leadsOptions(ctx, unlocked, upload).map((o) => ({
    value: o.value,
    title: o.title,
    detail: o.detail,
    recommended: o.recommended,
    blocked: o.blocked,
  }));
  return (
    <ChoiceShell
      key="leads"
      title="Select one of the following"
      options={options}
      onPick={(o) => run.answer("leads", o.value, o.title)}
      onOther={(text) => run.answerText(text, "pill")}
      className={RISE}
    />
  );
}

/** "Who should I look for?": ready descriptions with what they search and how many match; own words via "Something
 *  else…". Picking one runs the search. */
export function LeadsWhoAsk({ run }: { run: AgentRun }) {
  const options: ChoiceOption[] = whoOptions();
  return (
    <ChoiceShell
      key="leadsWho"
      title="Who should I look for?"
      options={options}
      onPick={(o) => run.answer("leadsWho", o.value, o.title)}
      onOther={(text) => run.answerText(text, "pill")}
      className={RISE}
    />
  );
}

/** A small table of companies inside a result card (the /agent list card's shape): name, country, email. */
function CompanyRows({ rows, open }: { rows: Company[]; open: boolean }) {
  return (
    <Table className={cn(DENSE, "[&_th]:h-8 [&_td]:py-1.5")}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead className={cn(DIVIDER, "pl-3")}>Company</TableHead>
          <TableHead className={cn(DIVIDER, "@max-md:hidden")}>Country</TableHead>
          <TableHead className={cn(DIVIDER, "pr-3")}>Email</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((c) => (
          <TableRow key={c.id} className="hover:bg-transparent">
            <TableCell className={cn(DIVIDER, "max-w-44 truncate pl-3 font-medium @max-md:max-w-36")}>{c.name}</TableCell>
            <TableCell className={cn(DIVIDER, "text-muted-foreground @max-md:hidden")}>{c.country}</TableCell>
            <TableCell className={cn(DIVIDER, "max-w-44 truncate pr-3 tabular-nums")}>
              {!c.email ? null : open ? (
                c.email
              ) : (
                <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                  <LockIcon className="size-3.5 shrink-0" aria-label="Locked" />
                  {maskEmail(c.email)}
                </span>
              )}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** Companies the agent found (a description, or "like these"): the count Find companies will show, the first rows,
 *  and Find companies with the same filters, marked as the agent's. */
export function CompaniesCard({ e }: { e: Extract<Entry, { t: "companies" }> }) {
  const { unlocked } = useUnlocks();
  const found = agentMatches(e.filters, unlocked);
  return (
    <ResultShell
      icon={BuildingIcon}
      label="Companies found"
      title={`${n(found.length)} ${found.length === 1 ? "company" : "companies"} found`}
      meta={filtersSummary(e.filters)}
      footer={
        <Button variant="outline" size="sm" asChild>
          <Link href={findCompaniesHref(e.filters)}>Open in Find companies</Link>
        </Button>
      }
    >
      {found.length > 0 && <CompanyRows rows={found.slice(0, 3)} open={false} />}
    </ResultShell>
  );
}

/** Companies ready to email: the hand-off to New batch with them picked (the live app's prefill_batch: the user picks
 *  the template and sender and sends). */
export function BatchCard({ e }: { e: Extract<Entry, { t: "batch" }> }) {
  const rows = pick(e.ids);
  return (
    <ResultShell
      icon={SendIcon}
      label="Companies to email"
      title={`${n(rows.length)} ${rows.length === 1 ? "company" : "companies"} to email`}
      meta="Unlocked · picked in New batch"
      footer={
        <Button variant="outline" size="sm" asChild>
          <Link href={`/batches/new?companies=${e.ids.join(",")}`}>Open New batch</Link>
        </Button>
      }
    >
      <CompanyRows rows={rows.slice(0, 3)} open />
    </ResultShell>
  );
}

/** Unlock before emailing (PATTERNS 9.18): the cost on the footer's left, nothing unlocked until the OK; short of
 *  credits, Top up in place. After the decision, one line. */
export function LeadsUnlockCard({ e, onDecide }: { e: Extract<Entry, { t: "leadsUnlock" }>; onDecide: (yes: boolean) => void }) {
  const { unlocked } = useUnlocks();
  const balance = useCreditBalance();
  if (e.outcome === "yes")
    return (
      <Decided ok>
        Unlocked {n(e.unlocked ?? 0)} {e.unlocked === 1 ? "company" : "companies"} · {plural(e.cost ?? 0, "credit")} used
      </Decided>
    );
  if (e.outcome === "no") return <Decided ok={false}>Nothing unlocked · no credits used</Decided>;
  const targets = pick(e.ids);
  const { fresh, cost } = quoteUnlock(targets, unlocked);
  const short = cost > balance;
  return (
    <ActionCard
      title={`Unlock ${n(fresh.length)} ${fresh.length === 1 ? "company" : "companies"}?`}
      lead={cost > 0 && creditsCost(cost)}
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => onDecide(false)}>
            Cancel
          </Button>
          <Button size="sm" disabled={short} onClick={() => onDecide(true)}>
            {cost > 0 ? "Unlock and continue" : "Continue"}
          </Button>
        </>
      }
    >
      <p className="text-sm leading-relaxed text-pretty text-muted-foreground">
        Then New batch opens with <ValuePill>{n(targets.length)} {targets.length === 1 ? "company" : "companies"}</ValuePill> picked.
      </p>
      {short && <ShortOfCredits cost={cost} balance={balance} />}
    </ActionCard>
  );
}

const fullName = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`.trim();

/** What a fix changes, in one line. */
function Change({ fix }: { fix: CleanFix }) {
  if (fix.kind === "duplicate")
    return (
      <span>
        Merge into <span className="font-medium text-foreground">{fix.into.company}</span>: same email
      </span>
    );
  if (fix.kind === "email")
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate line-through">{fix.contact.email}</span>
        <ArrowRightIcon aria-label="to" className="size-3.5 shrink-0" />
        <span className="truncate font-medium text-foreground">{fix.email}</span>
      </span>
    );
  return (
    <span>
      Name: <span className="font-medium text-foreground">{fullName(fix)}</span>
    </span>
  );
}

/** "2 duplicates to merge · 2 emails to fix · 1 name to fill" */
function fixCounts(fixes: CleanFix[]) {
  const k = (kind: CleanFix["kind"]) => fixes.filter((f) => f.kind === kind).length;
  return [
    k("duplicate") && `${n(k("duplicate"))} ${k("duplicate") === 1 ? "duplicate" : "duplicates"} to merge`,
    k("email") && `${n(k("email"))} ${k("email") === 1 ? "email" : "emails"} to fix`,
    k("name") && `${n(k("name"))} ${k("name") === 1 ? "name" : "names"} to fill`,
  ]
    .filter(Boolean)
    .join(" · ");
}

/**
 * The clean-up the agent proposes for the last upload (was the "Clean this upload" dialog): one count line, then the
 * contacts it would change, each one can be left out. Nothing changes until Apply; after it, one line with Undo.
 */
export function CleanCard({
  e,
  onDecide,
  onUndo,
}: {
  e: Extract<Entry, { t: "clean" }>;
  onDecide: (kept: CleanFix[] | null) => void;
  onUndo: () => void;
}) {
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const id = useId();
  if (e.outcome === "applied")
    return (
      <Decided ok>
        {plural(e.applied ?? 0, "change")} applied to your last upload ·{" "}
        <Button variant="link" className="h-auto border-0 p-0 align-baseline" onClick={onUndo}>
          Undo
        </Button>
      </Decided>
    );
  if (e.outcome === "undone") return <Decided ok={false}>Changes undone</Decided>;
  if (e.outcome === "skipped") return <Decided ok={false}>Nothing changed</Decided>;
  const kept = e.fixes.filter((f) => !skipped.has(f.contact.id));
  return (
    <ActionCard
      title={fixCounts(e.fixes)}
      label="Clean this upload"
      footer={
        <>
          <Button size="sm" variant="ghost" onClick={() => onDecide(null)}>
            Not now
          </Button>
          <Button size="sm" disabled={kept.length === 0} onClick={() => onDecide(kept)}>
            Apply {plural(kept.length, "change")}
          </Button>
        </>
      }
    >
      <ul aria-label="Changes to make" className="-mx-1 flex flex-col">
        {e.fixes.map((f, i) => {
          const on = !skipped.has(f.contact.id);
          const who = fullName(f.contact) || f.contact.company;
          return (
            <li key={f.contact.id} className="flex items-start gap-2.5 rounded-md px-1 py-1.5 text-sm">
              <Checkbox
                id={`${id}-${i}`}
                className="mt-0.5"
                checked={on}
                onCheckedChange={(v) =>
                  setSkipped((s) => {
                    const next = new Set(s);
                    if (v === true) next.delete(f.contact.id);
                    else next.add(f.contact.id);
                    return next;
                  })
                }
              />
              <label htmlFor={`${id}-${i}`} className="flex min-w-0 flex-1 cursor-pointer flex-col gap-0.5">
                <span className="truncate font-medium">{who}</span>
                <span className="min-w-0 text-muted-foreground">
                  <Change fix={f} />
                </span>
              </label>
            </li>
          );
        })}
      </ul>
    </ActionCard>
  );
}
