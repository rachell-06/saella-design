"use client";

// The inbox task (designer 2026-12-04): Plan → read the inbox → sort what asks something → draft the replies → the
// Review (Send N replies; Preview: each reply editable, untickable) → each reply goes out on its own, a failed one
// retried alone → Results. Rules in inbox-data.ts (PRD-12 SOC-FLOW-002): nothing is sent before the click, a message
// past the 24-hour window shows as blocked with its reason.
import { useState } from "react";
import { MessageSquareReplyIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { SUPPORTED_NETWORKS, type SocialNetwork } from "@/lib/mock/social";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "@/app/(app)/social/_components/network-icon";
import { brand } from "@/app/(app)/social/_components/rules";
import { DOC_TABLE, DOC_TABLE_FRAME, DocSection, ModalPage } from "../modal-page";
import {
  INBOX_MSGS,
  INBOX_SUMMARY,
  type InboxDraft,
  type InboxMsg,
  closedOnes,
  drafted,
  freshInbox,
  netWords,
  replies,
  replyOf,
  skipLine,
  skipped,
  toSend,
} from "./inbox-data";
import type { TaskDef, TaskDraft, TaskViewProps } from "./types";

const I = (d: TaskDraft) => d as InboxDraft;
const byId = (id: string) => INBOX_MSGS.find((m) => m.id === id)!;

const NET_RE: Partial<Record<SocialNetwork, RegExp>> = {
  facebook: /\b(facebook|fb)\b/i,
  instagram: /\b(instagram|insta|ig)\b/i,
  linkedin: /\blinked\s?in\b/i,
};

/** A typed change: shorter or fuller replies, thank the nice ones too, only or without a network. */
function change(text: string, d: InboxDraft): { next: InboxDraft; said: string } | null {
  const t = text.toLowerCase();
  const said: string[] = [];
  let next = { ...d };
  const set = (patch: Partial<InboxDraft>, words: string) => {
    next = { ...next, ...patch };
    said.push(words);
  };
  if (/\b(short|shorter|brief)\b/.test(t) && !d.short) set({ short: true, own: {} }, "shorter replies");
  if (/\b(long|longer|fuller|more detail)\b/.test(t) && d.short) set({ short: false, own: {} }, "fuller replies");
  if (/\b(thank|thanks|nice ones|everyone|all of them)\b/.test(t) && !d.thanks) set({ thanks: true }, "thanking the nice ones too");
  const nets = SUPPORTED_NETWORKS.filter((n) => NET_RE[n]?.test(t));
  if (nets.length && /\bonly\b/.test(t)) set({ nets }, `only ${netWords(nets)}`);
  else if (nets.length && /\b(no|not|skip|without|leave)\b/.test(t))
    set({ nets: (d.nets ?? SUPPORTED_NETWORKS).filter((n) => !nets.includes(n)) }, `leaving out ${netWords(nets)}`);
  return said.length ? { next, said: said.join(", ") } : null;
}

export const INBOX_TASK: TaskDef = {
  kind: "inbox",
  icon: MessageSquareReplyIcon,
  match: (t) => /\binbox\b/i.test(t) || (/\b(repl(y|ies)|answer|respond)\b/i.test(t) && /\b(comments?|messages?|dms?)\b/i.test(t)),
  begin: () => freshInbox(),
  title: () => "Inbox replies",
  thinkSteps: () => ["Reading your inbox", "Planning the replies"],
  planSay: (d) =>
    `${INBOX_SUMMARY}. I'll draft replies for the ${drafted(I(d)).length} that ask something and skip the spam.`,
  planRows: (d) => [
    { k: "Inbox", v: INBOX_SUMMARY, open: "list" },
    { k: "Reply to", v: `${drafted(I(d)).length} that ask something${I(d).thanks ? " or say thanks" : ""}` },
    { k: "Skip", v: skipLine(I(d)) },
    { k: "Tone", v: I(d).short ? "Short, in your voice" : "Warm and clear, in your voice" },
  ],
  planMeta: (d) => `${replies(drafted(I(d)).length)} to draft`,
  canStart: (d) => drafted(I(d)).length > 0,
  planHint: "Tell me what to change, e.g. shorter, thank everyone, only Facebook",
  reviewHint: "Tell me what to change, e.g. shorter, skip Instagram",
  changeHelp: {
    plan: "I can make the replies shorter, thank the nice comments too, or keep to one network, e.g. only Facebook.",
    review: "I can make the replies shorter or leave a network out. To change one reply, use Preview.",
  },
  change: (text, d) => change(text, I(d)),
  steps: (d) => {
    const n = drafted(I(d)).length;
    const closed = closedOnes(I(d));
    return [
      { run: "Reading the inbox", done: `Read ${INBOX_MSGS.length} new comments and messages`, open: "list" },
      { run: "Sorting what needs an answer", done: `Sorted: ${n} need an answer, ${skipped(I(d)).length} don't` },
      {
        run: "Drafting replies",
        done: `Drafted ${replies(n)}`,
        open: "drafts",
        warns: closed.map((m) => ({ text: `${m.author}'s message is past the 24-hour window, so it can't be answered here` })),
      },
    ];
  },
  reviewSay: (d) => {
    const k = toSend(I(d)).length;
    return k ? `${k === 1 ? "1 reply is" : `${k} replies are`} ready. Nothing is sent until you press Send.` : "No reply is ticked. Tick one in Preview.";
  },
  reviewMeta: (d) => replies(toSend(I(d)).length),
  goLabel: (d) => `Send ${replies(toSend(I(d)).length)}`,
  canGo: (d) => toSend(I(d)).length > 0,
  sentTitle: "Replies",
  sentMeta: (d) => `${replies(toSend(I(d)).length)} · sent`,
  sentIcon: MessageSquareReplyIcon,
  items: (d) => toSend(I(d)).map((m) => ({ id: m.id, name: m.author, sub: m.network })),
  failsOnce: (items) => items.find((x) => byId(x.id).network === "instagram")?.id,
  execVerb: "Sending",
  execHint: "Each reply goes out on its own",
  failWhy: (x) => `${brand(x.sub as SocialNetwork)} didn't respond`,
  result: (done, total) => (done === total ? `Sent ${replies(total)}` : `Sent ${done} of ${replies(total)}`),
  View: InboxView,
};

function InboxView({ view, d, editable, update, exec }: TaskViewProps) {
  const id = I(d);
  if (view === "list") return <ListView d={id} />;
  if (view === "results" && exec) return <ResultsView d={id} exec={exec} />;
  return <RepliesView d={id} editable={editable && view === "preview"} title={view === "preview" ? "Preview" : "Drafts"} update={update} />;
}

function Who({ m }: { m: InboxMsg }) {
  return (
    <span className="flex items-start gap-2.5">
      <NetworkIcon network={m.network} size={18} />
      <span>
        {m.author}
        <span className="text-muted-foreground">
          {" "}
          · {m.kind} on {m.page}
        </span>
      </span>
    </span>
  );
}

/** Every new comment and message, and what the agent does with it. */
function ListView({ d }: { d: InboxDraft }) {
  const what = (m: InboxMsg) =>
    m.spam ? "Skip: spam" : m.closed ? "Can't reply: past the 24-hour window" : drafted(d).includes(m) ? "Draft a reply" : "Skip: nothing to answer";
  return (
    <ModalPage pill="Inbox" title={INBOX_SUMMARY} description={`${replies(drafted(d).length)} to draft. The rest need no answer.`}>
      <div className={DOC_TABLE_FRAME}>
        <Table className={DOC_TABLE}>
          <TableHeader>
            <TableRow>
              <TableHead>From</TableHead>
              <TableHead>Said</TableHead>
              <TableHead>Saella</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {INBOX_MSGS.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <Who m={m} />
                </TableCell>
                <TableCell>{m.text}</TableCell>
                <TableCell className={cn(m.closed && "text-warning-soft-foreground")}>{what(m)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ModalPage>
  );
}

/**
 * The drafted replies: what each person said (quoted), then the reply. In the Review's Preview (`editable`) each can be
 * unticked or edited; a message past the 24-hour window stays, unticked and locked, with the reason.
 */
function RepliesView({ d, editable, title, update }: { d: InboxDraft; editable: boolean; title: string; update: TaskViewProps["update"] }) {
  const [editing, setEditing] = useState<string[]>([]);
  const list = drafted(d);
  const set = (f: (x: InboxDraft) => InboxDraft) => update((x) => f(I(x)));
  const tick = (id: string, on: boolean) => set((x) => ({ ...x, off: on ? x.off.filter((y) => y !== id) : [...x.off, id] }));
  const own = (id: string, t: string | null) =>
    set((x) => {
      const next = { ...x.own };
      if (t === null) delete next[id];
      else next[id] = t;
      return { ...x, own: next };
    });
  return (
    <ModalPage
      pill={title}
      title={replies(toSend(d).length)}
      description={editable ? "Ticked replies go out when you press Send." : `Drafted from ${INBOX_SUMMARY}.`}
      toc={list.map((m) => ({ id: `reply-${m.id}`, title: `${m.author} on ${brand(m.network)}` }))}
    >
      {list.map((m) => {
        const on = !m.closed && !d.off.includes(m.id);
        const edit = editable && on && editing.includes(m.id);
        const box = `reply-check-${m.id}`;
        return (
          <DocSection key={m.id} id={`reply-${m.id}`} title={`${m.author} on ${brand(m.network)}`}>
            <div className="grid grid-cols-[minmax(0,1fr)_16rem] items-start gap-8">
              <div className={cn("flex flex-col gap-3", !on && "opacity-50")}>
                <blockquote className="border-l-2 pl-4 text-muted-foreground">
                  {m.text}
                  <span className="block text-sm">
                    {m.kind} on {m.page} · {m.ago}
                  </span>
                </blockquote>
                {edit ? (
                  <Textarea
                    aria-label={`Reply to ${m.author}`}
                    autoFocus
                    value={replyOf(d, m)}
                    className="min-h-28 text-base leading-relaxed md:text-base"
                    onChange={(e) => own(m.id, e.target.value)}
                  />
                ) : (
                  <p className="rounded-xl border border-dashed p-4">{replyOf(d, m)}</p>
                )}
              </div>
              <div className="flex flex-col gap-3 text-[15px]">
                {m.closed ? (
                  <p className="text-warning-soft-foreground">Past the 24-hour window. Reply on {brand(m.network)} instead.</p>
                ) : (
                  editable && (
                    <>
                      <div className="flex items-center gap-2.5">
                        <Checkbox id={box} checked={on} onCheckedChange={(v) => tick(m.id, v === true)} />
                        <Label htmlFor={box} className="text-[15px] font-normal">
                          Send this reply
                        </Label>
                      </div>
                      {on && (
                        <div className="flex flex-wrap items-center gap-3">
                          <Button
                            variant="outline"
                            size="sm"
                            aria-pressed={edit}
                            onClick={() => setEditing((e) => (edit ? e.filter((x) => x !== m.id) : [...e, m.id]))}
                          >
                            {edit ? "Done" : "Edit reply"}
                          </Button>
                          {d.own[m.id] !== undefined && (
                            <Button variant="link" className="h-auto border-0 p-0 text-[15px] text-muted-foreground" onClick={() => own(m.id, null)}>
                              Use Saella&apos;s draft
                            </Button>
                          )}
                        </div>
                      )}
                    </>
                  )
                )}
              </div>
            </div>
          </DocSection>
        );
      })}
    </ModalPage>
  );
}

const STATE_WORD = { queued: "Waiting", running: "Sending", done: "Sent", failed: "Didn't go out" } as const;

function ResultsView({ d, exec }: { d: InboxDraft; exec: NonNullable<TaskViewProps["exec"]> }) {
  const sent = exec.items.filter((x) => exec.states[x.id] === "done").length;
  return (
    <ModalPage pill="Results" title={INBOX_TASK.result(sent, exec.items.length, d)} description="Each reply went out under its page's name.">
      <DocSection title="Replies">
        <div className={DOC_TABLE_FRAME}>
          <Table className={DOC_TABLE}>
            <TableHeader>
              <TableRow>
                <TableHead>To</TableHead>
                <TableHead>Reply</TableHead>
                <TableHead>Status</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exec.items.map((x) => {
                const m = byId(x.id);
                const s = exec.states[x.id];
                return (
                  <TableRow key={x.id}>
                    <TableCell>
                      <Who m={m} />
                    </TableCell>
                    <TableCell>{replyOf(d, m)}</TableCell>
                    <TableCell className={cn(s === "failed" && "text-destructive-soft-foreground")}>{STATE_WORD[s]}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DocSection>
      {closedOnes(d).length > 0 && (
        <DocSection title="Not sent">
          {closedOnes(d).map((m) => (
            <p key={m.id}>
              {m.author}&apos;s message is past the 24-hour window. Reply on {brand(m.network)} instead.
            </p>
          ))}
        </DocSection>
      )}
    </ModalPage>
  );
}
