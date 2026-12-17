"use client";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { ignoreSecondClick } from "@/lib/second-click";
import { useFocusReturn } from "@/lib/use-focus-return";

export type ConfirmRequest = {
  title: string;
  description: React.ReactNode;
  confirmLabel: string;
  /** Defaults to "Cancel"; e.g. "Keep it" when removing a domain (PATTERNS 9.10). */
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
};

// One confirm dialog per screen, driven by a request object (null = closed).
export function ConfirmDialog({
  request,
  onClose,
  children,
  confirmDisabled,
  focusFallback,
}: {
  request: ConfirmRequest | null;
  onClose: () => void;
  /** Extra content, e.g. a type-to-confirm field. */
  children?: React.ReactNode;
  confirmDisabled?: boolean;
  /** Where focus goes when what opened it is gone, e.g. the row it removed. */
  focusFallback?: () => HTMLElement | null | undefined;
}) {
  const focus = useFocusReturn(focusFallback);
  return (
    <AlertDialog open={request !== null} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent {...focus}>
        <AlertDialogHeader>
          <AlertDialogTitle>{request?.title}</AlertDialogTitle>
          <AlertDialogDescription>{request?.description}</AlertDialogDescription>
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          <AlertDialogCancel>{request?.cancelLabel ?? "Cancel"}</AlertDialogCancel>
          <AlertDialogAction
            variant={request?.destructive ? "destructive" : "default"}
            disabled={confirmDisabled}
            onClick={(e) => {
              ignoreSecondClick(e);
              request?.onConfirm();
              onClose();
            }}
          >
            {request?.confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
