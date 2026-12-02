"use client";

import { ArrowDownIcon, ArrowUpDownIcon, ArrowUpIcon, ChevronLeftIcon, ChevronRightIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { TableHead } from "@/components/ui/table";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { cn } from "@/lib/utils";
import { n } from "./run-model";

// The detail panel's tables, after Beautiful UI's RecordsTable and FilterTable (MIT): dense rows split by thin column
// lines under a sticky header, a sort arrow beside the column name (faint on hover, solid on the sorted column), status
// chips with live counts right above the table, rows that fade in when the filter changes, and the count and pages in
// the frame's own footer. Saella keeps its own Table, tokens and rules (PATTERNS 9.1): every column left-aligned, the
// header in table-head, no avatars or row numbers (Saella's tables have neither).

/** Thin vertical lines between cells, none after the last (PATTERNS 9.16, as the batch report). */
export const DIVIDER = "border-r border-border/50 last:border-r-0";
/** Records Table density: 13px text, ~36px rows. */
export const DENSE = "text-dense [&_td]:py-2 [&_th]:h-9";
/** A table inside the agent's message (Grok's inline table, designer 2026-12-02): no frame or fill, thin row lines, the
 *  header row in muted text; the first column starts on the text's edge. */
export const INLINE_TABLE =
  "border-separate border-spacing-0 overflow-hidden rounded-xl border border-border/70 text-[15px] [&_thead]:bg-muted/60 [&_th]:h-10 [&_th]:px-4 [&_th]:font-semibold [&_th]:text-foreground [&_td]:px-4 [&_td]:py-2.5 [&_tr]:border-0 [&_tbody_td]:border-t [&_tbody_td]:border-border/60";
/** A row coming in when the filter changes (FilterTable): a short fade and drop; off under reduced motion. */
export const ROW_IN = "animate-in fade-in slide-in-from-top-1 fill-mode-backwards duration-300 ease-emphasized motion-reduce:animate-none";
export const rowDelay = (i: number) => ({ animationDelay: `${Math.min(i, 12) * 18}ms` });

/**
 * The frame of a table inside the detail panel: the panel scrolls, the table doesn't (no box inside a box), its header
 * sticks to the panel's top. overflow-clip keeps the rounded corners without making the frame a scroller, so the
 * sticky header still follows the panel. Pair with `table-fixed` and column widths so the columns fit the panel and
 * long cells truncate instead of scrolling sideways.
 */
export const PANEL_TABLE =
  "overflow-clip rounded-lg border *:data-[slot=table-container]:max-h-none *:data-[slot=table-container]:overflow-visible";

export type Sort<K extends string> = { key: K; dir: 1 | -1 } | null;
/** Same column: flips the order; another column: ascending. */
export const nextSort = <K extends string>(s: Sort<K>, key: K): Sort<K> => (s?.key === key ? { key, dir: s.dir === 1 ? -1 : 1 } : { key, dir: 1 });

export function SortHead<K extends string>({
  label,
  col,
  sort,
  onSort,
  className,
}: {
  label: string;
  col: K;
  sort: Sort<K>;
  onSort: (s: Sort<K>) => void;
  className?: string;
}) {
  const dir = sort?.key === col ? sort.dir : 0;
  const on = dir !== 0;
  return (
    <TableHead className={className} aria-sort={on ? (dir === 1 ? "ascending" : "descending") : undefined}>
      {/* Same control as DataTable's header (components/saella/data-table.tsx). */}
      <Button
        variant="ghost"
        size="xs"
        onClick={() => onSort(nextSort(sort, col))}
        className={cn(
          "group/sort -mx-1 h-auto gap-1 rounded-sm border-0 px-1 py-0 text-[length:inherit] font-[inherit] text-[color:inherit] hover:bg-transparent hover:text-foreground",
          on && "text-foreground"
        )}
      >
        {label}
        {on ? (
          dir === 1 ? (
            <ArrowUpIcon aria-hidden className="size-3.5" />
          ) : (
            <ArrowDownIcon aria-hidden className="size-3.5" />
          )
        ) : (
          <ArrowUpDownIcon aria-hidden className="size-3.5 opacity-0 transition-opacity group-hover/sort:opacity-50 group-focus-visible/sort:opacity-50" />
        )}
      </Button>
    </TableHead>
  );
}

export type Chip<K extends string> = { key: K; label: string; count: number; icon?: LucideIcon };

/**
 * Status chips over the table (FilterTable): one per status the rows actually have, each with its live count; the
 * pressed one takes the brand tint. Two or three choices only (PATTERNS 9.1); more go in one Select (FilterSelect).
 * Nothing to filter (All plus a single status) shows nothing.
 */
export function FilterChips<K extends string>({
  chips,
  value,
  onChange,
  label,
}: {
  chips: Chip<K>[];
  value: K;
  onChange: (v: K) => void;
  label: string;
}) {
  const shown = chips.filter((c, i) => i === 0 || c.count > 0);
  if (shown.length <= 2) return null;
  return (
    <ToggleGroup type="single" size="sm" aria-label={label} value={value} onValueChange={(v) => v && onChange(v as K)} className="gap-1">
      {shown.map((c) => {
        const Icon = c.icon;
        return (
          <ToggleGroupItem key={c.key} value={c.key} aria-label={`${c.label}, ${n(c.count)}`} className="gap-1.5 px-2.5 font-normal data-[state=on]:font-medium">
            {Icon && <Icon aria-hidden className="text-muted-foreground group-data-[state=on]/toggle:text-current" />}
            {c.label}
            <span className="text-muted-foreground tabular-nums group-data-[state=on]/toggle:text-current">{n(c.count)}</span>
          </ToggleGroupItem>
        );
      })}
    </ToggleGroup>
  );
}

/** Four or more statuses: one Select with the count after each (PATTERNS 9.1 "Bộ lọc gọn", 9.7). */
export function FilterSelect<K extends string>({
  chips,
  value,
  onChange,
  label,
}: {
  chips: Chip<K>[];
  value: K;
  onChange: (v: K) => void;
  label: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as K)}>
      <SelectTrigger size="sm" className="w-44" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {chips
          .filter((c, i) => i === 0 || c.count > 0)
          .map((c) => (
            <SelectItem key={c.key} value={c.key}>
              <span>
                {c.label} <span className="text-muted-foreground tabular-nums">· {n(c.count)}</span>
              </span>
            </SelectItem>
          ))}
      </SelectContent>
    </Select>
  );
}

