"use client";

// "By network" (design "L1", All networks only): one card per network, its numbers under its own names (Likes,
// Replies, Clicks…), never added across networks (AC-SOC-M-03). A click on a card filters the screen to that network.
// Changes count only pages that were there for both ranges (B1); a network that isn't sharing stats says so, with a
// plug to connect again.

import { InfoIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { NETWORK_STATS, type InsightNetwork } from "@/lib/mock/social-insights";
import { cn } from "@/lib/utils";
import { NetworkIcon } from "../../_components/network-icon";
import { type Page, type Span, LINKEDIN_VIEWS, NET_NAME, chgD, chgN, cmpOf, countOf, folChg, follow, fr, int, netNum, sum } from "./insights-model";
import { ChangeText, ConnectButton, GreyNote, NotProvided, npWhy } from "./insights-parts";

export function NetworkCards({ pages, networks, span, onNetwork }: { pages: Page[]; networks: InsightNetwork[]; span: Span; onNetwork: (n: InsightNetwork) => void }) {
  return (
    <section aria-labelledby="by-network" className="flex flex-col gap-3">
      <h2 id="by-network" className="font-heading text-base font-medium">
        By network
      </h2>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {networks.map((n) => (
          <NetworkCard key={n} network={n} pages={pages.filter((p) => p.network === n)} span={span} onOpen={() => onNetwork(n)} />
        ))}
      </div>
    </section>
  );
}

function NetworkCard({ network, pages, span: S, onOpen }: { network: InsightNetwork; pages: Page[]; span: Span; onOpen: () => void }) {
  const stats = NETWORK_STATS[network];
  const cur = sum(pages, S.s, S.e);
  const f = follow(pages, S.s, S.e);
  const none = !cur.stats;
  const c = none ? null : cmpOf(pages, S);
  const ok = c?.v.k === "ok";
  const all = c ? c.act.length + c.left.length : 0;
  const fa = ok ? follow(c!.act, S.s, S.e) : null;
  const fb = ok ? follow(c!.act, S.cs, S.ce) : null;
  const tip = ok ? `vs ${fr(S.cs, S.ce)}${c!.left.length ? ` · ${c!.act.length} of ${all} ${stats.unit === "Page" ? "Pages" : "accounts"}` : ""}` : undefined;
  const fix = pages.find((p) => !p.stats && !p.profile);

  // The compare column: the difference per row as a number ("▼ 1,154", "▲ 12K"); the full number it was in the tip.
  // Some Pages left out (not there for both ranges, B1): the row total counts them, the change does not, so the tip names both sides.
  const part = ok && c!.left.length ? `${c!.act.length} of ${all} ${stats.unit === "Page" ? "Pages" : "accounts"}: ` : "";
  // Followers compares net followers of the two ranges (folChg: % never shown here, so the difference alone).
  const slot = (a: number | null | undefined, b: number | null | undefined, fol = false) => {
    if (!ok) return null;
    const x = fol ? (a != null && b != null ? folChg(a, b) : null) : chgD(a, b);
    const tipOf = (b: number) =>
      fol ? (part ? `${part}${netNum(a!)} vs ${netNum(b)}` : `${fr(S.cs, S.ce)}: ${b < 0 ? "lost" : "gained"} ${int(Math.abs(b))}`) : part ? `${part}${int(a!)} vs ${int(b)}` : `Was ${int(b)}`;
    return <span className="w-16 text-right text-xs">{x && b != null ? <ChangeText chg={fol ? { ...x, text: x.text.replace(/ \(.*\)$/, "") } : x} tip={tipOf(b)} /> : null}</span>;
  };

  return (
    <div
      className="flex min-w-0 cursor-pointer flex-col gap-2.5 rounded-card border bg-card p-4 transition-colors hover:bg-muted/50"
      onClick={(e) => {
        if ((e.target as HTMLElement).closest("button, a, [tabindex]")) return;
        onOpen();
      }}
    >
      <div className="flex min-w-0 items-center gap-2">
        <NetworkIcon network={network} size={20} />
        {/* The card's real button for keyboards; a click anywhere on the card does the same. */}
        <Button variant="ghost" className="h-auto min-w-0 justify-start border-0 p-0 font-medium hover:bg-transparent" onClick={onOpen}>
          <span className="truncate">{NET_NAME[network]}</span>
        </Button>
        <span className="ml-auto shrink-0 text-xs text-muted-foreground">{countOf(network, pages)}</span>
      </div>

      <div className="flex flex-col gap-0.5">
        <span className="flex items-center gap-1 text-sm text-muted-foreground">
          Views
          {network === "linkedin" && (
            <Hint label={LINKEDIN_VIEWS}>
              <InfoIcon tabIndex={0} aria-label={LINKEDIN_VIEWS} className="size-3.5 rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50" />
            </Hint>
          )}
        </span>
        {none ? (
          <NotProvided why={npWhy(pages[0])} className="py-1 text-base" />
        ) : (
          <span className={cn("text-2xl font-medium tracking-tight tabular-nums", cur.views === null && "text-subtle-foreground")}>{cur.views === null ? "–" : int(cur.views)}</span>
        )}
        {c && (
          <span className="min-h-5 text-sm">
            {ok ? (
              (() => {
                const x = chgN(c.a!.views, c.b!.views);
                return x ? <ChangeText chg={x} tip={tip} /> : null;
              })()
            ) : (
              <GreyNote text={c.v.k === "ok" ? "" : c.v.text} tip={c.v.k === "ok" ? undefined : c.v.tip} />
            )}
          </span>
        )}
      </div>

      <dl className="flex flex-col gap-1.5 border-t pt-2.5 text-sm">
        {/* Net followers in the range, as every other row counts the range; the total on hover (as the KPI card). */}
        <Row label="Followers" extra={slot(fa?.gain, fb?.gain, true)}>
          {none ? (
            <NotProvided />
          ) : f ? (
            <Hint label={`${int(f.end)} followers in total`}>
              <span tabIndex={0} className="rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50">
                {netNum(f.gain)}
              </span>
            </Hint>
          ) : (
            "–"
          )}
        </Row>
        <Row label="Posts" extra={slot(c?.a?.posts, c?.b?.posts)}>
          {int(cur.posts)}
        </Row>
        {!none &&
          stats.rows.map(([k, label]) => (
            <Row key={k} label={label} extra={slot(c?.a?.rows[k], c?.b?.rows[k])}>
              {cur.views === null ? "–" : int(cur.rows[k] ?? 0)}
            </Row>
          ))}
      </dl>

      {none && (
        <div className="mt-auto flex items-center gap-2 border-t pt-2 text-sm text-muted-foreground">
          {npWhy(pages[0])}
          {fix && (
            <span className="ml-auto">
              <ConnectButton page={fix} label="Connect again to allow stats" />
            </span>
          )}
        </div>
      )}
    </div>
  );
}

function Row({ label, extra, children }: { label: string; extra?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-2 tabular-nums">
      <dt className="whitespace-nowrap text-muted-foreground">{label}</dt>
      <dd className="ml-auto font-medium whitespace-nowrap">{children}</dd>
      {extra}
    </div>
  );
}
