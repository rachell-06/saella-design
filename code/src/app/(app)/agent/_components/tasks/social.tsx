"use client";

// The social task (moved from the /social/post-3 draft into /agent, designer 2026-12-04): Plan (Post · Where · When ·
// Cost) → write the post → fit it to each page → check each page (a failed check blocks only its page,
// BR-RULE-SOC-05) → the Review (Publish now / Schedule; Preview shows each network's real preview, where a page can be
// left out or its words edited) → each page goes out on its own, a failed one retried alone (EC-SOC-03) → Results.
// What the chat only points to opens in the result modal, in ModalPage's document layout; neutral colours only.
import { useRef, useState } from "react";
import Link from "next/link";
import { ArrowRightIcon, ArrowUpRightIcon, ImageIcon, SendIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { closeAgentDetail } from "@/lib/mock/agent-status";
import { CURRENT_USER, NOW } from "@/lib/mock/constants";
import { SUPPORTED_NETWORKS, type SocialAccount, type SocialMedia, type SocialTarget, socialAccounts } from "@/lib/mock/social";
import { newId, socialActions, socialNow, useSocial } from "@/lib/mock/social-store";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "@/app/(app)/social/_components/network-icon";
import { PostPreview, type PreviewMedia } from "@/app/(app)/social/_components/post-preview";
import { brand } from "@/app/(app)/social/_components/rules";
import { MediaTile, when as whenLabel } from "@/app/(app)/social/_components/shared";
import { adapt, blockedReason, problemsOf } from "@/app/(app)/social/_components/adapt";
import { TEXT_LINK } from "../gate-card";
import { Callout, DOC_TABLE, DOC_TABLE_FRAME, DocSection, ModalPage } from "../modal-page";
import {
  type SocialDraft,
  NO_OTHER_TIME,
  POST_COST,
  atOf,
  chosenOf,
  collectionLine,
  fitCollection,
  newCollectionName,
  pagesOf,
  pagesPhrase,
  planSentence,
  plural,
  postLine,
  postText,
  problemsLeft,
  readChange,
  readWhen,
  readyOf,
  reviewSentence,
  shortSlot,
  slotOf,
  whenOf,
} from "./social-flow";
import { addedLine, BASE_STYLE, clarify, isThin, namedNets, readIntent, suggestPages } from "./social-write";
import type { ExecItem, ItemState, StepCtx, TaskDef, TaskDraft, TaskViewProps } from "./types";

/** The pages as Accounts has them now, one connected this session included; one removed since stays known by name. */
const known = new Map<number, SocialAccount>(socialAccounts.map((a) => [a.id, a]));
function accounts(): SocialAccount[] {
  for (const a of socialNow().accounts) known.set(a.id, a);
  return [...known.values()];
}
const S = (d: TaskDraft) => d as SocialDraft;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1);

/** Asks for a post: the words of posting, promoting, a supported network's name (SUPPORTED_NETWORKS). */
const SOCIAL_RE = /\b(post|posts|promo|promote|promotion|social|facebook|instagram|linkedin|tiktok)\b|đăng (?:bài|lên)/i;

/** A list in words: "Facebook, Instagram or LinkedIn". */
const orList = (list: string[]) => (list.length > 1 ? `${list.slice(0, -1).join(", ")} or ${list.at(-1)}` : list.join(""));

