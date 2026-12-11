"use client";

import { useState } from "react";
import { toast } from "sonner";
import { newDomainRecords } from "@/app/(app)/settings/_components/data";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { WORKSPACE } from "@/lib/mock/workspace";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * "Send to my IT" on the domain step (Getting started, guide-card.tsx): the DNS records go to whoever runs the domain,
 * so a newcomer without DNS access isn't stuck. The preview is what they get: the records Settings › Domain lists for
 * the workspace domain (newDomainRecords). Mock: a toast; backend: an email with the records and the Domain page's link.
 * `onSent`: the chat carries on (a card to check the records once IT is done). `asLink`: the quiet way out of the
 * walk-through, a neutral link next to its solid button.
 */
export function SendToItDialog({ onSent, asLink = false }: { onSent?: (to: string) => void; asLink?: boolean }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const domain = WORKSPACE.domain;
  const records = newDomainRecords(domain);
  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        setOpen(v);
        if (!v) setError(null);
      }}
    >
      <DialogTrigger asChild>
        {asLink ? (
          <Button variant="link" className="-mx-1 h-auto rounded-sm px-1 py-0.5 text-sm font-medium text-foreground hover:bg-muted">
            Send to my IT
          </Button>
        ) : (
          <Button size="sm" variant="outline">
            Send to my IT
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-3xl">
        <form
          className="flex min-h-0 flex-col gap-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const to = email.trim();
            if (!to) return setError("Enter their email.");
            if (!EMAIL_RE.test(to)) return setError("That doesn't look like an email address.");
            toast.success(`Sent to ${to}`, { description: `The DNS records for ${domain}.` });
            setOpen(false);
            setEmail("");
            onSent?.(to);
          }}
        >
          <DialogHeader>
            <DialogTitle>Send the DNS records to your IT</DialogTitle>
            <DialogDescription>They add these at your DNS host. You can keep going meanwhile.</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={error ? true : undefined}>
              <FieldLabel htmlFor="it-email">Their email</FieldLabel>
              <Input
                id="it-email"
                type="email"
                autoComplete="off"
                placeholder="it@yourcompany.com"
                value={email}
                aria-invalid={error ? true : undefined}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setError(null);
                }}
              />
              {error && <FieldError>{error}</FieldError>}
            </Field>
            <Field>
              <FieldTitle>What they get</FieldTitle>
              <div className="flex flex-col gap-3 rounded-card border p-4 text-sm">
                <p>
                  <span className="text-muted-foreground">Subject: </span>DNS records for {domain}
                </p>
                <p>Please add these records at the DNS host of {domain}, so we can send email from it. Ownership first.</p>
                <div className="rounded-card border">
                  <Table className="text-dense">
                    <TableHeader>
                      <TableRow>
                        <TableHead className="w-24">Type</TableHead>
                        <TableHead className="w-44">Name / Host</TableHead>
                        <TableHead>Value</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {records.map((r) => (
                        <TableRow key={r.purpose}>
                          <TableCell className="font-mono">{r.type}</TableCell>
                          <TableCell className="font-mono break-all whitespace-normal">{r.host}</TableCell>
                          <TableCell className="font-mono break-all whitespace-normal">{r.value}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              </div>
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Send</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
