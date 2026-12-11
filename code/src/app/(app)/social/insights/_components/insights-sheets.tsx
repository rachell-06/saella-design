"use client";

// A page's and a post's numbers in a side sheet (prototype 2026-12-10; PATTERNS.md 9.9: details in a sheet).
// Page: this period next to the compare range, its own word for seen, top posts. Post: numbers at its age and how
// they grew, up to day 30.

import { Clock3Icon, ImageIcon, PlugIcon } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { INSIGHT_TARGETS, NETWORK_STATS } from "@/lib/mock/social-insights";
import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { WORKSPACE_TZ_LABEL } from "@/lib/time";
import { reconnectLogin } from "../../_components/reconnect";
import { kindLabel } from "../../_components/rules";
import {
  FEW,
  MIN_POSTS,
  type Page,
  type Span,
  ageOf,
  change,
  duration,
  fd,
  followersOf,
  fr,
  grownAt,
  int,
  interactionsOf,
  judge,
  pct0,
  pct1,
  seriesOf,
  signed,
  sum,
  valueAt,
} from "./insights-model";
import { NETWORK_COLOR, NotProvided, PageAvatar, isOff } from "./insights-parts";
import { postAge, postRows } from "./insights-table";
import { compareSeries } from "./over-time";
import { TimeChart } from "./time-chart";

export type SheetState = { type: "page"; id: number } | { type: "post"; id: string } | null;

export function InsightsSheet({ state, pages, span, onOpen }: { state: SheetState; pages: Page[]; span: Span; onOpen: (s: SheetState) => void }) {
  const page = state?.type === "page" ? pages.find((p) => p.accountId === state.id) : undefined;
  const target = state?.type === "post" ? INSIGHT_TARGETS.find((t) => t.id === state.id) : undefined;
  const postPage = target ? pages.find((p) => p.accountId === target.accountId) : undefined;
  return (
    <Sheet open={!!page || !!(target && postPage)} onOpenChange={(o) => !o && onOpen(null)}>
      <SheetContent className="w-full gap-0 data-[side=right]:sm:max-w-lg">
        {page && <PageBody key={page.accountId} page={page} span={span} onOpen={onOpen} />}
        {target && postPage && <PostBody key={target.id} id={target.id} page={postPage} onOpen={onOpen} />}
      </SheetContent>
    </Sheet>
  );
}

function Header({ page, sub }: { page: Page; sub: React.ReactNode }) {
  return (
    <SheetHeader className="flex-row items-center gap-3 border-b p-5 pr-12">
      <PageAvatar page={page} />
      <div className="flex min-w-0 flex-col gap-0.5">
        <SheetTitle className="truncate text-lg">{page.account.name}</SheetTitle>
        <SheetDescription className="truncate">{sub}</SheetDescription>
      </div>
    </SheetHeader>
  );
}

function PageBody({ page: p, span: S, onOpen }: { page: Page; span: Span; onOpen: (s: SheetState) => void }) {
  const net = NETWORK_STATS[p.network];
  const cur = sum([p], S.s, S.e);
  const cmp = S.on ? sum([p], S.cs, S.ce, S.s) : null;
  const v = judge([p], cur, cmp, S);
  const ok = v.k === "ok";
  const f = followersOf([p], S.s, S.e);
  const fc = S.on ? followersOf([p], S.cs, S.ce) : null;
  const off = isOff(p);
  // The compare column: values when the ranges compare; otherwise the reason once, on the first row.
  let said = false;
  const was = (text: string) => {
    if (ok) return text;
    if (said) return "";
    said = true;
    return v.k === "few" ? FEW : v.k === "new" ? "New" : v.k === "stop" ? v.text : "";
  };
  const rows: [string, React.ReactNode, string][] = [];
  if (!p.stats) rows.push([net.term, <NotProvided key="np" network={p.network} why="LinkedIn shares no numbers for profiles" />, ""]);
  else {
    rows.push([net.term, cur.n ? int(cur.seen ?? 0) : "", was(cmp?.seen ? `${change(cur.seen, cmp.seen)} · was ${int(cmp.seen)}` : "")]);
    for (const [k, label] of net.rows) rows.push([label, cur.n ? int(cur.rows[k] ?? 0) : "", was(cmp ? `was ${int(cmp.rows[k] ?? 0)}` : "")]);
    const rate = cur.seen ? (cur.inter ?? 0) / cur.seen : null;
    rows.push(["Interaction rate", rate === null ? "" : pct1(rate), was(cmp?.seen ? `was ${pct1((cmp.inter ?? 0) / cmp.seen)}` : "")]);
    rows.push(["Followers", f ? int(f.end) : "", ""]);
    rows.push(["Gained", f ? signed(f.gain) : "", S.on && fc ? `was ${signed(fc.gain)}` : ""]);
  }
  rows.push(["Posts sent", int(cur.posts), cmp ? `was ${int(cmp.posts)}` : ""]);
  rows.push(["Didn't go out", int(cur.failed), cmp ? `was ${int(cmp.failed)}` : ""]);
  if (net.inbox && p.stats) {
    rows.push(["Replied", cur.need ? `${pct0(cur.rep / cur.need)} (${int(cur.rep)}/${int(cur.need)})` : "", cmp && cmp.need >= MIN_POSTS ? `was ${pct0(cmp.rep / cmp.need)}` : ""]);
    rows.push(["Reply time", cur.rep ? duration(cur.mins / cur.rep) : "", cmp?.rep ? `was ${duration(cmp.mins / cmp.rep)}` : ""]);
  } else if (!net.inbox) rows.push(["Replied", <NotProvided key="rp" network={p.network} why="TikTok replies aren't in Inbox yet" />, ""]);

  const top = postRows([p], S)
    .filter((r) => r.seen !== null)
    .sort((a, b) => b.seen! - a.seen!)
    .slice(0, 3);

  return (
    <>
      <Header
        page={p}
        sub={
          <>
            {kindLabel(p.network, p.account.kind)}
            {off && (
              <>
                {" · "}
                <span className="text-destructive-soft-foreground">Disconnected</span>
              </>
            )}
          </>
        }
      />
      <div className={`${SCROLL_SHEET_BODY} flex flex-col gap-5 p-5`}>
        {off && (
          <Alert variant="destructive" className="flex items-center gap-2">
            <PlugIcon className="size-4 shrink-0" />
            <AlertDescription className="flex-1">{p.disc !== undefined ? `Disconnected ${fd(p.disc)}. Numbers stop there.` : "Disconnected."}</AlertDescription>
            <Button size="sm" onClick={() => reconnectLogin(p.account)}>
              Connect
            </Button>
          </Alert>
        )}
        <section className="flex flex-col gap-2">
          <h3 className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
            <span className="tabular-nums">{fr(S.s, S.e)}</span>
            {S.on && <span className="font-normal text-muted-foreground tabular-nums">vs {fr(S.cs, S.ce)}</span>}
          </h3>
          <dl className="flex flex-col rounded-lg border text-sm">
            {rows.map(([label, value, w]) => (
              <div key={label} className="flex items-baseline gap-3 border-b px-3 py-2 tabular-nums last:border-b-0">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="ml-auto font-medium">{value}</dd>
                {S.on && <dd className="w-32 text-right text-xs text-muted-foreground">{w}</dd>}
              </div>
            ))}
          </dl>
        </section>
        {p.stats && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">{net.term}, running total</h3>
            <TimeChart
              groups={[{ key: "page", label: net.term, color: NETWORK_COLOR[p.network], vals: seriesOf([p], "seen", S.s, S.e, S.B), cmp: compareSeries([p], "seen", S) }]}
              span={S}
              metric="seen"
              focus="page"
              className="h-40"
            />
          </section>
        )}
        {top.length > 0 && (
          <section className="flex flex-col gap-1">
            <h3 className="text-sm font-medium">Top posts</h3>
            {top.map((r) => (
              <Button key={r.t.id} variant="ghost" className="h-auto justify-start gap-3 px-2 py-2 text-left font-normal" onClick={() => onOpen({ type: "post", id: r.t.id })}>
                <span aria-hidden className="flex size-9 shrink-0 items-center justify-center rounded-lg border text-muted-foreground">
                  <ImageIcon className="size-4" />
                </span>
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-medium">{r.t.text}</span>
                  <span className="text-sm text-muted-foreground tabular-nums">
                    {fd(r.t.day)} · {int(r.seen!)} {net.term.toLowerCase()}
                  </span>
                </span>
              </Button>
            ))}
          </section>
        )}
      </div>
    </>
  );
}

