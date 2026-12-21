"use client";

import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import { toast } from "sonner";
import { Building2Icon, LockIcon, MessageSquareTextIcon, PlugIcon, PlusIcon, SettingsIcon, UserIcon } from "lucide-react";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Hint } from "@/components/saella/hint";
import { cn } from "@/lib/utils";
import { NETWORK_INFO, SUPPORTED_NETWORKS, TIKTOK_AUDITED, type SocialAccount, type SocialNetwork } from "@/lib/mock/social";
import { socialActions, useSocial } from "@/lib/mock/social-store";
import { CURRENT_USER_ID } from "@/lib/mock/constants";
import { WORKSPACE as WS, members } from "@/lib/mock/workspace";
import { brand, kindLabel, NET_LABEL, NET_WHAT, noPermission } from "../../_components/rules";
import { NetworkIcon } from "../../_components/network-icon";
import { ReconnectAlert } from "../../_components/reconnect-alert";
import { ConnectDialog } from "./connect-dialog";
import { NetworkSheet, UNAVAILABLE, type ConnectHow } from "./network-sheet";

const WORKSPACE = WS.company;
/** The person signed in to Saella, as a network login names them. */
const ME = members.find((m) => m.id === CURRENT_USER_ID)?.name;
/** "Mine" (designer 2026-12-17): the pages under a login in the user's own name. Instagram, Threads and TikTok logins
 *  carry the account's handle, not a person, so they are left out. Backend: who connected each login. */
const isMine = (a: SocialAccount) => !!ME && a.login.displayName === ME;

// Social › Accounts as an account map (designer 2026-12-03, made the real Accounts 2026-12-04), after the live app's
// SocialConnections before #157. Workspace → network → the person who signed in → the pages posts go to, joined by
// measured SVG connectors in neutral greys: live = dots running on a faint rail, disconnected = still line. The "+" on a
// connector adds a network login or a page; the gear or any account opens the network's drawer. The whole map shows in one
// card at its own height, columns flexing to the page width (designer 2026-12-07: no canvas, no drag, no zoom).

const DEMO = "Demo mode: nothing is sent to the real network";

