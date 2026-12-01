"use client";

import { ChevronLeftIcon, ChevronRightIcon, ChevronsLeftIcon, ChevronsRightIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

// A table footer's paging, after shadcn's data-table pagination (designer 2026-12-01, from a reference): "Rows per page"
// with its select, "Page 2 of 6", then first / previous / next / last. The caller keeps the count on the left
// ("1 – 50 of 157 companies") and goes back to the first page when the size changes.

export function TablePager({
  id,
  pageIndex,
  pageCount,
  pageSize,
  sizes = [20, 50, 100],
  onPage,
  onSize,
  label = "Pages",
}: {
  /** Unique per page, for the select's label. */
  id: string;
  pageIndex: number;
  pageCount: number;
  pageSize: number;
  sizes?: number[];
  onPage: (index: number) => void;
  onSize: (size: number) => void;
  /** The nav's accessible name, e.g. "Company pages". */
  label?: string;
}) {
  const last = Math.max(0, pageCount - 1);
  const options = sizes.includes(pageSize) ? sizes : [...sizes, pageSize].sort((a, b) => a - b);
  return (
    <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-sm">
      <div className="flex items-center gap-2">
        <span id={id} className="font-medium">
          Rows per page
        </span>
        <Select value={String(pageSize)} onValueChange={(v) => onSize(Number(v))}>
          <SelectTrigger size="sm" className="w-20 tabular-nums" aria-labelledby={id}>
            <SelectValue />
          </SelectTrigger>
          <SelectContent side="top">
            <SelectGroup>
              {options.map((size) => (
                <SelectItem key={size} value={String(size)} className="tabular-nums">
                  {size}
                </SelectItem>
              ))}
            </SelectGroup>
          </SelectContent>
        </Select>
      </div>
      <span className="font-medium tabular-nums" aria-live="polite">
        Page {pageIndex + 1} of {Math.max(1, pageCount)}
      </span>
      <nav aria-label={label} className="flex items-center gap-2">
        <Button variant="outline" size="icon-sm" aria-label="First page" disabled={pageIndex === 0} onClick={() => onPage(0)}>
          <ChevronsLeftIcon />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Previous page" disabled={pageIndex === 0} onClick={() => onPage(pageIndex - 1)}>
          <ChevronLeftIcon />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Next page" disabled={pageIndex >= last} onClick={() => onPage(pageIndex + 1)}>
          <ChevronRightIcon />
        </Button>
        <Button variant="outline" size="icon-sm" aria-label="Last page" disabled={pageIndex >= last} onClick={() => onPage(last)}>
          <ChevronsRightIcon />
        </Button>
      </nav>
    </div>
  );
}