function begin(text: string): SocialDraft {
  const intent = readIntent(text);
  const nets = namedNets(text);
  const on = accounts().filter((a) => !offNow(a.id));
  const { picked, why } = suggestPages(intent, false, on, nets);
  // A network named that can't be posted to: said, with what can be. Never another one in its place.
  const usable = SUPPORTED_NETWORKS.filter((n) => on.some((a) => a.network === n && !blockedReason(a)));
  const closed = nets.want.filter((n) => !usable.includes(n));
  const cant = [
    closed.length ? `${orList(closed.map(brand)).replace(" or ", " and ")} ${closed.length > 1 ? "aren't" : "isn't"} connected right now.` : "",
    nets.no.length ? `I can't post to ${orList(nets.no.map(brand))} yet.` : "",
  ].filter(Boolean);
  if (nets.no.length && !nets.want.length) picked.length = 0;
  const note = [...cant];
  if (cant.length && !picked.length) note.push(usable.length ? `I can post to ${orList(usable.map(brand))} instead. Tell me which.` : "Connect a page in Accounts first.");
  // Only a time the command asks for: "our Saturday workshop" is what the post is about.
  const time = intent.exact ? readWhen(text.replace(intent.exact, " ")) : readWhen(text);
  const asked = /\b(?:schedule|publish|post it|post this)\b/i.test(text);
  if (time === "other" && asked) note.push(NO_OTHER_TIME);
  if (!intent.exact && intent.percent === null && /\b(?:discount|promo|deal|sale|% off|special offer)\b/i.test(text) && !/\b(?:no|without)\s+(?:a\s+)?(?:discount|promo|deal|sale)\b/i.test(text))
    note.push("You didn't say how much off, so the post has no discount. Tell me, e.g. 15% off.");
  const when = time === "now" ? "now" : "suggested";
  const { collections, posts } = socialNow();
  return { kind: "social", intent, style: intent.exact ? { ...BASE_STYLE, hashtags: false } : BASE_STYLE, media: [], picked, why, dropped: [], when, own: {}, collectionId: fitCollection(text, collections, posts), note: note.join(" ") || undefined };
}

/** The post's media as the user adds it (Add photo, Add video): every page that takes it gets it. */
function AddMedia({ kind, update, size = "xs" }: { kind: "image" | "video"; update: StepCtx["update"]; size?: "xs" | "sm" }) {
  const ref = useRef<HTMLInputElement>(null);
  const add = (files: FileList | null) => {
    if (!files?.length) return;
    const added = Array.from(files).map((f): SocialMedia => ({ kind: f.type.startsWith("video/") ? "video" : "image", url: URL.createObjectURL(f) }));
    update((d) => ({ ...S(d), media: [...S(d).media, ...added] }));
  };
  return (
    <>
      <Button variant="outline" size={size} className={cn(size === "xs" && "-my-0.5 text-foreground")} onClick={() => ref.current?.click()}>
        <ImageIcon data-icon="inline-start" />
        {kind === "video" ? "Add video" : "Add photo"}
      </Button>
      <input
        ref={ref}
        type="file"
        accept={kind === "video" ? "video/*" : "image/*"}
        multiple
        aria-label={kind === "video" ? "Add video" : "Add photo"}
        className="hidden"
        onChange={(e) => {
          add(e.target.files);
          e.target.value = "";
        }}
      />
    </>
  );
}

/** The post each agent run made in Posts, by the draft it went out with (the run's own copy). */
const POST_OF = new WeakMap<TaskDraft, number>();

/**
 * The agent's post in Posts (H5, QC 2026-12-07): written the moment the Review's click schedules or publishes it, then
 * kept in step with each page as it goes out (live, failed, retried). One post per run, same id on every call. Called
 * by the run hook (use-agent-run.ts) whenever the execution moves. `stopped`: the pages not out yet read "Cancelled", the
 * app's word for a post the user stopped (post-ops.ts), not "Sending" for good; Continue puts them back to sending. A
 * page taken off the execution keeps what Posts says about it.
 */
