"use client";

import { useEffect, useRef, useState } from "react";
import { TagInput } from "@/components/saella/tag-input";
import { useAskBeforeClose } from "@/components/saella/unsaved-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { type Contact, normalizeTags } from "@/lib/mock/contacts";
import { useFocusReturn } from "@/lib/use-focus-return";

// Add or edit one contact (PRD Contacts AC-CON-M-01 name, email, company, position; AC-CON-M-03 edit any
// field). Email is the only required field (CON-SEQ-004). On edit, tags are replaced, not merged (CON-SEQ-003).
export type ContactDraft = Omit<Contact, "id" | "addedOn" | "unreachable" | "caution" | "lastSent">;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function ContactDialog({
  open,
  contact,
  tagSuggestions,
  takenBy,
  onOpenChange,
  onSave,
}: {
  open: boolean;
  /** Edit this contact; empty = add. */
  contact?: Contact;
  tagSuggestions: string[];
  /** Edit only: another contact that already has this email + company (AC-CON-M-02, unique per BR-RULE-CON-05). */
  takenBy?: (draft: Pick<Contact, "email" | "company">) => Contact | undefined;
  onOpenChange: (open: boolean) => void;
  onSave: (draft: ContactDraft) => void;
}) {
  const focus = useFocusReturn(() => document.querySelector<HTMLElement>("#page-content input[type=search]"));
  const changed = useRef(false);
  const guard = useAskBeforeClose({
    filled: () => changed.current,
    title: contact ? "Discard your changes?" : "Discard this contact?",
    description: contact ? "They aren't saved yet." : "It hasn't been added yet.",
    close: () => onOpenChange(false),
  });
  return (
    <Dialog open={open} onOpenChange={guard.onOpenChange}>
      <DialogContent className="sm:max-w-xl" {...focus}>
        {open && (
          <ContactForm
            key={contact?.id ?? "new"}
            contact={contact}
            tagSuggestions={tagSuggestions}
            takenBy={takenBy}
            onCancel={() => guard.onOpenChange(false)}
            onChanged={(on) => {
              changed.current = on;
            }}
            onSave={onSave}
          />
        )}
      </DialogContent>
      {guard.ask}
    </Dialog>
  );
}

function ContactForm({
  contact,
  tagSuggestions,
  takenBy,
  onCancel,
  onChanged,
  onSave,
}: {
  contact?: Contact;
  tagSuggestions: string[];
  takenBy?: (draft: Pick<Contact, "email" | "company">) => Contact | undefined;
  onCancel: () => void;
  /** Whether the form differs from how it opened. */
  onChanged: (on: boolean) => void;
  onSave: (draft: ContactDraft) => void;
}) {
  const [start] = useState<ContactDraft>({
    firstName: contact?.firstName ?? "",
    lastName: contact?.lastName ?? "",
    email: contact?.email ?? "",
    company: contact?.company ?? "",
    position: contact?.position ?? "",
    phone: contact?.phone ?? "",
    tags: contact?.tags ?? [],
  });
  const [d, setD] = useState(start);
  useEffect(() => onChanged(JSON.stringify(d) !== JSON.stringify(start)));
  const [touched, setTouched] = useState(false);
  const taken = contact && EMAIL_RE.test(d.email.trim()) ? takenBy?.({ email: d.email.trim(), company: d.company.trim() }) : undefined;
  const emailError = !d.email.trim()
    ? "Enter an email address"
    : !EMAIL_RE.test(d.email.trim())
      ? "This doesn't look like an email address"
      : taken
        ? `${`${taken.firstName} ${taken.lastName}`.trim() || "Another contact"} already has this email${d.company.trim() ? ` at ${d.company.trim()}` : ""}. Edit that contact instead.`
        : undefined;
  const set = (k: keyof ContactDraft) => (e: React.ChangeEvent<HTMLInputElement>) => setD({ ...d, [k]: e.target.value });

  return (
    <form
      className="flex flex-col gap-6"
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        // Focus the field with the error (PATTERNS.md §9.11).
        if (emailError) return document.getElementById("ct-email")?.focus();
        onSave({
          ...d,
          email: d.email.trim().toLowerCase(),
          firstName: d.firstName.trim(),
          lastName: d.lastName.trim(),
          company: d.company.trim(),
          position: d.position?.trim() || undefined,
          phone: d.phone?.trim() || undefined,
        });
      }}
    >
      <DialogHeader>
        <DialogTitle>{contact ? "Edit contact" : "Add contact"}</DialogTitle>
        {/* AC-CON-M-02 told where it happens: adding an email already saved for the same company updates it. */}
        <DialogDescription className={contact ? "sr-only" : undefined}>
          {contact ? "Change any field of this contact." : "If this email is already saved for the same company, it is updated instead."}
        </DialogDescription>
      </DialogHeader>
      <FieldGroup>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="ct-first">First name</FieldLabel>
            <Input id="ct-first" value={d.firstName} onChange={set("firstName")} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ct-last">Last name</FieldLabel>
            <Input id="ct-last" value={d.lastName} onChange={set("lastName")} />
          </Field>
        </div>
        <Field data-invalid={(touched && emailError) || undefined}>
          <FieldLabel htmlFor="ct-email">Email</FieldLabel>
          <Input id="ct-email" type="email" spellCheck={false} autoComplete="off" placeholder="name@company.com" value={d.email} onChange={set("email")} onBlur={() => setTouched(true)} aria-invalid={(touched && Boolean(emailError)) || undefined} aria-describedby={touched && emailError ? "ct-email-error" : undefined} />
          {touched && emailError && <FieldError id="ct-email-error">{emailError}</FieldError>}
        </Field>
        <div className="grid gap-6 sm:grid-cols-2">
          <Field>
            <FieldLabel htmlFor="ct-company">Company</FieldLabel>
            <Input id="ct-company" value={d.company} onChange={set("company")} />
          </Field>
          <Field>
            <FieldLabel htmlFor="ct-position">Position</FieldLabel>
            <Input id="ct-position" placeholder="e.g. Purchasing manager" value={d.position} onChange={set("position")} />
          </Field>
        </div>
        <Field>
          <FieldLabel htmlFor="ct-phone">Phone</FieldLabel>
          <Input id="ct-phone" type="tel" value={d.phone} onChange={set("phone")} />
        </Field>
        <Field>
          <FieldLabel htmlFor="ct-tags">Tags</FieldLabel>
          <TagInput id="ct-tags" value={d.tags} onChange={(t) => setD({ ...d, tags: normalizeTags(t) })} suggestions={tagSuggestions} />
        </Field>
      </FieldGroup>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit">{contact ? "Save changes" : "Add contact"}</Button>
      </DialogFooter>
    </form>
  );
}
