"use client";

import Link from "next/link";
import { ArrowRightIcon, FileTextIcon, TableIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { closeAgentDetail, openAgentDetail } from "@/lib/mock/agent-status";
import { cn } from "@/lib/utils";
import { INLINE_TABLE } from "./agent-tables";
import { AGENT_BUBBLE, PILL, PILL_ITEM, PILL_LIST, PillCue, RecommendedTag } from "./choice-card";
import { DecidedBox, TEXT_LINK } from "./gate-card";
import { PageLink } from "./leads-cards";
import { DOC_TABLE, DOC_TABLE_FRAME, DocSection, DocSub, ModalPage, type TocItem } from "./modal-page";
import type { AnswerCell, AnswerDoc, AnswerTable, FollowItem } from "./page-answers";
import { ResultShell } from "./result-cards";
import { Rich } from "./rich-text";
import { type Entry, n } from "./run-model";

// A page answer's result (page-answers.ts, PATTERNS 9.21), in the agent's bubble under its words: a title and the small
// frameless table of the Leads results, with a text link to the page that has the rest. An answer with only a link gets
// the link alone. Anything too big for the chat (a table of more than 4 rows or 3 columns, a document of sections) is one
// compact box (gate-card DecidedBox) that opens it in full as a document in the result modal (PATTERNS 9.19 "Trả lời tự
// do").

type PageCardEntry = Extract<Entry, { t: "pageCard" }>;

/** Up to this many rows and columns a table stays in the chat (the dock is ~420px); more, it becomes the compact box. */
const INLINE_ROWS = 4;
const INLINE_COLS = 3;

/** A table's title without its trailing count ("Willing to meet · 6"): the box and the document say the count. */
const bare = (title: string) => title.replace(/ · [\d,.]+$/, "");

/** "1 row", "12 rows". */
const counted = (t: AnswerTable) => `${n(t.rows.length)} ${t.rows.length === 1 && !t.noun ? "row" : (t.noun ?? "rows")}`;
/** "12 companies"; just "12" when the title already names them ("Active campaigns · 4"), so the line fits the dock. */
const countOf = (t: AnswerTable) => {
  const noun = t.noun ?? "rows";
  return t.title.toLowerCase().includes(noun) ? n(t.rows.length) : counted(t);
};

/** What the box opens: the answer's document, or one built around its long table. */
function docOf(e: PageCardEntry): AnswerDoc | null {
  if (e.doc) return e.doc;
  const t = e.table;
  if (!t || (t.rows.length <= INLINE_ROWS && t.columns.length <= INLINE_COLS)) return null;
  return { title: bare(t.title), description: [counted(t), t.meta].filter(Boolean).join(" · "), sections: [{ title: "", table: t }] };
}

function Cell({ c }: { c: AnswerCell }) {
  if (typeof c === "string") return <>{c}</>;
  return (
    <span className={cn(c.muted && "text-subtle-foreground")}>
      {c.text}
      {c.count && <span className="ml-1 text-subtle-foreground">{c.count}</span>}
    </span>
  );
}

/** A long table in full, in the answer's document (DOC_TABLE). */
function DocTable({ table }: { table: AnswerTable }) {
  return (
    <div className={DOC_TABLE_FRAME}>
      <Table aria-label={bare(table.title)} className={DOC_TABLE}>
        <TableHeader>
          <TableRow>
            {table.columns.map((h) => (
              <TableHead key={h}>{h}</TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {table.rows.map((row, r) => (
            <TableRow key={r}>
              {row.map((c, i) => (
                <TableCell key={i} className="tabular-nums">
                  <Cell c={c} />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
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

export function PageCard({ e }: { e: PageCardEntry }) {
  const doc = docOf(e);
  // Too long for the chat: one line, "title · 12 campaigns ›"; the way to the page is in the document.
  if (doc)
    return (
      <div data-wide className="flex min-w-0 flex-col">
        <DecidedBox
          icon={e.doc ? FileTextIcon : TableIcon}
          title={doc.title}
          meta={e.doc ? `${n(e.doc.sections.length)} sections` : countOf(e.table!)}
          label={`Open ${doc.title}`}
          onClick={() => openAgentDetail(`answer:${e.id}`)}
        />
      </div>
    );
  const link = e.link && <PageLink href={e.link.href}>{e.link.label}</PageLink>;
  if (!e.table) return link ? <div className="flex">{link}</div> : null;
  return (
    <div data-wide className="flex min-w-0 flex-col">
      <ResultShell label={e.table.title} title={e.table.title} meta={e.table.meta} action={link}>
        <AnswerRows table={e.table} />
      </ResultShell>
    </div>
  );
}

/**
 * A long page answer in full, in the result modal (PATTERNS 9.19 "Mở kết quả"): its document, each section an H2 with
 * rich text, a table and H3 parts; "On this page" from 3 sections. Ends with the way to the page that has it.
 */
export function AnswerDetail({ e }: { e: PageCardEntry }) {
  const doc = docOf(e);
  if (!doc) return null;
  const id = (i: number, j?: number) => `answer-${e.id}-${i}${j === undefined ? "" : `-${j}`}`;
  const toc: TocItem[] = doc.sections.flatMap((x, i) =>
    x.title ? [{ id: id(i), title: x.title, sub: x.parts?.map((p, j) => ({ id: id(i, j), title: p.title })) }] : []
  );
  return (
    <ModalPage pill={doc.title} title={doc.title} description={doc.description} toc={toc}>
      {doc.sections.map((x, i) => {
        const body = (
          <>
            {x.text && (
              <div className="flex flex-col gap-3">
                <Rich text={x.text} rich />
              </div>
            )}
            {x.table && <DocTable table={x.table} />}
            {x.parts?.map((p, j) => (
              <DocSub key={j} id={id(i, j)} title={p.title}>
                <div className="flex flex-col gap-3">
                  <Rich text={p.text} rich />
                </div>
              </DocSub>
            ))}
          </>
        );
        return x.title ? (
          <DocSection key={i} id={id(i)} title={x.title}>
            {body}
          </DocSection>
        ) : (
          <div key={i} className="flex flex-col gap-4">
            {body}
          </div>
        );
      })}
      {e.link && (
        <div className="flex">
          <Button variant="link" className={cn(TEXT_LINK, "text-base")} asChild>
            <Link href={e.link.href} onClick={closeAgentDetail}>
              {e.link.label}
              <ArrowRightIcon aria-hidden data-icon="inline-end" />
            </Link>
          </Button>
        </div>
      )}
    </ModalPage>
  );
}

/**
 * The follow-ups that end a page answer (Gemini, PATTERNS 9.21), as Grok's quick-reply pills on the user's side
 * (designer 2026-12-02): confirm (the proposal's one answer, lit), actions or explore (one pill each). Only on the
 * latest answer: once the user moves on they go, and only a proposal's question stays. `delay` holds them back until
 * the answer has streamed in.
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
  const items = e.form === "confirm" ? e.items.slice(0, 1) : e.items;
  return (
    <div
      className={cn("flex flex-col gap-2", delay > 0 && "animate-in fade-in slide-in-from-bottom-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none")}
      style={delay > 0 ? { animationDelay: `${delay}ms` } : undefined}
    >
      <p className={AGENT_BUBBLE}>{lead}</p>
      {latest && (
        <ul aria-label={e.form === "explore" ? "Related questions" : "Actions"} className={PILL_LIST}>
          {items.map((x) => (
            <li key={x.key} className={PILL_ITEM}>
              <PillCue on={e.form === "confirm"} />
              <Button variant="outline" className={PILL} aria-current={e.form === "confirm" || undefined} onClick={() => onPick(x)}>
                <span className="min-w-0">{x.text}</span>
                {x.recommended && <RecommendedTag />}
              </Button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