export function syncSocialPost(d: SocialDraft, items: ExecItem[], states: Record<string, ItemState>, stopped = false) {
  let id = POST_OF.get(d);
  const old = id === undefined ? undefined : socialNow().posts.find((p) => p.id === id);
  // Deleted in Posts meanwhile: it stays deleted.
  if (!items.length || (id !== undefined && !old)) return;
  if (id === undefined) {
    id = newId();
    POST_OF.set(d, id);
  }
  const at = atOf(d);
  const now = NOW;
  const body = postText(d);
  // Every post has a collection (designer 2026-12-09): the plan's, else the one this post already went in, else the
  // best fit now (the plan's was deleted meanwhile), else a new one named after the post.
  const { collections, posts } = socialNow();
  const exists = (c: number | null | undefined): c is number => c != null && collections.some((x) => x.id === c);
  const had = old?.collectionId;
  const collectionId = exists(d.collectionId)
    ? d.collectionId
    : exists(had)
      ? had
      : (fitCollection(d.intent.text, collections, posts) ?? socialActions.addCollection(newCollectionName(d)));
  socialActions.savePost({
    id,
    collectionId,
    title: null,
    createdBy: CURRENT_USER,
    createdAt: now,
    scheduledAt: at ?? now,
    body,
    media: d.media,
    targets: [
      ...(old?.targets.filter((t) => !items.some((x) => x.id === String(t.accountId))) ?? []),
      ...items.map((x, i): SocialTarget => {
        const a = accounts().find((y) => String(y.id) === x.id)!;
        const text = d.own[a.id] ?? adapt(a.network, body, d.media).text;
        const st = states[x.id];
        const live = !at && st === "done";
        return {
          id: old?.targets.find((t) => t.accountId === a.id)?.id ?? id * 10 + i,
          accountId: a.id,
          network: a.network,
          status: at ? "queued" : live ? "published" : st === "failed" ? "failed" : stopped ? "cancelled" : "publishing",
          issue: !at && st === "failed" ? "timeout" : null,
          bodyOverride: text !== body ? text : null,
          publishedAt: live ? now : null,
          permalink: live ? `https://www.${a.network}.com/northwind/${id}${i}` : null,
          metrics: null,
        };
      }),
    ],
  });
}

/** The page can't take a post right now: disconnected since, or no permission. Read from Accounts, not the plan's copy. */
const offNow = (id: number) => {
  const a = socialNow().accounts.find((x) => x.id === id);
  return !a || !!blockedReason(a);
};

/** Just before the pages go (Schedule, Publish now, Continue, Retry): a page disconnected meanwhile is left out, and so is
 *  one already dealt with in Posts (the post deleted, or the page put back on the schedule there). */
function recheck(d: SocialDraft, ids: string[]) {
  const id = POST_OF.get(d);
  const post = id === undefined ? undefined : socialNow().posts.find((p) => p.id === id);
  const deleted = id !== undefined && !post;
  const off = ids.filter((x) => offNow(Number(x)));
  const moved = ids.filter((x) => !off.includes(x) && (deleted || ["queued", "published"].includes(post?.targets.find((t) => String(t.accountId) === x)?.status ?? "")));
  const gone = [...off, ...moved];
  if (!gone.length) return null;
  const one = off.length === 1;
  const name = one ? pagesPhrase(accounts().filter((a) => String(a.id) === off[0])) : plural(off.length, "page");
  const said = [
    off.length && `${name} ${one ? "isn't" : "aren't"} connected any more, so I left ${one ? "it" : "them"} out.`,
    moved.length && (deleted ? "This post was deleted in Posts, so I've left it there." : "You changed this post in Posts, so I left those pages as they are."),
  ];
  return { gone, next: { ...d, picked: d.picked.filter((p) => !gone.includes(String(p))) }, said: said.filter(Boolean).join(" ") };
}

