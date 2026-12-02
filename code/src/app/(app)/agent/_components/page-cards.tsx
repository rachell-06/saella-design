"use client";

import { CornerDownRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { INLINE_TABLE } from "./agent-tables";
import { AGENT_BUBBLE, SUGGEST_LIST, SUGGEST_ROW, USER_INK } from "./choice-card";
import { PageLink } from "./leads-cards";
import type { AnswerCell, AnswerTable, FollowItem } from "./page-answers";
import { ResultShell } from "./result-cards";
import type { Entry } from "./run-model";

// A page answer's result (page-answers.ts, PATTERNS 9.21): a title and the small frameless table of the Leads results,
// with a text link to the page that has the rest. An answer with only a link gets the link alone, under the agent's
// words.

function Cell({ c }: { c: AnswerCell }) {
  if (typeof c === "string") return <>{c}</>;
  return (
    <span className={cn(c.muted && "text-subtle-foreground")}>
      {c.text}
      {c.count && <span className="ml-1 text-subtle-foreground">{c.count}</span>}
    </span>
  );
}

function AnswerRows({ table }: { table: AnswerTable }) {
  return (
    <Table className={INLINE_TABLE}>
      <TableHeader>
        <TableRow>
          {table.columns.map((h) => (
            <TableHead key={h}>{h}</TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {table.rows.map((row, r) => (
          <TableRow key={r} className="hover:bg-transparent">
            {row.map((c, i) => (
              <TableCell key={i} className={cn("tabular-nums", i === 0 ? "max-w-44 truncate font-medium @max-md:max-w-36" : "max-w-40 truncate")}>
                <Cell c={c} />
              </TableCell>
            ))}
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

export function PageCard({ e }: { e: Extract<Entry, { t: "pageCard" }> }) {
  const link = e.link && <PageLink href={e.link.href}>{e.link.label}</PageLink>;
  if (!e.table) return link ? <div className="flex">{link}</div> : null;
  return (
    <ResultShell label={e.table.title} title={e.table.title} meta={e.table.meta} action={link}>
      <AnswerRows table={e.table} />
    </ResultShell>
  );
}

/** A follow-up row, as the thread's (Mobbin's agent, designer 2026-12-02): ↳ then the words in black (Grok), between
 *  hairlines. */
const FOLLOW = cn(SUGGEST_ROW, "text-foreground");
const Arrow = () => <CornerDownRightIcon aria-hidden />;

/**
 * The follow-ups that end a page answer (Gemini, PATTERNS 9.21), in one of three forms: confirm (the proposal as a
 * question, a "Yes" chip on the user's side, shaped like their bubble), actions or explore (↳ rows between hairlines,
 * as the thread's follow-ups, designer 2026-12-02). Only on the latest answer: once the user moves on they go, and only a proposal's
 * question stays. `delay` holds them back until the answer has streamed in.
 */
export function PageFollowView({
  e,
  lead,
  latest,
  delay,
  onPick,
}: {
  e: Extract<Entry, { t: "pageFollow" }>;
  lead: React.ReactNode;
  latest: boolean;
  delay: number;
  onPick: (item: FollowItem) => void;
}) {
  if (!latest && e.form !== "confirm") return null;
  return (
    <div
      className={cn("flex flex-col gap-2", delay > 0 && "animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none")}
      style={delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
    >
      <p className={AGENT_BUBBLE}>{lead}</p>
      {latest && e.form === "confirm" && (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            className={cn(
              USER_INK,
              "h-auto gap-1.5 hover:bg-foreground/85 hover:text-background dark:hover:bg-[color-mix(in_oklch,var(--muted),var(--foreground)_22%)] dark:hover:text-foreground"
            )}
            onClick={() => onPick(e.items[0])}
          >
            {e.items[0].text}
            <Arrow />
          </Button>
        </div>
      )}
      {e.form === "actions" && (
        <ul aria-label="Actions" className={SUGGEST_LIST}>
          {e.items.map((x) => (
            <li key={x.key}>
              <Button variant="ghost" className={FOLLOW} onClick={() => onPick(x)}>
                <Arrow />
                <span className="min-w-0">{x.text}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
      {e.form === "explore" && (
        <ul aria-label="Related questions" className={SUGGEST_LIST}>
          {e.items.map((x) => (
            <li key={x.key}>
              <Button variant="ghost" className={FOLLOW} onClick={() => onPick(x)}>
                <Arrow />
                <span className="min-w-0">{x.text}</span>
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