function PostBody({ id, page: p, onOpen }: { id: string; page: Page; onOpen: (s: SheetState) => void }) {
  const t = INSIGHT_TARGETS.find((x) => x.id === id)!;
  const net = NETWORK_STATS[p.network];
  const age = ageOf(t, p);
  const word = postAge({ t, p, age });
  const status =
    word === "Final" ? "Final. Numbers stopped at day 30." : word === "Stopped" ? `Stopped: page disconnected ${fd(p.disc!)}.` : `${word}. Still counting until ${fd(t.day + 30)}.`;
  const seen = valueAt(t, p, "seen");
  const inter = interactionsOf(t, p);
  const hour = `${t.hour > 12 ? t.hour - 12 : t.hour}:00 ${t.hour >= 12 ? "PM" : "AM"}`;
  const marks: [number, string][] = (
    [
      [0.04, "1 hour"],
      [1, "1 day"],
      [7, "7 days"],
      [14, "14 days"],
      [21, "21 days"],
      [28, "28 days"],
      [30, "30 days"],
    ] as [number, string][]
  ).filter(([a]) => a <= age || a < 1);

  return (
    <>
      <Header page={p} sub={`${kindLabel(p.network, p.account.kind)} · ${fd(t.day, true)}, ${hour} ${WORKSPACE_TZ_LABEL}`} />
      <div className={`${SCROLL_SHEET_BODY} flex flex-col gap-5 p-5`}>
        <p className="rounded-lg border p-3 text-sm">{t.text}</p>
        <p className="flex items-center gap-2 text-sm text-muted-foreground">
          <Clock3Icon aria-hidden className="size-4 shrink-0" />
          {status}
        </p>
        <dl className="flex flex-col rounded-lg border text-sm">
          <Line label={net.term}>{seen === null ? <NotProvided network={p.network} /> : int(seen)}</Line>
          {t.m && net.rows.map(([k, label]) => <Line key={k} label={label}>{int(valueAt(t, p, k) ?? 0)}</Line>)}
          {seen ? <Line label="Interaction rate">{pct1((inter ?? 0) / seen)}</Line> : null}
        </dl>
        {t.m && (
          <section className="flex flex-col gap-2">
            <h3 className="text-sm font-medium">How it grew</h3>
            <dl className="flex flex-col rounded-lg border text-sm">
              {marks.map(([a, label]) => (
                <Line key={label} label={label}>
                  {int(grownAt(t.m!.seen, a, p))}
                </Line>
              ))}
            </dl>
          </section>
        )}
        <div>
          <Button variant="outline" size="sm" onClick={() => onOpen({ type: "page", id: p.accountId })}>
            Open {p.account.name}
          </Button>
        </div>
      </div>
    </>
  );
}

function Line({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-3 border-b px-3 py-2 tabular-nums last:border-b-0">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="ml-auto font-medium">{children}</dd>
    </div>
  );
}
