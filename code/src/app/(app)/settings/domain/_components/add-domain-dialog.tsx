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
import { Field, FieldDescription, FieldError, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { useAskBeforeClose } from "@/components/saella/unsaved-dialog";
import { useFocusReturn } from "@/lib/use-focus-return";

// Add the sending domain (AC-EC-D-01): normalised and validated; one per workspace (live app API).
export function AddDomainDialog({
  open,
  onOpenChange,
  validate,
  onAdd,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Returns an error message, or null when the domain can be added. */
  validate: (domain: string) => string | null;
  onAdd: (domain: string) => void;
}) {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const focus = useFocusReturn();

  const close = () => {
    onOpenChange(false);
    setValue("");
    setError(null);
  };
  const guard = useAskBeforeClose({
    filled: () => value.trim() !== "",
    title: "Discard this domain?",
    description: "It hasn't been added yet.",
    close,
  });

  return (
    <Dialog open={open} onOpenChange={guard.onOpenChange}>
      <DialogContent className="sm:max-w-md" {...focus}>
        <form
          className="flex flex-col gap-6"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            const err = validate(value);
            if (err) {
              setError(err);
              document.getElementById("add-domain")?.focus();
              return;
            }
            onAdd(value);
            close();
          }}
        >
          <DialogHeader>
            <DialogTitle>Add your sending domain</DialogTitle>
            <DialogDescription>Use a domain your company owns. You prove it with a few DNS records.</DialogDescription>
          </DialogHeader>
          <Field data-invalid={error ? true : undefined}>
            <FieldLabel htmlFor="add-domain">Domain</FieldLabel>
            <Input
              id="add-domain"
              placeholder="mail.yourcompany.com"
              inputMode="url"
              autoComplete="off"
              spellCheck={false}
              value={value}
              onChange={(e) => {
                setValue(e.target.value);
                setError(null);
              }}
              aria-invalid={error ? true : undefined}
              aria-describedby="add-domain-help"
            />
            {error ? (
              <FieldError id="add-domain-help">{error}</FieldError>
            ) : (
              <FieldDescription id="add-domain-help">A subdomain such as send.yourcompany.com keeps your main domain&apos;s mail apart.</FieldDescription>
            )}
          </Field>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="outline">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit">Add domain</Button>
          </DialogFooter>
        </form>
      </DialogContent>
      {guard.ask}
    </Dialog>
  );
}
