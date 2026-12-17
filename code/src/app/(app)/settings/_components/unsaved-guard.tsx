"use client";

import { useState } from "react";
import { UnsavedDialog } from "@/components/saella/unsaved-dialog";
import { type LeaveTarget, useLeaveGuard } from "@/lib/leave-guard";

// Unsaved-changes guard for the Settings forms (Company). Live app EmailDomainsManager.tsx: leaving with edits asks
// Save / Discard / Keep editing (PATTERNS 9.10), whatever the way out (lib/leave-guard.ts): the Settings nav, the
// sidebar, Ctrl K, a notification, Back. The form renders it once, with its latest values.
export function UnsavedGuard({
  section,
  dirty,
  save,
  discard,
}: {
  section: string;
  dirty: boolean;
  /** Resolves false when the save was refused (e.g. empty name, over the limit): the user stays. */
  save: () => Promise<boolean>;
  discard: () => void;
}) {
  const [leaveTo, setLeaveTo] = useState<LeaveTarget | null>(null);
  const [saving, setSaving] = useState(false);
  const leave = useLeaveGuard(dirty, setLeaveTo, { queryStays: true });

  return (
    <UnsavedDialog
      open={leaveTo !== null}
      title="Save your changes?"
      description={`${section} has unsaved changes. Save them before you leave, or discard them.`}
      discardLabel="Discard changes"
      saveLabel="Save changes"
      saving={saving}
      onKeepEditing={() => setLeaveTo(null)}
      onDiscard={() => {
        const to = leaveTo;
        setLeaveTo(null);
        discard();
        if (to) leave(to);
      }}
      onSave={async () => {
        const to = leaveTo;
        setSaving(true);
        const ok = await save();
        setSaving(false);
        setLeaveTo(null);
        if (ok && to) leave(to);
      }}
    />
  );
}
