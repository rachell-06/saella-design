"use client";

import { useEffect, useState } from "react";
import { CheckIcon, PencilLineIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { DENSE, DIVIDER } from "./agent-tables";
import { NAME_FIXES, useNameFixes } from "./name-fixes";

// The agent's proposed edit to the found list, after Beautiful UI's DiffTable (MIT): it plays once (the registry names
// tint and strike through, then the new names come in) and rests on the finished diff. Each changed row is the control:
// click it (or its checkbox) to leave that change out; the header checkbox takes all. Nothing changes until Apply;
// after, one line with Undo. Red and green are Saella's soft families, with the strike-through and the column names
// saying the same thing for anyone who can't tell the colours apart.

const STAGE_MS = [180, 260];
const reduced = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function NameFixesTable({ run }: { run: number }) {
  const fx = useNameFixes(run);
  // 0 plain · 1 the old names marked · 2 the new names in, the diff settled (straight to 2 once seen, or reduced motion).
  const [stage, setStage] = useState(() => (fx.played || reduced() ? 2 : 0));
  useEffect(() => {
    if (stage < 2) {
      const t = window.setTimeout(() => setStage(stage + 1), STAGE_MS[stage]);
      return () => window.clearTimeout(t);
    }
    if (!fx.played) fx.markPlayed();
  }, [stage, fx]);

  if (!NAME_FIXES.length || fx.status === "dismissed") return null;
  const total = NAME_FIXES.length;
  const kept = NAME_FIXES.filter((f) => !fx.skipped.includes(f.id));

  if (fx.status === "applied")
    return (
      <div className="flex items-center gap-3 text-sm animate-in fade-in duration-200 motion-reduce:animate-none">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-success-soft py-1 pr-2.5 pl-1 font-medium text-success-soft-foreground animate-in zoom-in-95 duration-200 motion-reduce:animate-none">
          <span className="flex size-4.5 items-center justify-center rounded-full bg-success text-success-foreground">
            <CheckIcon aria-hidden className="size-3" strokeWidth={3} />
          </span>
          {kept.length} {kept.length === 1 ? "name" : "names"} tidied for your emails
        </span>
        <Button variant="link" className="h-auto border-0 p-0" onClick={fx.undo}>
          Undo
        </Button>
      </div>
    );

  const settled = stage >= 2;
  const all = kept.length === total ? true : kept.length === 0 ? false : "indeterminate";
  return (
    <section aria-label="Proposed name changes" className="overflow-hidden rounded-lg border">
      <header className="flex items-center gap-2 px-3 py-2.5">
        <PencilLineIcon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
        <h3 className="text-sm font-medium">
          Tidy {total} hotel names for your emails
        </h3>
      </header>
      <Table aria-label="Name changes" className={DENSE}>
        <TableHeader>
          <TableRow>
            <TableHead className={cn(DIVIDER, "w-10 pr-0 pl-3")}>
              <Checkbox checked={all} disabled={!settled} onCheckedChange={(v) => fx.setAll(v === true)} aria-label="Include every change" />
            </TableHead>
            <TableHead className={DIVIDER}>In the registry</TableHead>
            <TableHead className={DIVIDER}>In your emails</TableHead>
            <TableHead className={DIVIDER}>City</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {NAME_FIXES.map((f) => {
            const on = !fx.skipped.includes(f.id);
            const marked = on && stage >= 1;
            return (
              <TableRow
                key={f.id}
                aria-selected={on}
                className={cn(settled && "cursor-pointer")}
                onClick={settled ? () => fx.toggle(f.id) : undefined}
              >
                <TableCell className={cn(DIVIDER, "w-10 pr-0 pl-3")} onClick={(e) => e.stopPropagation()}>
                  <Checkbox checked={on} disabled={!settled} onCheckedChange={() => fx.toggle(f.id)} aria-label={`Change ${f.from} to ${f.to}`} />
                </TableCell>
                <TableCell
                  className={cn(
                    DIVIDER,
                    "max-w-64 truncate transition-colors duration-200",
                    marked && "bg-destructive-soft/60 text-destructive-soft-foreground line-through decoration-destructive-soft-foreground/50"
                  )}
                >
                  {f.from}
                </TableCell>
                <TableCell className={cn(DIVIDER, "max-w-64 transition-colors duration-200", settled && on && "bg-success-soft/60")}>
                  <span
                    className={cn(
                      "block truncate transition-[opacity,translate] duration-300 ease-emphasized motion-reduce:transition-none",
                      settled ? "translate-x-0 opacity-100" : "-translate-x-1 opacity-0",
                      on ? "font-medium text-success-soft-foreground" : "text-muted-foreground"
                    )}
                  >
                    {f.to}
                  </span>
                </TableCell>
                <TableCell className={cn(DIVIDER, "text-muted-foreground")}>{f.city}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
      {settled && (
        <footer className="flex min-h-11 items-center justify-between gap-3 border-t px-3 py-1.5 animate-in fade-in slide-in-from-bottom-1 duration-200 motion-reduce:animate-none">
          <span className="text-sm text-muted-foreground tabular-nums">
            {kept.length} of {total} changes
          </span>
          <span className="flex items-center gap-2">
            <Button variant="ghost" size="sm" onClick={fx.dismiss}>
              Keep registry names
            </Button>
            <Button variant="outline" size="sm" disabled={!kept.length} onClick={fx.apply}>
              Apply {kept.length} {kept.length === 1 ? "change" : "changes"}
            </Button>
          </span>
        </footer>
      )}
    </section>
  );
}