// Two states, as in the network sheet (designer 2026-12-10): a page switched off and a page that lost access both read
// "Disconnected", with the same plug; the sheet's tooltip says why. Real-time updates off still posts: Live here, Inbox
// warns. A page the user may no longer post on (EC-SOC-08) is its own state, "No permission": not counted as Live
// (QA 2026-12-15), drawn with the still line, no plug (a page admin fixes it, not a sign-in).
type Flow = "live" | "paused" | "blocked";
const faulty = (a: SocialAccount) => a.status === "lost" || a.login.status !== "active";
function flowOf(a: SocialAccount): Flow {
  if (a.status !== "active" || faulty(a)) return "paused";
  return a.canPublish ? "live" : "blocked";
}
/** A connector carries the best state below it: live if anything is live, else disconnected. */
const best = (flows: Flow[]): Flow => (flows.includes("live") ? "live" : flows.includes("paused") ? "paused" : "blocked");
const FLOW_LABEL: Record<Flow, string> = { live: "Live", paused: "Disconnected", blocked: "No permission" };
// Connector strokes, neutral only (designer 2026-12-03): the lines only the shape. Live: darker grey dots (round caps on
// a 0.1 dash) running on a faint grey rail; disconnected: a still, light grey line. The dots run with SMIL <animate>,
// left out under reduced motion.
const RAIL = "fill-none stroke-border stroke-2";
const FLOW_CLASS: Record<Flow, string> = {
  live: "fill-none stroke-subtle-foreground stroke-3 [stroke-dasharray:0.1_9] [stroke-linecap:round]",
  paused: "fill-none stroke-border stroke-2",
  blocked: "fill-none stroke-border stroke-2",
};
const reducedQuery = "(prefers-reduced-motion: reduce)";
const subscribeReduced = (cb: () => void) => {
  const mq = window.matchMedia(reducedQuery);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const useReducedMotion = () =>
  useSyncExternalStore(
    subscribeReduced,
    () => window.matchMedia(reducedQuery).matches,
    () => true
  );

const HUB = "hub";
const netNode = (n: SocialNetwork) => `n-${n}`;
const loginNode = (id: number) => `l-${id}`;
const accNode = (id: number) => `a-${id}`;
/** Where a node's children branch off: half the 48px column gap (gap-12) right of its edge. The "+" sits there. */
const BRANCH = 24;
/** How far right of a parent (or its "+") the shared vertical trunk runs. */
const TRUNK = 16;
/** Corner radius of a connector's turn, close to the cards' own (rounded-lg). */
const TURN = 8;

/** A right-angle path: across from (x1,y1) to the trunk at x = tx, along it to y2, then across to (x2,y2). */
function elbow(x1: number, y1: number, tx: number, x2: number, y2: number) {
  const dy = y2 - y1;
  if (Math.abs(dy) < 1) return `M${x1},${y1} H${x2}`;
  const s = Math.sign(dy);
  const r = Math.max(0, Math.min(TURN, Math.abs(dy) / 2, tx - x1, x2 - tx));
  return `M${x1},${y1} H${tx - r} Q${tx},${y1} ${tx},${y1 + s * r} V${y2 - s * r} Q${tx},${y2} ${tx + r},${y2} H${x2}`;
}

type Edge = { from: string; to: string; flow: Flow };
type Point = { x: number; y: number };
type Drawn = { w: number; h: number; paths: { key: string; d: string; flow: Flow }[]; at: Record<string, Point> };

export function AccountMapScreen() {
  // One store with Posts and New post: a page reconnected or paused here is reconnected or paused there too.
  const { accounts: all, prompts } = useSocial();
  // All or only Mine: the map, its summary and its count follow it; the alert and "Not connected yet" stay the
  // workspace's.
  const [mine, setMine] = useState(false);
  const accounts = useMemo(() => (mine ? all.filter(isMine) : all), [all, mine]);
  const setAccounts = socialActions.setAccounts;
  // Only a workspace admin connects or disconnects; members see no Connect (PRD-12 BR-RULE-SOC-16). ?state=member
  // previews a member, as on Templates.
  const search = useSearchParams();
  const admin = search.get("state") !== "member";
  /** The login that just signed in, while the person ticks what to add (AC-SOC-C-01). */
  const [picking, setPicking] = useState<{ n: SocialNetwork; how: ConnectHow; loginId?: number } | null>(null);
  // ?slots=<page id> (New post › "Set slots" / "Edit slots"): that page's network sheet opens on its posting times.
  const [slotsFor] = useState(() => all.find((a) => a.id === Number(search.get("slots")))?.id);
  const [config, setConfig] = useState<SocialNetwork | null>(() => all.find((a) => a.id === slotsFor)?.network ?? null);
  const [drawn, setDrawn] = useState<Drawn>({ w: 0, h: 0, paths: [], at: {} });
  const mapRef = useRef<HTMLDivElement>(null);
  /** The state picked in the summary: its pages are ringed for a moment after the map scrolls to them. */
  const [spot, setSpot] = useState<Flow | null>(null);
  const spotTimer = useRef<number | undefined>(undefined);
  const showState = (f: Flow) => {
    const first = accounts.find((a) => flowOf(a) === f);
    if (!first) return;
    mapRef.current?.querySelector<HTMLElement>(`[data-node="${accNode(first.id)}"]`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    setSpot(f);
    window.clearTimeout(spotTimer.current);
    spotTimer.current = window.setTimeout(() => setSpot(null), 2000);
  };
  const reduced = useReducedMotion();

  const infoFor = (n: SocialNetwork) => NETWORK_INFO.find((x) => x.network === n);
  const many = (n: SocialNetwork) => infoFor(n)?.fanout === "many";
  const unavailable = (n: SocialNetwork) => !infoFor(n)?.route || Boolean(infoFor(n)?.error);

  const byNetwork = useMemo(() => {
    const m = new Map<SocialNetwork, SocialAccount[]>();
    for (const a of accounts) m.set(a.network, [...(m.get(a.network) ?? []), a]);
    return m;
  }, [accounts]);
  const connected = SUPPORTED_NETWORKS.filter((n) => byNetwork.has(n));
  const others = SUPPORTED_NETWORKS.filter((n) => !all.some((a) => a.network === n));
  const loginsOf = (n: SocialNetwork) => {
    const list = byNetwork.get(n) ?? [];
    return [...new Set(list.map((a) => a.loginId))].map((id) => list.filter((a) => a.loginId === id));
  };
  const live = accounts.filter((a) => flowOf(a) === "live").length;

  const edges = useMemo(() => {
    const out: Edge[] = [];
    for (const n of SUPPORTED_NETWORKS) {
      const list = byNetwork.get(n);
      if (!list) continue;
      out.push({ from: HUB, to: netNode(n), flow: best(list.map(flowOf)) });
      const groups = [...new Set(list.map((a) => a.loginId))].map((id) => list.filter((a) => a.loginId === id));
      for (const group of groups) {
        if (NETWORK_INFO.find((x) => x.network === n)?.fanout === "many") {
          const lid = group[0].loginId;
          out.push({ from: netNode(n), to: loginNode(lid), flow: group[0].login.status === "active" ? best(group.map(flowOf)) : "paused" });
          for (const a of group) out.push({ from: loginNode(lid), to: accNode(a.id), flow: flowOf(a) });
        } else {
          for (const a of group) out.push({ from: netNode(n), to: accNode(a.id), flow: flowOf(a) });
        }
      }
    }
    return out;
  }, [byNetwork]);

  // Measure the nodes and draw the connectors between them. The ResizeObserver also fires once on observe, so a new
  // set of edges redraws, and so does any node or the map changing size with the page width.
  useLayoutEffect(() => {
    const el = mapRef.current;
    if (!el) return;
    const run = () => {
      const box = el.getBoundingClientRect();
      const rect = (id: string) => {
        const node = el.querySelector(`[data-node="${id}"]`);
        if (!node) return null;
        const r = node.getBoundingClientRect();
        return { x: r.left - box.left, y: r.top - box.top, w: r.width, h: r.height };
      };
      const paths: Drawn["paths"] = [];
      const at: Record<string, Point> = {};
      for (const e of edges) {
        const a = rect(e.from);
        const b = rect(e.to);
        if (!a || !b) continue;
        const x1 = a.x + a.w;
        const y1 = a.y + a.h / 2;
        const x2 = b.x;
        const y2 = b.y + b.h / 2;
        // Right-angle connectors (designer 2026-12-04: curves read loose next to the square cards): out, down one shared
        // trunk per parent, in — with a small rounded turn that matches the cards' corners.
        let d: string;
        if (e.from === HUB) {
          d = elbow(x1, y1, x1 + TRUNK, x2, y2);
        } else {
          const jx = x1 + BRANCH;
          at[e.from] = { x: jx, y: y1 };
          d = elbow(x1, y1, jx + TRUNK, x2, y2);
        }
        paths.push({ key: `${e.from}>${e.to}`, d, flow: e.flow });
      }
      setDrawn({ w: box.width, h: box.height, paths, at });
    };
    const ro = new ResizeObserver(run);
    ro.observe(el);
    el.querySelectorAll("[data-node]").forEach((n) => ro.observe(n));
    return () => ro.disconnect();
  }, [edges]);

  // The mock has no network to sign in to: a short "opens in a new tab", then the result lands as the callback would.
  function connect(n: SocialNetwork, how: ConnectHow, loginId?: number) {
    if (unavailable(n)) return;
    const b = brand(n);
    toast(`${b} opens in a new tab. This page updates itself when you finish.`);
    window.setTimeout(() => {
      if (how === "reconnect") {
        setAccounts((all) =>
          all.map((a) =>
            // Signing in again also grants what was missing: live updates on a Page, TikTok drafts (BR-RULE-SOC-24).
            a.loginId === loginId
              ? { ...a, status: a.status === "lost" ? "active" : a.status, login: { ...a.login, status: "active" }, realtime: a.realtime === false ? true : a.realtime, noDrafts: undefined }
              : a
          )
        );
        toast.success(`${b} connected again.`);
        return;
      }
      // Signed in: the person ticks which Pages or accounts to add (AC-SOC-C-01).
      setPicking({ n, how, loginId });
    }, 1300);
  }

  /** Adds what was ticked after sign-in: to the login it came from ("+" on a person), or as a new login. */
  function addPicked(picked: { name: string; handle: string | null }[], kind: SocialAccount["kind"]) {
    if (!picking) return;
    const { n, how, loginId } = picking;
    const base = Date.now();
    setAccounts((all) => {
      const first = how === "login" ? all.find((a) => a.loginId === loginId) : undefined;
      const lid = first?.loginId ?? base;
      const added = picked.map(
        (c, i): SocialAccount => ({
          id: base + i,
          loginId: lid,
          network: n,
          kind,
          name: c.name,
          handle: c.handle,
          status: "active",
          canPublish: true,
          login: first?.login ?? { displayName: many(n) ? "Mai Pham" : c.name, status: "active" },
        })
      );
      return [...all, ...added];
    });
    setPicking(null);
    toast.success(picked.length === 1 ? `${picked[0].name} added.` : `${picked.length} ${brand(n)} accounts added.`);
  }

  return (
    <>
      <PageHeader title="Accounts" description="Manage where your posts go and keep each connection healthy." />
      <ReconnectAlert accounts={all} onAccounts canConnect={admin} />

      {all.length > 0 && (
        <section aria-label="Account map" className="flex flex-col overflow-hidden rounded-card border bg-card">
          {/* A summary that reads on its own (designer 2026-12-07: the line-style legend made people check the map): how
              many pages are in each state, each with the line it draws on the map; a state at 0 is left out, and the one
              that needs the user scrolls the map to that page. */}
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b px-4 py-2.5">
            <ul aria-label="Pages by state" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm text-muted-foreground tabular-nums">
              {(["live", "blocked", "paused"] as const).map((f) => {
                const pages = accounts.filter((a) => flowOf(a) === f);
                if (!pages.length) return null;
                const sample = (
                  // size-auto: a Button sizes every svg inside to 16px; the sample keeps its own 24×6.
                  <svg aria-hidden width="24" height="6" className="block size-auto shrink-0 overflow-visible">
                    {f === "live" && <path d="M1,3 H23" className={RAIL} />}
                    <path d="M1,3 H23" className={FLOW_CLASS[f]} />
                  </svg>
                );
                // The same words the pages carry on the map (Live, Disconnected), the count after them, as the
                // filters read ("All 20"). Every state is a link: the map scrolls to its pages and rings them.
                return (
                  <li key={f}>
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => showState(f)}
                      className="-mx-2 h-7 gap-2 px-2 font-normal text-muted-foreground hover:text-foreground"
                    >
                      {sample}
                      {FLOW_LABEL[f]}
                      <span className="font-medium text-foreground">{pages.length}</span>
                    </Button>
                  </li>
                );
              })}
            </ul>
            <Tabs className="ml-auto" value={mine ? "mine" : "all"} onValueChange={(v) => setMine(v === "mine")}>
              <TabsList variant="default" aria-label="Show">
                <TabsTrigger value="all">All</TabsTrigger>
                <TabsTrigger value="mine">Mine</TabsTrigger>
              </TabsList>
            </Tabs>
          </div>

          {/* The whole map at its own height (designer 2026-12-07, replaces the dotted drag-and-zoom canvas): columns keep a
              comfortable width and give way down to a floor as the page narrows; pages take what is left, up to 20rem. */}
          {/* A dot grid behind the map, as a canvas reads (designer 2026-12-08); the nodes stay solid on it. */}
          <div className="overflow-x-auto bg-[radial-gradient(var(--border)_1px,transparent_1px)] bg-size-[18px_18px] p-6">
            <div ref={mapRef} className="relative flex items-center gap-12">
              <svg aria-hidden width={drawn.w} height={drawn.h} className="pointer-events-none absolute top-0 left-0 overflow-visible">
                {drawn.paths.map((p) => (
                  <g key={p.key}>
                    {p.flow === "live" && <path d={p.d} className={RAIL} />}
                    <path d={p.d} className={FLOW_CLASS[p.flow]}>
                      {p.flow === "live" && !reduced && <animate attributeName="stroke-dashoffset" values="0;-9.1" dur="0.9s" repeatCount="indefinite" />}
                    </path>
                  </g>
                ))}
              </svg>

              {/* Focus pass (designer 2026-12-03): what posts and what needs fixing stand out; counts, tags, avatars and
                  the "+" on every branch step back, quiet but always in sight (QC 2026-12-07: hover-only hid them). */}
              {/* The workspace, built like the network nodes beside it (designer 2026-12-07: the tall centred card wrapped
                  the name and read heavier than what it holds): its mark, the name on one line, how many pages post. */}
              <div data-node={HUB} className="relative flex min-w-44 flex-[0_1_15rem] items-center gap-3 rounded-lg border bg-card p-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-primary-soft text-primary-soft-foreground">
                  <Building2Icon className="size-4" aria-hidden />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm font-medium">{WORKSPACE}</span>
                  <span className="flex items-center gap-1.5 text-xs text-muted-foreground tabular-nums">
                    <span aria-hidden className={cn("size-1.5 shrink-0 rounded-full", live ? "bg-success" : "bg-subtle-foreground")} />
                    {live} of {accounts.length} pages live
                  </span>
                </span>
              </div>

              <div className="flex flex-1 flex-col gap-10">
                {connected.map((n) => {
                  const prompt = (prompts[n] ?? "").trim();
                  const demo = infoFor(n)?.route === "mock";
                  // TikTok's rule until it approves Saella (connect-dialog.tsx, network-sheet.tsx say the same).
                  const onlyMe = n === "tiktok" && !TIKTOK_AUDITED;
                  return (
                    <div key={n} className="flex items-center gap-12">
                      <div data-node={netNode(n)} className="group/net relative flex min-w-48 flex-[0_1_14rem] items-center gap-3 rounded-lg border bg-card p-3 pr-9">
                        <NetworkIcon network={n} size={32} />
                        <span className="flex min-w-0 flex-col">
                          <span className="truncate text-sm font-medium">{NET_LABEL[n]}</span>
                          {/* Tags as quiet words (no coloured chips), only when there is something to say. */}
                          {(demo || prompt || onlyMe) && (
                            <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                              {onlyMe && (
                                <Hint label="Until TikTok approves Saella">
                                  <span tabIndex={0} className="inline-flex items-center gap-1">
                                    <LockIcon aria-hidden className="size-3" />
                                    Posts stay private
                                  </span>
                                </Hint>
                              )}
                              {onlyMe && (demo || prompt) && <span aria-hidden>·</span>}
                              {demo && (
                                <Hint label={DEMO}>
                                  <span tabIndex={0}>Demo</span>
                                </Hint>
                              )}
                              {demo && prompt && <span aria-hidden>·</span>}
                              {prompt && (
                                <Hint label={prompt}>
                                  <span tabIndex={0} className="inline-flex items-center gap-1">
                                    <MessageSquareTextIcon aria-hidden className="size-3" />
                                    Custom writing style
                                  </span>
                                </Hint>
                              )}
                            </span>
                          )}
                        </span>
                        {/* No motion (designer 2026-12-17): centred without a transform, so the press nudge can't move it,
                            and no fade on hover. */}
                        <Hint label="Settings">
                          <Button
                            variant="ghost"
                            size="icon-sm"
                            aria-label={`${NET_LABEL[n]} settings`}
                            className="absolute inset-y-0 right-2 my-auto text-subtle-foreground transition-none hover:text-foreground active:not-aria-[haspopup]:translate-y-0"
                            onClick={() => setConfig(n)}
                          >
                            <SettingsIcon />
                          </Button>
                        </Hint>
                      </div>

                      <div className="flex flex-1 flex-col gap-3">
                        {loginsOf(n).map((group) => {
                          const login = group[0].login;
                          const lid = group[0].loginId;
                          return (
                            <div key={lid} className="flex items-center gap-12">
                              {many(n) ? (
                                <div
                                  data-node={loginNode(lid)}
                                  className="relative flex min-w-44 flex-[0_1_12rem] items-center gap-2 rounded-lg border bg-card px-3 py-2"
                                >
                                  <UserIcon aria-hidden className="size-3.5 shrink-0 text-subtle-foreground" />
                                  <span className="flex min-w-0 flex-col">
                                    <span className="truncate text-sm text-muted-foreground">{login.displayName ?? NET_LABEL[n]}</span>
                                    {login.status !== "active" && <span className="text-sm text-destructive-soft-foreground">Disconnected</span>}
                                  </span>
                                </div>
                              ) : (
                                <span aria-hidden className="min-w-44 flex-[0_1_12rem]" />
                              )}
                              <div className="flex min-w-52 max-w-80 flex-1 flex-col gap-2">
                                {group.map((a) => {
                                  const flow = flowOf(a);
                                  const label = FLOW_LABEL[flow];
                                  return (
                                    <Button
                                      key={a.id}
                                      variant="outline"
                                      data-node={accNode(a.id)}
                                      aria-label={`${a.name}, ${label}. Open ${NET_LABEL[n]} settings`}
                                      onClick={() => setConfig(n)}
                                      className={cn(
                                        "relative h-auto w-full justify-start gap-3 rounded-lg bg-card px-3 py-2.5 text-left font-normal whitespace-normal dark:bg-card",
                                        "hover:bg-muted hover:text-foreground dark:hover:bg-muted",
                                        // Picked in the summary above: ringed for a moment so the eye lands on them.
                                        spot === flow && "ring-2 ring-primary ring-offset-2 ring-offset-card transition-shadow"
                                      )}
                                    >
                                      <span className="flex min-w-0 flex-1 flex-col">
                                        <span className="truncate text-sm font-medium">{a.name}</span>
                                        {/* Disconnected, switched off or with a fault: said in place of the handle, as in the sheet, in
                                            red (designer 2026-12-10). */}
                                        {flow === "paused" ? (
                                          <span className="truncate text-sm text-destructive-soft-foreground">{label}</span>
                                        ) : !a.canPublish ? (
                                          // Lost the right to post here (EC-SOC-08): said in place of the handle, like a broken page.
                                          <span className="text-sm text-warning-soft-foreground">{noPermission(n)}</span>
                                        ) : (
                                          <span className="truncate text-sm text-subtle-foreground">{a.handle ? `@${a.handle}` : kindLabel(a.network, a.kind)}</span>
                                        )}
                                      </span>
                                      {/* The sheet's Connect plug, as a mark here: the card opens the sheet, where it connects. */}
                                      {flow === "paused" && <PlugIcon aria-hidden className="size-4 shrink-0 text-foreground" />}
                                    </Button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* The "+" on each branch: network → another login or account; person → another page from that login. */}
              {connected.flatMap((n) => {
                const spots: { key: string; how: ConnectHow; loginId?: number; label: string }[] = [
                  {
                    key: netNode(n),
                    how: "new",
                    label: many(n) ? `Add another personal ${brand(n)} account` : `Add another ${brand(n)} account`,
                  },
                ];
                if (many(n))
                  for (const g of loginsOf(n))
                    spots.push({
                      key: loginNode(g[0].loginId),
                      how: "login",
                      loginId: g[0].loginId,
                      label: `Add ${NET_WHAT[n]} from ${g[0].login.displayName ?? NET_LABEL[n]}`,
                    });
                const off = unavailable(n);
                if (!admin) return [];
                return spots.map((s) => {
                  const p = drawn.at[s.key];
                  if (!p) return null;
                  return (
                    <span key={`add-${s.key}`} className="absolute z-10 -translate-x-1/2 -translate-y-1/2" style={{ left: p.x, top: p.y }}>
                      <Hint label={off ? UNAVAILABLE : s.label}>
                        <span className="flex">
                          <Button
                            variant="outline"
                            size="icon-xs"
                            aria-label={s.label}
                            disabled={off}
                            onClick={() => connect(n, s.how, s.loginId)}
                            className="rounded-full border-border bg-card text-subtle-foreground ring-4 ring-card hover:border-foreground/30 hover:bg-muted hover:text-foreground"
                          >
                            <PlusIcon />
                          </Button>
                        </span>
                      </Hint>
                    </span>
                  );
                });
              })}
            </div>
          </div>
        </section>
      )}

      {others.length > 0 && (
        <section aria-labelledby="am-add" className="flex flex-col gap-3">
          <h2 id="am-add" className="font-heading text-lg font-medium tracking-title">
            {connected.length ? "Not connected yet" : "Connect your first network"}
          </h2>
          <div data-enter-list className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
            {others.map((n) => {
              const info = infoFor(n);
              const off = unavailable(n);
              return (
                <div key={n} className="flex items-center gap-3 rounded-card border border-dashed bg-card p-4">
                  <NetworkIcon network={n} size={36} className={cn(off && "opacity-60")} />
                  <div className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm font-medium">{NET_LABEL[n]}</span>
                    {/* One short line (designer 2026-12-04: the reasons ran two lines); why it's off is on the button. */}
                    <span className="text-sm text-muted-foreground">
                      {off ? "Not available yet" : info?.fanout === "many" ? `Pick your ${NET_WHAT[n]} after signing in` : "One account per sign-in"}
                    </span>
                  </div>
                  {admin ? (
                    <Hint label={off ? info?.error /* the card already says "Not available yet" */ : info?.route === "mock" ? DEMO : undefined}>
                      <span>
                        <Button variant="outline" size="sm" disabled={off} onClick={() => connect(n, "new")}>
                          <PlusIcon data-icon="inline-start" />
                          Connect
                        </Button>
                      </span>
                    </Hint>
                  ) : (
                    <span className="text-sm text-muted-foreground">An admin connects it</span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      <NetworkSheet
        network={config}
        info={config ? infoFor(config) : undefined}
        accounts={config ? (byNetwork.get(config) ?? []) : []}
        prompt={config ? (prompts[config] ?? "") : ""}
        onClose={() => setConfig(null)}
        onSetStatus={(id, status) => {
          const a = all.find((x) => x.id === id)!;
          setAccounts((all) => all.map((x) => (x.id === id ? { ...x, status } : x)));
          if (status === "active") toast.success(`${a.name} connected.`);
          else toast(`${a.name} disconnected.`);
        }}
        onDisconnect={(a, whole) => {
          // One page or account stays listed as Disconnected, Connect brings it back (designer 2026-12-10); a whole
          // login goes.
          if (!whole) setAccounts((all) => all.map((x) => (x.id === a.id ? { ...x, status: "disabled" } : x)));
          else {
            setAccounts((all) => all.filter((x) => x.loginId !== a.loginId));
            if ((byNetwork.get(a.network) ?? []).every((x) => x.loginId === a.loginId)) setConfig(null);
          }
          toast.success(whole ? `${brand(a.network)} login disconnected` : `${brand(a.network)} ${a.handle ? `@${a.handle}` : a.name} disconnected`);
        }}
        onConnect={connect}
        onPromptSaved={(n, p) => socialActions.setPrompt(n, p)}
        admin={admin}
        allAccounts={all}
        slotsFor={slotsFor}
      />
      <ConnectDialog
        network={picking?.n ?? null}
        existing={picking ? (byNetwork.get(picking.n) ?? []).map((a) => a.name) : []}
        onClose={() => setPicking(null)}
        onAdd={addPicked}
      />
    </>
  );
}
