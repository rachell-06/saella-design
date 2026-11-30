"use client";

import Link from "next/link";
import { BuildingIcon, ChartColumnIcon, CornerDownRightIcon, FileTextIcon, MailIcon, UsersIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DENSE, DIVIDER } from "./agent-tables";
import type { AnswerCell, AnswerTable, FollowItem } from "./page-answers";
import { ResultShell } from "./result-cards";
import type { Entry } from "./run-model";

// A page answer's card (page-answers.ts, PATTERNS 9.21): the small table in the shape of the Leads cards' (dense rows,
// thin column lines) inside a result card, with the way to the page that has the rest in its footer. An answer with
// only a link gets the button alone, under the agent's words.

const ICON = { chart: ChartColumnIcon, mail: MailIcon, file: FileTextIcon, building: BuildingIcon, users: UsersIcon } as const;

function Cell({ c }: { c: AnswerCell }) {
  if (typeof c === "string") return <>{c}</>;
  return (
    <span className={cn(c.muted && "text-muted-foreground")}>
      {c.text}
      {c.count && <span className="ml-1 text-muted-foreground">{c.count}</span>}
    </span>
  );
}

function AnswerRows({ table }: { table: AnswerTable }) {
  return (
    <Table className={cn(DENSE, "[&_th]:h-8 [&_td]:py-1.5")}>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          {table.columns.map((h, i) => (
            <TableHead key={h} className={cn(DIVIDER, i === 0 && "pl-3", i === table.columns.length - 1 && "pr-3")}>
              {h}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {table.rows.map((row, r) => (
          <TableRow key={r} className="hover:bg-transparent">
            {row.map((c, i) => (
              <TableCell
                key={i}
                className={cn(
                  DIVIDER,
                  "tabular-nums",
                  i === 0 ? "max-w-44 truncate pl-3 font-medium @max-md:max-w-36" : "max-w-40 truncate",
                  i === row.length - 1 && "pr-3"
                )}
              >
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
  const link = e.link && (
    <Button variant="outline" size="sm" asChild>
      <Link href={e.link.href}>{e.link.label}</Link>
    </Button>
  );
  if (!e.table) return link ? <div>{link}</div> : null;
  return (
    <ResultShell icon={ICON[e.table.icon]} label={e.table.title} title={e.table.title} meta={e.table.meta} footer={link}>
      <AnswerRows table={e.table} />
    </ResultShell>
  );
}

/** A follow-up's surface: white with a hairline, the brand tint on hover (no ring), body-size text. */
const FOLLOW = "h-auto rounded-xl border bg-card text-left text-sm font-normal whitespace-normal hover:bg-primary-subtle hover:text-foreground";
const Arrow = () => <CornerDownRightIcon aria-hidden className="text-muted-foreground" />;

/**
 * The follow-ups that end a page answer (Gemini, PATTERNS 9.21), in one of three forms: confirm (the proposal as a
 * question, a "Yes" chip on the user's side, shaped like their bubble), actions (2–3 full-width rows) or explore (2
 * question cards side by side). Only on the latest answer: once the user moves on they go, and only a proposal's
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
      className={cn("flex flex-col gap-2.5", delay > 0 && "animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none")}
      style={delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
    >
      <p className="leading-relaxed">{lead}</p>
      {latest && e.form === "confirm" && (
        <div className="flex justify-end">
          <Button
            variant="ghost"
            className="h-auto gap-1.5 rounded-xl bg-[color-mix(in_srgb,var(--primary-subtle)_70%,var(--card))] px-3.5 py-2 text-sm font-normal ring-1 ring-primary/10 hover:bg-primary-subtle hover:text-foreground"
            onClick={() => onPick(e.items[0])}
          >
            {e.items[0].text}
            <Arrow />
          </Button>
        </div>
      )}
      {e.form === "actions" && (
        <ul aria-label="Actions" className="flex flex-col gap-2">
          {e.items.map((x) => (
            <li key={x.key}>
              <Button variant="ghost" className={cn(FOLLOW, "min-h-10 w-full justify-between gap-3 px-3.5 py-2.5")} onClick={() => onPick(x)}>
                <span className="min-w-0">{x.text}</span>
                <Arrow />
              </Button>
            </li>
          ))}
        </ul>
      )}
      {e.form === "explore" && (
        <ul aria-label="Related questions" className="grid grid-cols-2 gap-2">
          {e.items.map((x) => (
            <li key={x.key} className="flex">
              <Button variant="ghost" className={cn(FOLLOW, "w-full flex-col items-start justify-between gap-3 p-3")} onClick={() => onPick(x)}>
                <span>{x.text}</span>
                <Arrow />
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
