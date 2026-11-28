"use client";

import { useState } from "react";
import { ArrowRightIcon, CircleCheckIcon, SquareIcon } from "lucide-react";
import { AgentSteps } from "@/components/saella/agent-steps";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { CleanFix } from "@/lib/mock/lead-agent";
import { fmt } from "@/lib/mock/contacts";
import { SCROLL_DIALOG_TABLE } from "@/lib/scroll";
import type { useAgentRun } from "@/lib/use-agent-run";
import { cn } from "@/lib/utils";

// Self-upload › "Clean this upload" (PATTERNS 9.20): the agent checks the contacts just uploaded for the same address
// saved twice, mistyped addresses and missing names, one step after another with Stop. Then it shows what it would
// change (one count line, the affected rows, each one can be left out) and changes nothing until Apply. Undo is in the
// toast that follows (contacts-screen.tsx).

const name = (c: { firstName: string; lastName: string }) => `${c.firstName} ${c.lastName}`.trim();

function Change({ fix }: { fix: CleanFix }) {
  if (fix.kind === "duplicate")
    return (
      <span>
        Merge into <span className="font-medium">{fix.into.company}</span>
        <span className="text-muted-foreground">: same email</span>
      </span>
    );
  if (fix.kind === "email")
    return (
      <span className="flex min-w-0 items-center gap-1.5">
        <span className="truncate text-muted-foreground line-through">{fix.contact.email}</span>
        <ArrowRightIcon aria-label="to" className="size-3.5 shrink-0 text-muted-foreground" />
        <span className="truncate font-medium">{fix.email}</span>
      </span>
    );
  return (
    <span>
      Name: <span className="font-medium">{name(fix)}</span>
    </span>
  );
}

export function CleanUploadDialog({
  open,
  onOpenChange,
  run,
  uploadCount,
  fixes,
  onApply,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  run: ReturnType<typeof useAgentRun>;
  /** Contacts in the upload being checked. */
  uploadCount: number;
  fixes: CleanFix[];
  /** The fixes the user kept ticked. */
  onApply: (fixes: CleanFix[]) => void;
}) {
  // Every fix starts ticked; a new check (new fixes) starts ticked again.
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [prevFixes, setPrevFixes] = useState(fixes);
  if (prevFixes !== fixes) {
    setPrevFixes(fixes);
    setSkipped(new Set());
  }
  const kept = fixes.filter((f) => !skipped.has(f.contact.id));
  const done = run.phase === "done";
  const counts = (["duplicate", "email", "name"] as const)
    .map((k) => ({ k, n: fixes.filter((f) => f.kind === k).length }))
    .filter((x) => x.n > 0)
    .map(({ k, n }) =>
      k === "duplicate"
        ? `${fmt(n)} ${n === 1 ? "duplicate" : "duplicates"} to merge`
        : k === "email"
          ? `${fmt(n)} ${n === 1 ? "email" : "emails"} to fix`
          : `${fmt(n)} ${n === 1 ? "name" : "names"} to fill`
    );
  const allOn = kept.length === fixes.length;

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        // Closing while it checks stops it; nothing has changed yet either way.
        if (!o && run.phase === "running") run.stop();
        onOpenChange(o);
      }}
    >
      <DialogContent className={cn(done && fixes.length > 0 && "sm:max-w-2xl")}>
        <DialogHeader>
          <DialogTitle>Clean this upload</DialogTitle>
          <DialogDescription className="tabular-nums">
            {fmt(uploadCount)} {uploadCount === 1 ? "contact" : "contacts"} from your last upload
          </DialogDescription>
        </DialogHeader>

        <AgentSteps steps={run.steps} label="Clean-up steps" />

        {done && fixes.length === 0 && (
          <p className="flex items-center gap-2 text-sm">
            <CircleCheckIcon aria-hidden className="size-4 text-success-soft-foreground" />
            Nothing to fix
          </p>
        )}
        {done && fixes.length > 0 && (
          <div className="flex flex-col gap-3">
            <p className="text-sm font-medium tabular-nums">{counts.join(" · ")}</p>
            <div className={cn("overflow-hidden rounded-lg border", SCROLL_DIALOG_TABLE)}>
              <Table aria-label="Changes to make" className="text-dense">
                <TableHeader>
                  <TableRow>
                    <TableHead className="w-10">
                      <Checkbox
                        aria-label="Apply all changes"
                        checked={allOn ? true : kept.length === 0 ? false : "indeterminate"}
                        onCheckedChange={(v) => setSkipped(v === true ? new Set() : new Set(fixes.map((f) => f.contact.id)))}
                      />
                    </TableHead>
                    <TableHead>Contact</TableHead>
                    <TableHead>Change</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {fixes.map((f) => {
                    const on = !skipped.has(f.contact.id);
                    return (
                      <TableRow key={f.contact.id} data-state={on ? "selected" : undefined}>
                        <TableCell>
                          <Checkbox
                            aria-label={`Apply change to ${f.contact.email}`}
                            checked={on}
                            onCheckedChange={(v) =>
                              setSkipped((s) => {
                                const next = new Set(s);
                                if (v === true) next.delete(f.contact.id);
                                else next.add(f.contact.id);
                                return next;
                              })
                            }
                          />
                        </TableCell>
                        <TableCell className="max-w-56">
                          <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="truncate font-medium">{name(f.contact) || f.contact.company}</span>
                            <span className="truncate text-muted-foreground" title={f.contact.email}>
                              {name(f.contact) ? f.contact.company : f.contact.email}
                            </span>
                          </div>
                        </TableCell>
                        <TableCell className="max-w-72">
                          <Change fix={f} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          </div>
        )}
        {run.phase === "stopped" && <p className="text-sm">Stopped. Nothing was changed.</p>}

        <DialogFooter>
          {run.phase === "running" ? (
            <Button variant="outline" onClick={run.stop}>
              <SquareIcon data-icon="inline-start" className="fill-current" />
              Stop
            </Button>
          ) : done && fixes.length > 0 ? (
            <>
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button disabled={kept.length === 0} onClick={() => onApply(kept)}>
                Apply {fmt(kept.length)} {kept.length === 1 ? "change" : "changes"}
              </Button>
            </>
          ) : (
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