export const PAGE_SIZES = [10, 25];

/** The frame's footer (PATTERNS 9.1: count and pages right under the rows): "1–10 of 214", rows per page, pages. */
export function TableFooterBar({
  total,
  page,
  size,
  onPage,
  onSize,
  noun,
  extra,
}: {
  total: number;
  page: number;
  size: number;
  onPage: (p: number) => void;
  onSize: (s: number) => void;
  noun: string;
  /** After the count: "Select all N matching" (PATTERNS 9.1). */
  extra?: React.ReactNode;
}) {
  const pages = Math.max(1, Math.ceil(total / size));
  const shown = Math.min(size, total - page * size);
  return (
    <div className="flex min-h-11 flex-wrap items-center gap-x-6 gap-y-2 border-t px-3 py-1.5 text-sm">
      <div className="flex items-center gap-4">
        <p className="text-muted-foreground tabular-nums">{total ? `${n(page * size + 1)}–${n(page * size + shown)} of ${n(total)}` : `0 ${noun}`}</p>
        {extra}
      </div>
      {total > PAGE_SIZES[0] && (
        <div className="flex items-center gap-2">
          <span className="text-muted-foreground">Rows</span>
          <Select value={String(size)} onValueChange={(v) => onSize(Number(v))}>
            <SelectTrigger size="sm" aria-label="Rows per page" className="w-18">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {PAGE_SIZES.map((k) => (
                <SelectItem key={k} value={String(k)}>
                  {k}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      )}
      {pages > 1 && (
        <div className="ml-auto flex items-center gap-2">
          <span className="font-medium tabular-nums">
            Page {page + 1} of {pages}
          </span>
          <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={page === 0} onClick={() => onPage(page - 1)}>
            <ChevronLeftIcon />
          </Button>
          <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={page >= pages - 1} onClick={() => onPage(page + 1)}>
            <ChevronRightIcon />
          </Button>
        </div>
      )}
    </div>
  );
}
