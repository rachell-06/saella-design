"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { InputGroup, InputGroupAddon, InputGroupInput, InputGroupText } from "@/components/ui/input-group";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useAskBeforeClose } from "@/components/saella/unsaved-dialog";
import { useFocusReturn } from "@/lib/use-focus-return";

export type NewSender = { name: string; local: string; domain: string; replyTo: string };

// Add a sender (AC-EC-S-01/02/05; live app EmailSendersSection.tsx): only on the verified domain; starts pending
// and gets a confirmation email. Display name and reply-to are optional (API from_name optional).
export function AddSenderDialog({
  open,
  onOpenChange,
  domains,
  validate,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Verified domains only. */
  domains: string[];
  validate: (s: NewSender) => Partial<Record<keyof NewSender, string>>;
  onAdd: (s: NewSender) => void;
}) {
  const blank: NewSender = { name: "", local: "", domain: domains[0] ?? "", replyTo: "" };
  const [form, setForm] = useState<NewSender>(blank);
  const [errors, setErrors] = useState<Partial<Record<keyof NewSender, string>>>({});
  const focus = useFocusReturn();
  const set = (k: keyof NewSender, v: string) => {
    setForm((f) => ({ ...f, [k]: v }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };
  const close = () => {
    onOpenChange(false);
    setForm(blank);
    setErrors({});
  };
  const guard = useAskBeforeClose({
    filled: () => Boolean(form.local.trim() || form.name.trim() || form.replyTo.trim()),
    title: "Discard this sender?",
    description: "It hasn't been added yet.",
    close,
  });

  return (
    <Dialog open={open} onOpenChange={guard.onOpenChange}>
      <DialogContent className="sm:max-w-lg" {...focus}>
        <form
          className="flex flex-col gap-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const filled = { ...form, domain: form.domain || domains[0] || "" };
            const errs = validate(filled);
            if (Object.values(errs).some(Boolean)) {
              setErrors(errs);
              document.getElementById(errs.local ? "snd-local" : "snd-reply")?.focus();
              return;
            }
            onAdd(filled);
            close();
          }}
        >
          <DialogHeader>
            <DialogTitle>Add a sender</DialogTitle>
            <DialogDescription>We email a confirmation link to the address. It can send once the link is clicked.</DialogDescription>
          </DialogHeader>
          <FieldGroup>
            <Field data-invalid={errors.local ? true : undefined}>
              <FieldLabel htmlFor="snd-local">Address</FieldLabel>
              <div className="flex gap-2">
                <InputGroup>
                  <InputGroupInput
                    id="snd-local"
                    placeholder="contact"
                    autoComplete="off"
                    spellCheck={false}
                    value={form.local}
                    onChange={(e) => set("local", e.target.value)}
                    aria-invalid={errors.local ? true : undefined}
                    aria-describedby={errors.local ? "snd-local-error" : undefined}
                  />
                  {/* One domain (the usual case): it reads as part of the address, not a cut-off disabled field. */}
                  <InputGroupAddon align="inline-end">
                    <InputGroupText>{domains.length > 1 ? "@" : `@${domains[0] ?? ""}`}</InputGroupText>
                  </InputGroupAddon>
                </InputGroup>
                {domains.length > 1 ? (
                  <Select value={form.domain || domains[0]} onValueChange={(v) => set("domain", v)}>
                    <SelectTrigger className="w-56" aria-label="Domain">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectGroup>
                        {domains.map((d) => (
                          <SelectItem key={d} value={d}>
                            {d}
                          </SelectItem>
                        ))}
                      </SelectGroup>
                    </SelectContent>
                  </Select>
                ) : null}
              </div>
              {errors.local && <FieldError id="snd-local-error">{errors.local}</FieldError>}
            </Field>
            <Field>
              <FieldLabel htmlFor="snd-name">Display name (optional)</FieldLabel>
              <Input id="snd-name" placeholder="Sales team" value={form.name} onChange={(e) => set("name", e.target.value)} />
              <FieldDescription>Shown as the sender.</FieldDescription>
            </Field>
            <Field data-invalid={errors.replyTo ? true : undefined}>
              <FieldLabel htmlFor="snd-reply">Reply-to (optional)</FieldLabel>
              <Input
                id="snd-reply"
                type="email"
                autoComplete="off"
                spellCheck={false}
                placeholder="replies@yourcompany.com"
                value={form.replyTo}
                onChange={(e) => set("replyTo", e.target.value)}
                aria-invalid={errors.replyTo ? true : undefined}
                aria-describedby={errors.replyTo ? "snd-reply-error" : undefined}
              />
              {errors.replyTo && <FieldError id="snd-reply-error">{errors.replyTo}</FieldError>}
            </Field>
          </FieldGroup>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Add sender</Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {guard.ask}
    </Dialog>
  );
}