export const SOCIAL_TASK: TaskDef = {
  kind: "social",
  icon: SendIcon,
  match: (t) => SOCIAL_RE.test(t) && !/\bemail/i.test(t),
  clarify: (t) => {
    if (!isThin(t)) return null;
    const q = clarify(t);
    return { say: q.question, options: q.options };
  },
  begin,
  title: (d) => (S(d).intent.product ? `${cap(S(d).intent.product!.name)} post` : "Social post"),
  thinkSteps: () => ["Reading what you want", "Checking what worked on your pages", "Planning the post"],
  planSay: (d) => planSentence(S(d), accounts()),
  planRows: (d) => [
    { k: "Post", v: `${postLine(S(d))}${S(d).media.length ? ` · ${plural(S(d).media.length, "picture")}` : ""}` },
    { k: "Where", v: pagesPhrase(chosenOf(S(d), accounts())), open: "where" },
    { k: "When", v: whenOf(S(d)) },
    { k: "Collection", v: collectionLine(S(d), socialNow().collections) },
    { k: "Cost", v: plural(POST_COST, "credit") },
  ],
  planMeta: (d) => `${plural(chosenOf(S(d), accounts()).length, "page")} · ${slotOf(S(d))}`,
  cost: () => POST_COST,
  canStart: (d) => chosenOf(S(d), accounts()).length > 0,
  planHint: "Tell me what to change, e.g. post now, only Facebook, no discount",
  reviewHint: "Tell me what to change, e.g. shorter, no hashtags",
  changeHelp: {
    plan: "I can change where, when, the offer or the collection here, e.g. post now, only Facebook, no discount.",
    review: "I can change the wording, the pages or the time here, e.g. shorter or only Facebook. To edit one page by hand, use Preview.",
  },
  knows: /\b(?:post|publish|promote|announce|schedule|now|today|tomorrow|tonight|\w+day|week|month|facebook|fb|instagram|insta|ig|linkedin|youtube|tiktok|threads|pages?|hashtags?|emojis?|short\w*|long\w*|playful|fun|discount|offer|off|price|collection|pictures?|photos?|images?)\b|%/i,
  change: (text, d) => {
    const r = readChange(text, S(d), accounts(), socialNow().collections);
    if (!r || !("next" in r)) return r;
    const off = r.next.picked.find((id) => !S(d).picked.includes(id) && offNow(id));
    if (off) return { refuse: `${brand(accounts().find((a) => a.id === off)!.network)} isn't connected right now. Reconnect it in Accounts first.` };
    return { next: r.next, said: r.said };
  },
  steps: (d, { live, update }) => {
    const pages = pagesOf(S(d), accounts());
    const left = problemsLeft(pages);
    return [
      { run: "Writing the post", done: "Wrote the post", open: "post" },
      { run: `Fitting it to ${plural(pages.length, "page")}`, done: `Fitted to ${plural(pages.length, "page")}`, open: "pages" },
      {
        run: "Checking each page",
        done: left.length ? `Checked ${plural(pages.length, "page")}` : `Checks passed on ${plural(readyOf(pages).length, "page")}`,
        warns: left.map((p) => ({
          text: live ? p.text : `${p.text} · left out`,
          fix: live && p.add ? <AddMedia kind={p.add} update={update} /> : undefined,
        })),
      },
    ];
  },
  reviewSay: (d) => reviewSentence(S(d), accounts()),
  reviewMeta: (d) => {
    const pages = pagesOf(S(d), accounts());
    const ready = readyOf(pages).length;
    return `${ready < pages.length ? `${ready} of ${plural(pages.length, "page")}` : plural(pages.length, "page")} · ${slotOf(S(d))}`;
  },
  goLabel: (d) => (S(d).when === "now" ? "Publish now" : "Schedule"),
  canGo: (d) => readyOf(pagesOf(S(d), accounts())).length > 0,
  goAction: (d) => (S(d).when === "now" ? "publish" : "schedule"),
  held: "Nothing is posted yet.",
  recheck: (d, ids) => recheck(S(d), ids),
  blocked: { start: "Pick a page first.", go: "No page is ready to post." },
  sentTitle: "Post",
  sentMeta: (d, done, total) => (done < total ? `${done} of ${plural(total, "page")} published` : `${plural(total, "page")} · ${S(d).when === "now" ? "published" : "scheduled"}`),
  sentIcon: SendIcon,
  later: (d) => {
    const at = atOf(S(d));
    if (!at) return undefined;
    return `Scheduled for ${shortSlot(at)} on ${plural(readyOf(pagesOf(S(d), accounts())).length, "page")}`;
  },
  // The pages that passed their checks go out on the click (no teammate approval, PRD-12 US-SOC-A dropped 2026-12-08).
  items: (d) => readyOf(pagesOf(S(d), accounts())).map((p) => ({ id: String(p.a.id), name: p.a.name, sub: p.a.network })),
  // The café page (or the last of several) fails once, so Retry shows (EC-SOC-03).
  failsOnce: (items) => (items.length > 1 ? (items.find((x) => x.id === "12") ?? items.at(-1)!).id : undefined),
  execVerb: "Publishing",
  execHint: "Each page goes out on its own",
  failWhy: (x) => `${brand(x.sub as SocialAccount["network"])} didn't respond`,
  result: (done, total) => (done === total ? `Live on ${plural(total, "page")}` : `Live on ${done} of ${plural(total, "page")}`),
  View: SocialView,
};

