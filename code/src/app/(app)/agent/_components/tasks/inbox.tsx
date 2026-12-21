"use client";

// The inbox task (designer 2026-12-04; Inbox's "Let Saella reply" 2026-12-08): read the inbox → sort what asks
// something → draft the replies → the Review (Send N replies; See drafts: each reply editable, untickable, a Facebook
// tag optional) → each reply goes out on its own as the page that received it, a failed one retried alone → Results.
// From the agent's start page a Plan comes first; from the Inbox the click is the go-ahead, so the steps run at once.
// Rules in inbox-data.ts (PRD-12 SOC-FLOW-002): nothing is sent before the click; a message 24 hours to 7 days old is
// the user's own words; past 7 days it can't be answered.
import { useState } from "react";
import { CheckIcon, MessageSquareReplyIcon, PencilIcon, RotateCcwIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { SUPPORTED_NETWORKS, type SocialNetwork } from "@/lib/mock/social";
import { useSocial } from "@/lib/mock/social-store";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "@/app/(app)/social/_components/network-icon";
import { brand } from "@/app/(app)/social/_components/rules";
import { DOC_TABLE, DOC_TABLE_FRAME, DocSection, ModalPage } from "../modal-page";
import {
  type InboxDraft,
  type InboxMsg,
  drafted,
  freshInbox,
  inboxSummary,
  locked,
  lockedOnes,
  markNoReply,
  netWords,
  noReplyOnes,
  ownWords,
  recheckInbox,
  replies,
  replyOf,
  skipLine,
  skipped,
  tagOf,
  toSend,
  unwritten,
} from "./inbox-data";
import type { TaskDef, TaskDraft, TaskViewProps } from "./types";

const I = (d: TaskDraft) => d as InboxDraft;

const NET_RE: Partial<Record<SocialNetwork, RegExp>> = {
  facebook: /\b(facebook|fb)\b/i,
  instagram: /\b(instagram|insta|ig)\b/i,
  linkedin: /\blinked\s?in\b/i,
};

/** The networks this job holds (after an "only …" or "skip …"): the composer's examples name only these, and none
 *  when there is just one (a Facebook-only job never says "skip Instagram"). */
const netsOf = (d: InboxDraft) => SUPPORTED_NETWORKS.filter((n) => d.msgs.some((m) => m.network === n) && (!d.nets || d.nets.includes(n)));

/** Why a message can't be answered from Saella (AC-SOC-I-14, EC-SOC-21). */
const lockedWhy = (m: InboxMsg) => (m.win === "waiting" ? "waits for them to answer first" : "is more than 7 days old");

/** A typed change: shorter or fuller replies, thank the nice ones too, only or without a network. */
function change(text: string, d: InboxDraft): { next: InboxDraft; said: string } | null {
  const t = text.toLowerCase();
  const said: string[] = [];
  // Words the user wrote stay theirs.
  const keep = Object.values(d.own).some((x) => x.trim()) ? " (the ones you wrote stay)" : "";
  let next = { ...d };
  const set = (patch: Partial<InboxDraft>, words: string) => {
    next = { ...next, ...patch };
    said.push(words);
  };
  if (/\b(short|shorter|brief)\b/.test(t) && !d.short) set({ short: true }, `shorter replies${keep}`);
  if (/\b(long|longer|fuller|more detail)\b/.test(t) && d.short) set({ short: false }, `fuller replies${keep}`);
  if (/\b(thank|thanks|nice ones|everyone|all of them)\b/.test(t) && !d.thanks && !/\b(don'?t|do not|no|not)\b/.test(t)) set({ thanks: true }, "thanking the nice ones too");
  const nets = SUPPORTED_NETWORKS.filter((n) => NET_RE[n]?.test(t));
  if (nets.length && /\bonly\b/.test(t)) set({ nets }, `only ${netWords(nets)}`);
  else if (nets.length && /\b(no|not|skip|without|leave)\b/.test(t))
    set({ nets: (d.nets ?? SUPPORTED_NETWORKS).filter((n) => !nets.includes(n)) }, `leaving out ${netWords(nets)}`);
  return said.length ? { next, said: said.join(", ") } : null;
}

export const INBOX_TASK: TaskDef = {
  kind: "inbox",
  icon: MessageSquareReplyIcon,
  match: (t) => /\binbox\b/i.test(t) || (/\b(repl(y|ies)|answer|respond)\b/i.test(t) && /\b(comments?|messages?|dms?)\b/i.test(t)) || /(?:trả lời|phản hồi).*(?:bình luận|tin nhắn)/i.test(t),
  begin: () => freshInbox(),
  title: () => "Inbox replies",
  thinkSteps: () => ["Reading your inbox", "Planning the replies"],
  planSay: (d) => `${inboxSummary(I(d))}. I'll draft replies for the ${drafted(I(d)).length} that ask something and skip the spam.`,
  planRows: (d) => [
    { k: "Inbox", v: inboxSummary(I(d)), open: "list" },
    { k: "Reply to", v: `${drafted(I(d)).length} that ask something${I(d).thanks ? " or say thanks" : ""}` },
    { k: "Skip", v: skipLine(I(d)) },
    { k: "Tone", v: I(d).short ? "Short, in your voice" : "Warm and clear, in your voice" },
  ],
  planMeta: (d) => `${replies(drafted(I(d)).length)} to draft`,
  canStart: (d) => drafted(I(d)).length > 0,
  planHint: (d) => {
    const nets = netsOf(I(d));
    return `Tell me what to change, e.g. shorter, thank everyone${nets.length > 1 ? `, only ${brand(nets[0])}` : ""}`;
  },
  reviewHint: (d) => {
    const nets = netsOf(I(d));
    return `Tell me what to change, e.g. shorter${nets.length > 1 ? `, skip ${brand(nets.at(-1)!)}` : ""}`;
  },
  changeHelp: {
    plan: "I can make the replies shorter, thank the nice comments too, or keep to one network, e.g. only Facebook.",
    review: "I can make the replies shorter or leave a network out. To change one reply, use See drafts.",
  },
  knows: /\b(?:repl\w*|answer|respond|comments?|messages?|dms?|inbox|short\w*|brief|long\w*|fuller|thank\w*|nice|everyone|facebook|fb|instagram|insta|ig|linkedin|skip.*spam|ignore.*spam)\b/i,
  change: (text, d) => change(text, I(d)),
  steps: (d) => {
    const x = I(d);
    const list = drafted(x);
    const mine = list.filter(ownWords);
    return [
      { run: "Reading the inbox", done: `Read ${inboxSummary(x)}`, open: "list" },
      {
        run: "Sorting what needs an answer",
        done: `${list.length + lockedOnes(x).length} need an answer${skipped(x).length ? `, ${skipped(x).length} don't` : ""}`,
      },
      {
        run: "Drafting replies",
        done: `Drafted ${replies(list.length - mine.length)}`,
        open: "drafts",
        warns: [
          ...mine.map((m) => ({ text: `${m.author} wrote over 24 hours ago. Write this reply yourself.` })),
          ...lockedOnes(x).map((m) => ({ text: `${m.author}'s message ${lockedWhy(m)}, so it can't be answered` })),
        ],
      },
    ];
  },
  reviewSay: (d) => {
    const k = toSend(I(d)).length;
    const own = unwritten(I(d)).length;
    const ready = k ? `${k === 1 ? "1 reply is" : `${k} replies are`} ready. Nothing is sent until you press Send.` : "No reply is ticked yet.";
    return own ? `${ready} ${own === 1 ? "1 message needs" : `${own} messages need`} your own words in See drafts.` : ready;
  },
  reviewMeta: (d) => replies(toSend(I(d)).length),
  goLabel: (d) => `Send ${replies(toSend(I(d)).length)}`,
  canGo: (d) => toSend(I(d)).length > 0,
  goAction: () => "send",
  held: "Nothing is sent yet.",
  recheck: (d, ids) => recheckInbox(I(d), ids),
  blocked: { start: "No messages need a reply.", go: "No replies are ready to send." },
  previewLabel: "See drafts",
  ReviewExtra: NoReplyButton,
  sentTitle: "Replies",
  sentMeta: (_d, done, total) => (done < total ? `${done} of ${replies(total)} sent` : `${replies(total)} · sent`),
  sentIcon: MessageSquareReplyIcon,
  items: (d) => toSend(I(d)).map((m) => ({ id: m.id, name: m.author, sub: m.network })),
  failsOnce: (items) => items.find((x) => x.sub === "instagram")?.id,
  execVerb: "Sending",
  execHint: "Each reply goes out on its own",
  failWhy: (x) => `${brand(x.sub as SocialNetwork)} didn't respond`,
  result: (done, total) => (done === total ? `Sent ${replies(total)}` : `Sent ${done} of ${replies(total)}`),
  View: InboxView,
};

/** The thank-yous the agent won't answer, closed in one click (designer 2026-12-08), so they stop counting as waiting.
 *  Reads the Inbox live: once they're marked (here or there), the button goes. */
function NoReplyButton({ d }: { d: TaskDraft }) {
  const { inbox } = useSocial();
  const ids = noReplyOnes(I(d))
    .map((m) => m.id)
    .filter((id) => inbox.some((m) => m.id === id && m.status === "open"));
  if (!ids.length) return null;
  return (
    <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => markNoReply(ids)}>
      <CheckIcon data-icon="inline-start" />
      Mark {ids.length} as no reply needed
    </Button>
  );
}

function InboxView({ view, d, editable, update, exec }: TaskViewProps) {
  const id = I(d);
  if (view === "list") return <ListView d={id} />;
  if (view === "results" && exec) return <ResultsView d={id} exec={exec} />;
  return <RepliesView d={id} editable={editable && view === "preview"} update={update} />;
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

/** The reply as it goes out: the tag first when ticked, then the words. */
function Reply({ d, m }: { d: InboxDraft; m: InboxMsg }) {
  const tag = tagOf(d, m);
  const words = replyOf(d, m);
  if (!words.trim()) return <p className="rounded-xl border border-dashed p-4 text-muted-foreground">Not written yet</p>;
  return (
    <p className="rounded-xl border border-dashed p-4">
      {tag && <span className="font-medium text-primary-soft-foreground">{tag} </span>}
      {words}
    </p>
  );
}

/** Every comment and message read, and what the agent does with it. */
function ListView({ d }: { d: InboxDraft }) {
  const list = drafted(d);
  const what = (m: InboxMsg) =>
    m.spam
      ? "Skip: spam"
      : locked(m)
        ? `Can't reply: ${m.win === "waiting" ? "waiting for them" : "over 7 days old"}`
        : list.includes(m)
          ? ownWords(m)
            ? "You write this one: over 24 hours old"
            : "Draft a reply"
          : "Skip: nothing to answer";
  return (
    <ModalPage pill="Inbox" title={inboxSummary(d)} description={`${replies(list.length)} to write. The rest need no answer.`}>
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
            {d.msgs.map((m) => (
              <TableRow key={m.id}>
                <TableCell>
                  <Who m={m} />
                </TableCell>
                <TableCell>{m.text}</TableCell>
                <TableCell className={cn(!m.spam && (locked(m) || ownWords(m)) && "text-warning-soft-foreground")}>{what(m)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </ModalPage>
  );
}

/**
 * The drafted replies: what each person said (quoted), the page that answers, then the reply. While the Review waits
 * (`editable`) each can be skipped (unticked) or edited, and a Facebook comment's author tagged. A message over 24 hours
 * old has no draft: the user writes it here, or skips it.
 */
function RepliesView({ d, editable, update }: { d: InboxDraft; editable: boolean; update: TaskViewProps["update"] }) {
  const [editing, setEditing] = useState<string[]>([]);
  const list = drafted(d);
  const shut = lockedOnes(d);
  const set = (f: (x: InboxDraft) => InboxDraft) => update((x) => f(I(x)));
  const toggle = (key: "off" | "tags", id: string, on: boolean) => set((x) => ({ ...x, [key]: on ? [...x[key], id] : x[key].filter((y) => y !== id) }));
  const own = (id: string, t: string | null) =>
    set((x) => {
      const next = { ...x.own };
      if (t === null) delete next[id];
      else next[id] = t;
      return { ...x, own: next };
    });
  const k = toSend(d).length;
  return (
    <ModalPage
      pill={editable ? "Drafts" : "Replies"}
      title={replies(k)}
      description={editable ? "Ticked replies go out when you press Send." : `From ${inboxSummary(d)}.`}
      toc={list.map((m) => ({ id: `reply-${m.id}`, title: `${m.author} on ${brand(m.network)}` }))}
    >
      {list.map((m) => {
        const on = !d.off.includes(m.id);
        const write = ownWords(m);
        const edit = editable && on && (write || editing.includes(m.id));
        const box = `reply-check-${m.id}`;
        const tagBox = `reply-tag-${m.id}`;
        return (
          <DocSection key={m.id} id={`reply-${m.id}`} title={`${m.author} on ${brand(m.network)}`}>
            <div className="grid grid-cols-[minmax(0,1fr)_16rem] items-start gap-8">
              <div className={cn("flex flex-col gap-3", !on && "opacity-50")}>
                <blockquote className="border-l-2 pl-4 text-muted-foreground">
                  {m.text}
                  <span className="block text-sm">
                    {m.kind} · {m.ago}
                  </span>
                </blockquote>
                <span className="flex items-center gap-2 text-sm text-muted-foreground">
                  <NetworkIcon network={m.network} size={14} />
                  <span>
                    Replying as <span className="text-foreground">{m.page}</span>
                  </span>
                </span>
                {edit ? (
                  <Textarea
                    aria-label={`Reply to ${m.author}`}
                    autoFocus={!write}
                    value={replyOf(d, m)}
                    placeholder={write ? "Write your reply…" : undefined}
                    className="min-h-28 text-base leading-relaxed md:text-base"
                    onChange={(e) => own(m.id, e.target.value)}
                  />
                ) : (
                  <Reply d={d} m={m} />
                )}
              </div>
              <div className="flex flex-col gap-3 text-[15px]">
                {write && <p className="text-warning-soft-foreground">Over 24 hours ago. Reply in your own words, no promotions.</p>}
                {editable && (
                  <>
                    <div className="flex items-center gap-2.5">
                      <Checkbox id={box} checked={on} onCheckedChange={(v) => toggle("off", m.id, v !== true)} />
                      <Label htmlFor={box} className="text-[15px] font-normal">
                        Send this reply
                      </Label>
                    </div>
                    {on && m.tag && (
                      <div className="flex items-center gap-2.5">
                        <Checkbox id={tagBox} checked={d.tags.includes(m.id)} onCheckedChange={(v) => toggle("tags", m.id, v === true)} />
                        <Label htmlFor={tagBox} className="text-[15px] font-normal">
                          Tag {m.author}
                        </Label>
                      </div>
                    )}
                    {on && !write && (
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          aria-pressed={edit}
                          onClick={() => setEditing((e) => (edit ? e.filter((x) => x !== m.id) : [...e, m.id]))}
                        >
                          {!edit && <PencilIcon data-icon="inline-start" />}
                          {edit ? "Done" : "Edit reply"}
                        </Button>
                        {d.own[m.id] !== undefined && (
                          <Button variant="ghost" size="sm" className="text-muted-foreground" onClick={() => own(m.id, null)}>
                            <RotateCcwIcon data-icon="inline-start" />
                            Use Saella&apos;s draft
                          </Button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </div>
            </div>
          </DocSection>
        );
      })}
      {shut.length > 0 && (
        <DocSection title="Can't be answered">
          {shut.map((m) => (
            <p key={m.id}>
              {m.author}&apos;s message {lockedWhy(m)}.
            </p>
          ))}
        </DocSection>
      )}
    </ModalPage>
  );
}

const STATE_WORD = { queued: "Waiting", running: "Sending", done: "Sent", failed: "Didn't go out" } as const;

function ResultsView({ d, exec }: { d: InboxDraft; exec: NonNullable<TaskViewProps["exec"]> }) {
  const sent = exec.items.filter((x) => exec.states[x.id] === "done").length;
  return (
    <ModalPage pill="Results" title={INBOX_TASK.result(sent, exec.items.length, d)} description="Each reply went out as the page that got the comment or message.">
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
                const m = d.msgs.find((y) => y.id === x.id)!;
                const s = exec.states[x.id];
                const tag = tagOf(d, m);
                return (
                  <TableRow key={x.id}>
                    <TableCell>
                      <Who m={m} />
                    </TableCell>
                    <TableCell>
                      {tag && <span className="font-medium text-primary-soft-foreground">{tag} </span>}
                      {replyOf(d, m)}
                    </TableCell>
                    <TableCell className={cn(s === "failed" && "text-destructive-soft-foreground")}>{STATE_WORD[s]}</TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DocSection>
      {lockedOnes(d).length > 0 && (
        <DocSection title="Not sent">
          {lockedOnes(d).map((m) => (
            <p key={m.id}>
              {m.author}&apos;s message {lockedWhy(m)}.
            </p>
          ))}
        </DocSection>
      )}
    </ModalPage>
  );
}
