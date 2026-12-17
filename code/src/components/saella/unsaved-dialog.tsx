"use client";

import { useState } from "react";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { LockedTip } from "@/components/saella/locked-tip";
import { Spinner } from "@/components/ui/spinner";
import { useFocusReturn } from "@/lib/use-focus-return";

/** A dialog's form: closing it (Esc, outside, X, Cancel) asks first once something is typed, else it just closes
 *  (designer 2026-12-16). `onOpenChange` goes on the Dialog, `ask` inside it; the form's own submit calls `close`. */
export function useAskBeforeClose({
  filled,
  title,
  description,
  close,
}: {
  filled: () => boolean;
  title: string;
  description: React.ReactNode;
  close: () => void;
}) {
  const [asking, setAsking] = useState(false);
  return {
    onOpenChange: (open: boolean) => {
      if (open) return;
      if (filled()) setAsking(true);
      else close();
    },
    ask: (
      <UnsavedDialog
        open={asking}
        title={title}
        description={description}
        onKeepEditing={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          close();
        }}
      />
    ),
  };
}

// "Save your changes?" before leaving a page with unsaved work (PATTERNS.md §9.10; pair with useLeaveGuard in
// lib/leave-guard.ts). Button order (designer 2026-11-14: "Keep editing" alone on the left read wrong):
//   [Discard]                      [Keep editing] [Save]
// Discard, the one that loses work, stands apart on the left so it isn't hit by accident; the safe pair sits
// together on the right with Save as the main button (the usual Don't Save · Cancel · Save order). Opening moves
// focus into the dialog without a focus ring on a button; Esc or the overlay keeps editing.
// Nothing to save to yet (a form or a draft in a dialog): leave out onSave, for [Discard] and [Keep editing] only.
export function UnsavedDialog({
  open,
  title,
  description,
  saveLabel = "Save changes",
  discardLabel = "Discard",
  saving = false,
  saveLocked,
  onKeepEditing,
  onDiscard,
  onSave,
}: {
  open: boolean;
  title: string;
  /** One line: what is lost if they leave, e.g. "“Spring catalog” hasn't been saved yet." */
  description: React.ReactNode;
  saveLabel?: string;
  discardLabel?: string;
  saving?: boolean;
  /** Why it can't be saved as it is (the same reason as the page's own Save); Discard and Keep editing stay. */
  saveLocked?: string;
  onKeepEditing: () => void;
  onDiscard: () => void;
  onSave?: () => void;
}) {
  // Opened by a click outside a dialog, nothing held the focus: back into that dialog.
  const focus = useFocusReturn(() => document.querySelector<HTMLElement>("[role=dialog][data-state=open]"));
  return (
    <AlertDialog open={open} onOpenChange={(o) => !o && !saving && onKeepEditing()}>
      <AlertDialogContent
        onOpenAutoFocus={(e) => {
          focus.onOpenAutoFocus();
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={focus.onCloseAutoFocus}
        tabIndex={-1}
        // Three buttons in one row: wider than the default alert (384px) so "Discard changes" fits.
        className="outline-none data-[size=default]:sm:max-w-md"
      >
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <Button
            variant="ghost"
            className="text-destructive-soft-foreground hover:text-destructive-soft-foreground sm:mr-auto"
            disabled={saving}
            onClick={onDiscard}
          >
            {discardLabel}
          </Button>
          <Button variant={onSave ? "outline" : "default"} disabled={saving} onClick={onKeepEditing}>
            Keep editing
          </Button>
          {onSave && (
            <LockedTip reason={saveLocked}>
              <Button disabled={saving || Boolean(saveLocked)} aria-busy={saving || undefined} onClick={onSave}>
                {saving && <Spinner data-icon="inline-start" />}
                {saveLabel}
              </Button>
            </LockedTip>
          )}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
