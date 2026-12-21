"use client";

// The leads clean-up task (designer 2026-12-04): Plan → scan Self-upload → match duplicates → check addresses → the
// Review (Merge N; Preview: keep or skip each pair) → merging pair by pair → Results. Nothing changes before the
// Review's click. Rules and the sample data: leads-data.ts.
import Link from "next/link";
import { ArrowRightIcon, MergeIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { closeAgentDetail } from "@/lib/mock/agent-status";
import { type Contact, REASON_LABEL } from "@/lib/mock/contacts";
import { cn } from "@/lib/utils";
import { TEXT_LINK } from "../gate-card";
import { DOC_TABLE, DOC_TABLE_FRAME, DocSection, ModalPage } from "../modal-page";
import { DEAD, type LeadPair, type LeadsDraft, count, freshLeads, fullName, pairsOf, recheckPairs, scan, toMerge } from "./leads-data";
import type { TaskDef, TaskDraft, TaskViewProps } from "./types";

const L = (d: TaskDraft) => d as LeadsDraft;
const pairs = (k: number) => count(k, "pair");
const why = (c: Contact) => (c.unreachable ? REASON_LABEL[c.unreachable] : "No mailbox at this address");

export const LEADS_TASK: TaskDef = {
  kind: "leads",
  icon: MergeIcon,
  match: (t) =>
    /\b(dedupe|de-dupe|duplicates?)\b/i.test(t) ||
    (/\b(clean|tidy|fix|merge)\b/i.test(t) && /\b(leads?|contacts?|list|upload|self-upload|crm)\b/i.test(t)) ||
    /(?:dọn|gộp|lọc trùng).*(?:danh bạ|danh sách|liên hệ)/i.test(t),
  begin: () => freshLeads(),
  title: () => "Clean up Self-upload",
  thinkSteps: () => ["Reading Self-upload", "Looking for duplicates and dead addresses", "Planning the clean-up"],
  planSay: (d) =>
    pairsOf(L(d)).length
      ? `I found ${count(pairsOf(L(d)).length, "duplicate")} and ${count(DEAD, "contact")} whose email can't be reached in Self-upload. I'd merge the duplicates${L(d).flag ? " and flag the rest" : ". The rest are flagged already"}.`
      : "Self-upload is already clean: no duplicates left.",
  planRows: (d) => [
    { k: "Merge", v: `${pairs(toMerge(L(d)).length)}: same email, company written two ways`, open: "pairs" },
    { k: "Flag", v: L(d).flag ? `${count(DEAD, "contact")} whose email can't be reached, so sends skip them` : "None" },
    { k: "Keep", v: "Every tag and filled field, on the older row" },
    { k: "Cost", v: "Free" },
  ],
  planMeta: (d) => `${pairs(toMerge(L(d)).length)} · ${L(d).flag ? `${DEAD} flags` : "no flags"}`,
  canStart: (d) => toMerge(L(d)).length > 0 || L(d).flag,
  planHint: "Tell me what to change, e.g. don't flag anyone",
  reviewHint: "Tell me what to change, e.g. don't flag anyone",
  changeHelp: {
    plan: "I can leave the flags out, e.g. merge only. To keep a pair apart, use Preview at the review.",
    review: "I can leave the flags out. To keep a pair apart, use Preview.",
  },
  knows: /\b(?:merge|duplicates?|dedupe|clean|tidy|fix|flag\w*)\b/i,
  change: (text, d) => {
    const t = text.toLowerCase();
    if (/\b(don'?t|do not|no|skip|without)\b[^.]*\bflag/.test(t) || /\bmerge only\b|\bonly merge\b/.test(t))
      return L(d).flag ? { next: { ...L(d), flag: false }, said: "no flags, merge only" } : null;
    if (/\bflag\b/.test(t) && !L(d).flag) return { next: { ...L(d), flag: true }, said: `flagging the ${DEAD}` };
    if (/\b(delete|remove)\b/.test(t)) return { refuse: "I don't delete contacts. I merge the duplicates and flag the dead addresses." };
    return null;
  },
  steps: (d) => [
    { run: `Scanning ${count(scan().total - L(d).merged.length, "contact")}`, done: `Scanned ${count(scan().total - L(d).merged.length, "contact")}` },
    { run: "Matching duplicates", done: `Matched ${pairs(pairsOf(L(d)).length)}`, open: "pairs" },
    {
      run: "Checking addresses",
      done: `${count(DEAD, "address", "addresses")} can't be reached`,
      open: L(d).flag ? "dead" : undefined,
    },
  ],
  reviewSay: (d) => {
    const k = toMerge(L(d)).length;
    if (!k) return L(d).flag ? `${count(DEAD, "contact")} to flag. Nothing changes until you press Flag.` : "Nothing left to merge or flag.";
    return `${pairs(k)} to merge${L(d).flag ? ` and ${count(DEAD, "contact")} to flag` : ""}. Nothing changes until you press Merge.`;
  },
  reviewMeta: (d) => `${pairs(toMerge(L(d)).length)}${L(d).flag ? ` · ${DEAD} flags` : ""}`,
  goLabel: (d) => (!toMerge(L(d)).length && L(d).flag ? `Flag ${DEAD}` : `Merge ${toMerge(L(d)).length}`),
  canGo: (d) => toMerge(L(d)).length > 0 || L(d).flag,
  goAction: () => "merge",
  held: "Nothing is changed yet.",
  recheck: (d, ids) => recheckPairs(L(d), ids),
  blocked: { start: "Nothing to merge or flag.", go: "Nothing to merge or flag." },
  sentTitle: "Merge",
  sentMeta: (d, done, total) => (!total ? `${count(DEAD, "contact")} · flagged` : done < total ? `${done} of ${pairs(total)} merged` : `${pairs(total)} · merged`),
  sentIcon: MergeIcon,
  items: (d) => toMerge(L(d)).map((p) => ({ id: p.id, name: fullName(p.keep) })),
  execVerb: "Merging",
  execHint: "Pair by pair, tags kept",
  failWhy: () => "The contact changed while merging",
  result: (done, total, d) => !total ? `Flagged ${count(DEAD, "contact")}` : `Merged ${done === total ? pairs(total) : `${done} of ${pairs(total)}`}${L(d).flag ? `, flagged ${count(DEAD, "contact")}` : ""}`,
  View: LeadsView,
};

function LeadsView({ view, d, editable, update, exec }: TaskViewProps) {
  const ld = L(d);
  if (view === "dead") return <DeadView />;
  if (view === "results" && exec) return <ResultsView d={ld} done={exec.items.filter((x) => exec.states[x.id] === "done").length} />;
  return <PairsView d={ld} editable={editable && view === "preview"} title={view === "preview" ? "Preview" : "Duplicates"} update={update} />;
}

/** One pair: the row kept (older) and the one merged into it. */
function PairRows({ p }: { p: LeadPair }) {
  return (
    <>
      <span className="block">
        {fullName(p.keep)} <span className="text-muted-foreground">· {p.keep.email}</span>
      </span>
      <span className="block text-muted-foreground">
        {p.keep.company} + {p.twin.company}
      </span>
    </>
  );
}

/** The duplicates, pair by pair; in the Review's Preview each can be kept apart (unticked). */
function PairsView({ d, editable, title, update }: { d: LeadsDraft; editable: boolean; title: string; update: TaskViewProps["update"] }) {
  const all = pairsOf(d);
  const tick = (id: string, on: boolean) =>
    update((x) => ({ ...L(x), skip: on ? L(x).skip.filter((y) => y !== id) : [...L(x).skip, id] }));
  return (
    <ModalPage pill={title} title={pairs(toMerge(d).length)} description="Same email, company written two ways. Merging keeps the older row and adds the other's tags.">
      <div className={DOC_TABLE_FRAME}>
        <Table className={DOC_TABLE}>
          <TableHeader>
            <TableRow>
              {editable && <TableHead className="w-12">Merge</TableHead>}
              <TableHead>Contact</TableHead>
              <TableHead>Tags after merge</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {all.map((p) => {
              const on = !d.skip.includes(p.id);
              return (
                <TableRow key={p.id} className={cn(!on && "text-muted-foreground")}>
                  {editable && (
                    <TableCell>
                      <Checkbox aria-label={`Merge ${fullName(p.keep)}`} checked={on} onCheckedChange={(v) => tick(p.id, v === true)} />
                    </TableCell>
                  )}
                  <TableCell>
                    <PairRows p={p} />
                  </TableCell>
                  <TableCell>{on ? [...new Set([...p.keep.tags, ...p.twin.tags])].join(", ") : "Kept apart"}</TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </ModalPage>
  );
}

function DeadView() {
  const dead = scan().dead;
  return (
    <ModalPage pill="Can't be reached" title={count(dead.length, "contact")} description="Flagged, they stay in Self-upload and sends skip them.">
      <DeadTable list={dead} />
    </ModalPage>
  );
}

function DeadTable({ list }: { list: Contact[] }) {
  return (
    <div className={DOC_TABLE_FRAME}>
      <Table className={DOC_TABLE}>
        <TableHeader>
          <TableRow>
            <TableHead>Contact</TableHead>
            <TableHead>Why</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.map((c) => (
            <TableRow key={c.id}>
              <TableCell>
                {fullName(c)} <span className="text-muted-foreground">· {c.email}</span>
              </TableCell>
              <TableCell>{why(c)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

function ResultsView({ d, done }: { d: LeadsDraft; done: number }) {
  return (
    <ModalPage pill="Results" title={LEADS_TASK.result(done, toMerge(d).length, d)} description="Self-upload is cleaned up.">
      {toMerge(d).length > 0 && <DocSection title="Merged">
        <div className={DOC_TABLE_FRAME}>
          <Table className={DOC_TABLE}>
            <TableHeader>
              <TableRow>
                <TableHead>Contact</TableHead>
                <TableHead>Tags</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {toMerge(d).map((p) => (
                <TableRow key={p.id}>
                  <TableCell>
                    <PairRows p={p} />
                  </TableCell>
                  <TableCell>{[...new Set([...p.keep.tags, ...p.twin.tags])].join(", ")}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      </DocSection>}
      {d.flag && (
        <DocSection title="Flagged">
          <DeadTable list={scan().dead} />
        </DocSection>
      )}
      <Button asChild variant="link" className={cn(TEXT_LINK, "self-start")}>
        <Link href="/contacts" onClick={closeAgentDetail}>
          Open Self-upload
          <ArrowRightIcon aria-hidden data-icon="inline-end" />
        </Link>
      </Button>
    </ModalPage>
  );
}