function SocialView({ view, d, editable, update, exec }: TaskViewProps) {
  const sd = S(d);
  if (view === "where") return <WhereView d={sd} />;
  if (view === "post") return <PostView d={sd} editable={editable} update={update} />;
  if (view === "results" && exec) return <ResultsView d={sd} exec={exec} />;
  return <PagesView d={sd} editable={editable} title={view === "preview" ? "Preview" : "Pages"} update={update} />;
}

/** "See list" on the Plan: the pages it goes to and why, then the ones left out and why. */
function WhereView({ d }: { d: SocialDraft }) {
  const chosen = chosenOf(d, accounts());
  const others = accounts().filter((a) => !chosen.includes(a));
  const table = (list: SocialAccount[], why: (a: SocialAccount) => string) => (
    <div className={DOC_TABLE_FRAME}>
      <Table className={DOC_TABLE}>
        <TableHeader>
          <TableRow>
            <TableHead>Page</TableHead>
            <TableHead>Why</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {list.map((a) => (
            <TableRow key={a.id}>
              <TableCell>
                <PageName a={a} />
              </TableCell>
              <TableCell>{why(a)}</TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
  return (
    <ModalPage pill="Pages" title={pagesPhrase(chosen)} description={whenOf(d)}>
      <DocSection title="Posting to">{table(chosen, (a) => d.why[a.id] || "Your page")}</DocSection>
      {others.length > 0 && (
        <DocSection title="Not this time">
          {table(others, (a) => {
            const b = blockedReason(a);
            return b ? (b.fix ? `${b.text} · ${b.fix} in Accounts` : b.text) : d.dropped.includes(a.id) ? "You left it out" : d.why[a.id] || "Not picked";
          })}
        </DocSection>
      )}
    </ModalPage>
  );
}

function PageName({ a }: { a: { network: SocialAccount["network"]; name: string } }) {
  return (
    <span className="flex items-center gap-2.5">
      <NetworkIcon network={a.network} size={18} />
      <span>
        {a.name} <span className="text-muted-foreground">· {brand(a.network)}</span>
      </span>
    </span>
  );
}

/** "Wrote the post · Details": the words as Saella wrote them, before each network's changes. The line Saella added
 *  (not from the user's words) is marked, so it is checked before anything goes out. Its collection sits above the
 *  words; before it goes out (`editable`) it can be changed here. */
function PostView({ d, editable, update }: { d: SocialDraft; editable: boolean; update: TaskViewProps["update"] }) {
  const { collections } = useSocial();
  const text = postText(d);
  const added = addedLine(d.intent, d.style);
  const at = added ? text.indexOf(added) : -1;
  const picked = collections.some((c) => c.id === d.collectionId) ? String(d.collectionId) : undefined;
  return (
    <ModalPage pill="Post" title={`${d.intent.product ? cap(d.intent.product.name) : "Studio news"} post`} description={postLine(d)}>
      <div className="flex flex-col gap-4">
        <div className="flex items-center gap-3 text-[15px]">
          <Label htmlFor="agent-post-collection" className="text-[15px] font-normal text-muted-foreground">
            Collection
          </Label>
          {editable && collections.length > 0 ? (
            <Select value={picked} onValueChange={(v) => update((x) => ({ ...S(x), collectionId: Number(v) }))}>
              <SelectTrigger id="agent-post-collection" className="w-64">
                <SelectValue placeholder="Select a collection" />
              </SelectTrigger>
              <SelectContent>
                {collections.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <span id="agent-post-collection">{collectionLine(d, collections)}</span>
          )}
        </div>
        <p className="rounded-xl border border-border/70 p-5 whitespace-pre-line">
          {at < 0 ? (
            text
          ) : (
            <>
              {text.slice(0, at)}
              <mark className="rounded-sm bg-warning-soft px-0.5 text-foreground">{added}</mark>
              {text.slice(at + added!.length)}
            </>
          )}
        </p>
        {at >= 0 && <p className="text-muted-foreground">Marked: a line Saella added. Check it&apos;s true, or ask for a shorter post.</p>}
        {d.media.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {d.media.map((m) => (
              <MediaTile key={m.url} media={m} className="size-24 rounded-lg border" />
            ))}
          </div>
        )}
      </div>
    </ModalPage>
  );
}

/**
 * "Fitted to 3 pages · Details" and the Review's Preview: each page's post as its network shows it, what Saella changed
 * for it, and what still blocks it with its fix. Before the post goes out (`editable`) a page can be left out, or its
 * words edited by hand; after, it reads as it went.
 */
function PagesView({ d, editable, title, update }: { d: SocialDraft; editable: boolean; title: string; update: TaskViewProps["update"] }) {
  const [editing, setEditing] = useState<number[]>([]);
  const base = postText(d);
  const list = accounts().filter((a) => (d.picked.includes(a.id) || (editable && d.dropped.includes(a.id))) && !blockedReason(a));
  const on = chosenOf(d, accounts()).length;
  const set = (f: (x: SocialDraft) => SocialDraft) => update((x) => f(S(x)));
  const toggle = (id: number, keep: boolean) =>
    set((x) =>
      keep
        ? { ...x, picked: [...x.picked, id], dropped: x.dropped.filter((y) => y !== id) }
        : { ...x, picked: x.picked.filter((y) => y !== id), dropped: [...x.dropped, id] }
    );
  const own = (id: number, t: string | null) =>
    set((x) => {
      const next = { ...x.own };
      if (t === null) delete next[id];
      else next[id] = t;
      return { ...x, own: next };
    });
  return (
    <ModalPage
      pill={title}
      title={plural(on, "page")}
      description={whenOf(d)}
      toc={list.map((a) => ({ id: `page-${a.id}`, title: `${a.name} on ${brand(a.network)}` }))}
    >
      {list.map((a) => {
        const picked = d.picked.includes(a.id);
        const adapted = adapt(a.network, base, d.media);
        const text = d.own[a.id] ?? adapted.text;
        const problem = problemsOf(a.network, text, adapted.media)[0];
        const edit = editable && picked && editing.includes(a.id);
        const box = `check-${a.id}`;
        return (
          <DocSection key={a.id} id={`page-${a.id}`} title={`${a.name} on ${brand(a.network)}`}>
            {/* Each network's preview has its own width (Instagram 468px, LinkedIn 555px): left-aligned in one column. */}
            <div className="grid grid-cols-[minmax(0,555px)_minmax(0,1fr)] items-start gap-8">
              <div className={cn("*:ml-0", !picked && "opacity-50")}>
                {edit ? (
                  <Textarea
                    aria-label={`Text for ${a.name} on ${brand(a.network)}`}
                    autoFocus
                    value={text}
                    className="min-h-56 text-base leading-relaxed md:text-base"
                    onChange={(e) => own(a.id, e.target.value)}
                  />
                ) : (
                  <PostPreview network={a.network} name={a.name} handle={a.handle} text={text} media={adapted.media as PreviewMedia[]} ago="Just now" />
                )}
              </div>
              <div className="flex flex-col gap-4 text-[15px]">
                {d.own[a.id] !== undefined && <p className="text-muted-foreground">Your own words for this page</p>}
                {editable && (
                  <div className="flex items-center gap-2.5">
                    <Checkbox id={box} checked={picked} onCheckedChange={(v) => toggle(a.id, v === true)} />
                    <Label htmlFor={box} className="text-[15px] font-normal">
                      Post to this page
                    </Label>
                  </div>
                )}
                {picked && problem && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
                    <span className="text-warning-soft-foreground">{problem.text}</span>
                    {editable && problem.add && <AddMedia kind={problem.add} update={update} size="sm" />}
                  </div>
                )}
                {picked && adapted.notes.length > 0 && d.own[a.id] === undefined && (
                  <div className="flex flex-col gap-1">
                    <p className="text-muted-foreground">What Saella changed</p>
                    <ul className="flex flex-col gap-1">
                      {adapted.notes.map((x) => (
                        <li key={x.text}>
                          <Hint label={x.why}>
                            <span tabIndex={x.why ? 0 : undefined} className={cn(x.why && "-mx-0.5 rounded-sm px-0.5 hover:bg-muted")}>
                              {cap(x.text)}
                            </span>
                          </Hint>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {editable && picked && (
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      variant="outline"
                      size="sm"
                      aria-pressed={edit}
                      onClick={() => setEditing((e) => (edit ? e.filter((x) => x !== a.id) : [...e, a.id]))}
                    >
                      {edit ? "Done" : "Edit text"}
                    </Button>
                    {d.own[a.id] !== undefined && (
                      <Button variant="link" className="h-auto border-0 p-0 text-[15px] text-muted-foreground" onClick={() => own(a.id, null)}>
                        Use Saella&apos;s version
                      </Button>
                    )}
                  </div>
                )}
              </div>
            </div>
          </DocSection>
        );
      })}
    </ModalPage>
  );
}

const STATE_WORD = { queued: "Waiting", running: "Publishing", done: "Published", failed: "Didn't go out" } as const;

/** "Live on 3 pages · Results": each page's status and link; the numbers arrive later, per page. */
function ResultsView({ d, exec }: { d: SocialDraft; exec: NonNullable<TaskViewProps["exec"]> }) {
  const live = exec.items.filter((t) => exec.states[t.id] === "done").length;
  const n = exec.items.length;
  const at = atOf(d);
  const title = exec.when ? `Scheduled on ${plural(n, "page")}` : live === n ? `Live on ${plural(n, "page")}` : `Live on ${live} of ${plural(n, "page")}`;
  const account = (x: ExecItem) => accounts().find((a) => String(a.id) === x.id)!;
  const permalink = (a: SocialAccount) => `https://www.${a.network}.com/${a.handle ?? a.name.toLowerCase().replace(/\W+/g, "")}`;
  // The post is already in Posts (syncSocialPost): the link opens Posts › List, the post highlighted on its day (one
  // list since 2026-12-07, so no tab to pick).
  const postId = POST_OF.get(d);
  const inPosts = postId === undefined ? "/social" : `/social?highlight=${postId}`;
  return (
    <ModalPage pill="Results" title={title} description={at ? `Goes out ${whenLabel(at)}` : "Posted just now"}>
      <DocSection title="Pages">
        <div className={DOC_TABLE_FRAME}>
          <Table className={DOC_TABLE}>
            <TableHeader>
              <TableRow>
                <TableHead>Page</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Post</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {exec.items.map((x) => {
                const a = account(x);
                const s = exec.when ? null : exec.states[x.id];
                return (
                  <TableRow key={x.id}>
                    <TableCell>
                      <PageName a={a} />
                    </TableCell>
                    <TableCell className={cn(s === "failed" && "text-destructive-soft-foreground")}>{s ? STATE_WORD[s] : "Scheduled"}</TableCell>
                    <TableCell>
                      {s === "done" && (
                        <Button asChild variant="link" className={TEXT_LINK}>
                          <a href={permalink(a)} target="_blank" rel="noreferrer">
                            Open on {brand(a.network)}
                            <ArrowUpRightIcon aria-hidden data-icon="inline-end" />
                          </a>
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      </DocSection>
      {!exec.when && live > 0 && (
        <DocSection title="Numbers">
          <Callout title="Numbers come in over 30 days">
            <p>Hourly on the first day, daily to day 7, then weekly. Each page keeps its own numbers.</p>
          </Callout>
        </DocSection>
      )}
      <Button asChild variant="link" className={cn(TEXT_LINK, "self-start")}>
        <Link href={inPosts} onClick={closeAgentDetail}>
          See it in Posts
          <ArrowRightIcon aria-hidden data-icon="inline-end" />
        </Link>
      </Button>
    </ModalPage>
  );
}
