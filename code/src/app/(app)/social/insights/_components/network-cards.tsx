"use client";

// "Seen, by network" (prototype 2026-12-10): one card per network in its own words (Facebook Reach, Threads Views,
// LinkedIn Impressions…), never a sum across networks (AC-SOC-M-03). With one network picked: "All Instagram" first,
// then one card per page (AC-SOC-M-03 "All Instagram" still to confirm with the PO, decisions.md).
// A page that stopped during the period: its numbers count up to that day, but the change counts only the pages still
// connected ("2 of 3 pages" on hover).

import { InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Hint } from "@/components/saella/hint";
import { NETWORK_STATS, type InsightNetwork } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { brand } from "../../_components/rules";
import { FEW, type Page, type Span, change, followersOf, fr, int, judge, signed, stopped, stoppedText, sum } from "./insights-model";
import { ConnectButton, GreyNote, NotProvided, PageAvatar, isOff } from "./insights-parts";

type Item = { key: string; title: string; icon: React.ReactNode; pages: Page[]; network: InsightNetwork; sub: string; onOpen: () => void; page?: Page };

const pagesWord = (n: number) => `${n} page${n === 1 ? "" : "s"}`;

export function NetworkCards({
  pages,
  networks,
  net,
  span,
  onNetwork,
  onPage,
}: {
  pages: Page[];
  networks: InsightNetwork[];
  net: InsightNetwork | null;
  span: Span;
  onNetwork: (n: InsightNetwork) => void;
  onPage: (p: Page) => void;
}) {
  const items: Item[] = net
    ? [
        { key: "all", title: `All ${brand(net)}`, icon: <NetworkIcon network={net} size={20} />, pages, network: net, sub: pagesWord(pages.length), onOpen: () => window.scrollTo({ top: 0, behavior: "smooth" }) },
        ...pages.map((p) => ({ key: String(p.accountId), title: p.account.name, icon: <PageAvatar page={p} />, pages: [p], network: p.network, sub: "", onOpen: () => onPage(p), page: p })),
      ]
    : networks.map((n) => {
        const ps = pages.filter((p) => p.network === n);
        return { key: n, title: brand(n), icon: <NetworkIcon network={n} size={20} />, pages: ps, network: n, sub: pagesWord(ps.length), onOpen: () => onNetwork(n) };
      });
  const heading = net ? `${NETWORK_STATS[net].term}, ${brand(net)} pages` : "Seen, by network";

  return (
    <section aria-labelledby="seen-heading" className="flex flex-col gap-3">
      <div className="flex items-center gap-1.5">
        <h2 id="seen-heading" className="font-heading text-base font-medium">
          {heading}
        </h2>
        <Hint label="Each network counts its own way, never added together">
          <InfoIcon tabIndex={0} aria-label="About these numbers" className="size-4 rounded-sm text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
        </Hint>
      </div>
      <div className={cn("grid gap-4", net ? "grid-cols-2 xl:grid-cols-4" : "grid-cols-2 xl:grid-cols-5")}>
        {items.map((it) => (
          <NetworkCard key={it.key} item={it} span={span} clickable={!(net && it.key === "all")} />
        ))}
      </div>
    </section>
  );
}

function NetworkCard({ item, span: S, clickable }: { item: Item; span: Span; clickable: boolean }) {
  const { pages, network } = item;
  const stats = NETWORK_STATS[network];
  const cur = sum(pages, S.s, S.e);
  const f = followersOf(pages, S.s, S.e);
  const none = pages.every((p) => !p.stats);
  const off = pages.filter(isOff);

  // The change: only pages still connected at the end of the period.
  let line: React.ReactNode = null;
  if (S.on && !none) {
    const live = pages.filter((p) => !stopped(p, S));
    const gone = pages.filter((p) => stopped(p, S));
    if (!live.length) line = <GreyNote text={gone.length === 1 ? stoppedText(gone[0]) : "Stopped"} tip="Disconnected, numbers stopped" />;
    else {
      const now = sum(live, S.s, S.e);
      const was = sum(live, S.cs, S.ce, S.s);
      const v = judge(live, now, was, S);
      if (v.k === "ok") {
        const tip = `vs ${fr(S.cs, S.ce)}: ${int(was.seen ?? 0)}${gone.length ? ` · ${live.length} of ${pages.length} pages` : ""}`;
        line = <GreyNote text={change(now.seen, was.seen)} tip={tip} className="text-foreground/80 tabular-nums" />;
      } else if (v.k === "few") line = <GreyNote text={FEW} tip={v.tip} />;
      else if (v.k === "new") line = <GreyNote text="New" tip={v.tip} />;
      else if (v.k === "stop") line = <GreyNote text={v.text} tip={v.tip} />;
    }
  }

  return (
    <div
      className={cn("flex min-w-0 flex-col gap-2.5 rounded-card border bg-card p-4", clickable && "cursor-pointer transition-colors hover:bg-muted/50")}
      onClick={
        clickable
          ? (e) => {
              if ((e.target as HTMLElement).closest("button, a, [tabindex]")) return;
              item.onOpen();
            }
          : undefined
      }
    >
      <div className="flex min-w-0 items-center gap-2">
        {item.icon}
        {clickable ? (
          // The card's real button for keyboards; a click anywhere on the card does the same.
          <Button variant="ghost" className="h-auto min-w-0 justify-start border-0 p-0 font-medium hover:bg-transparent" onClick={item.onOpen}>
            <span className="truncate">{item.title}</span>
          </Button>
        ) : (
          <span className="truncate font-medium">{item.title}</span>
        )}
        {item.sub && <span className="ml-auto shrink-0 text-xs text-muted-foreground">{item.sub}</span>}
      </div>

      <div className="flex flex-col gap-0.5">
        <span className="text-sm text-muted-foreground">{stats.term}</span>
        {none ? (
          <NotProvided network={network} why={`${brand(network)} shares no numbers for profiles`} className="py-1 text-base" />
        ) : (
          <span className={cn("text-2xl font-semibold tracking-title tabular-nums", !cur.n && "text-subtle-foreground")}>{cur.n ? int(cur.seen ?? 0) : "–"}</span>
        )}
        {line && <span className="min-h-5">{line}</span>}
      </div>

      <dl className="flex flex-col gap-1.5 border-t pt-2.5 text-sm">
        <Row label="Followers">
          {none ? (
            <NotProvided network={network} why={`${brand(network)} shares no numbers for profiles`} />
          ) : f ? (
            <>
              {int(f.end)}
              <Hint label={`Gained ${fr(S.s, S.e)}`}>
                <span tabIndex={0} className="ml-1.5 rounded-sm text-xs font-normal text-muted-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                  {signed(f.gain)}
                </span>
              </Hint>
            </>
          ) : null}
        </Row>
        <Row label="Posts">{int(cur.posts)}</Row>
        {!none && stats.rows.map(([k, label]) => <Row key={k} label={label}>{cur.n ? int(cur.rows[k] ?? 0) : null}</Row>)}
      </dl>

      {off.length > 0 && (
        <div className="mt-auto flex items-center gap-2 border-t pt-2 text-sm">
          <span className="text-destructive-soft-foreground">{item.page ? "Disconnected" : `${off.length} page${off.length === 1 ? "" : "s"} disconnected`}</span>
          <span className="ml-auto">
            <ConnectButton page={off[0]} />
          </span>
        </div>
      )}
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 tabular-nums">
      <dt className="whitespace-nowrap text-muted-foreground">{label}</dt>
      <dd className="ml-auto font-medium whitespace-nowrap">{children}</dd>
    </div>
  );
}
