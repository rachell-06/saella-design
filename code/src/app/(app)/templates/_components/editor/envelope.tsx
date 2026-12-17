"use client";

import { useRef } from "react";
import { BracesIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { FieldError } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { MERGE_TAG_MENU_CLASS, MergeTagItems } from "@/components/features/merge-tag-items";
import { cn } from "@/lib/utils";

// The envelope as the live editor shows it (EmailTemplateEditor "email-page-meta": "Template name:", "Email subject:",
// "Preheader:", "Campaign:"): one line per field, label left, value right, a hairline under the row instead of a
// boxed field. The row's line turns brand on focus (the focus indicator) and destructive when invalid.

/** Classes that make a shadcn Input / SelectTrigger sit flat inside an EnvelopeRow. */
export const FLAT_CONTROL = "h-8 rounded-none border-0 bg-transparent px-0 shadow-none focus-visible:ring-0 aria-invalid:ring-0 dark:bg-transparent";

/** What ties a control to its row's error line. */
export const errorProps = (id: string, error?: string) => ({
  "aria-invalid": error ? true : undefined,
  "aria-describedby": error ? `${id}-error` : undefined,
});

export function EnvelopeRow({
  label,
  htmlFor,
  mark,
  error,
  action,
  children,
}: {
  label: string;
  htmlFor: string;
  /** e.g. the ✨ "written by Saella" mark. */
  mark?: React.ReactNode;
  /** What's wrong, in a line under the row; give the control errorProps(id, error). */
  error?: string;
  /** Right end of the row, e.g. the merge-tag menu. */
  action?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="flex flex-col">
    <div
      data-invalid={Boolean(error) || undefined}
      className={cn(
        "grid grid-cols-[8rem_minmax(0,1fr)_auto] items-center gap-x-3 border-b py-0.5",
        // Focus: the 1px line turns brand (DESIGN.md: field focus is a thin line, no thick ring).
        "focus-within:border-brand data-[invalid]:border-destructive"
      )}
    >
      <Label htmlFor={htmlFor} className="gap-1.5 font-normal text-muted-foreground">
        {label}
        {mark}
      </Label>
      <div className="min-w-0">{children}</div>
      <div className="flex items-center">{action}</div>
    </div>
      {/* Lined up with the value: the label column and its gap. */}
      {error && (
        <FieldError id={`${htmlFor}-error`} className="py-1 pl-35">
          {error}
        </FieldError>
      )}
    </div>
  );
}

/** A text row that takes merge tags: typed as {{tag}} or picked from the icon menu (live app TagsButton iconOnly). */
export function EnvelopeTagRow({
  id,
  label,
  value,
  onChange,
  placeholder,
  error,
  disabled,
  mark,
  extra,
  onUndo,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  error?: string;
  disabled?: boolean;
  mark?: React.ReactNode;
  /** Before the merge-tag menu, e.g. the subject check. */
  extra?: React.ReactNode;
  /** Ctrl+Z on text Saella filled in (the browser can't undo that); false when there is nothing of the sort. */
  onUndo?: () => boolean;
}) {
  const ref = useRef<HTMLInputElement>(null);
  // Where the caret goes once the tag menu has closed (the menu would give the focus back to its own button).
  const caret = useRef<number | null>(null);
  function insert(tag: string) {
    const el = ref.current;
    const token = `{{${tag}}}`;
    const at = el?.selectionStart ?? value.length;
    const end = el?.selectionEnd ?? at;
    onChange(value.slice(0, at) + token + value.slice(end));
    caret.current = at + token.length;
  }
  return (
    <EnvelopeRow
      label={label}
      htmlFor={id}
      mark={mark}
      error={error}
      action={
        <>
        {extra}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Insert a merge tag in ${label.toLowerCase()}`} className="text-muted-foreground">
              <BracesIcon />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="end"
            className={MERGE_TAG_MENU_CLASS}
            onCloseAutoFocus={(e) => {
              if (caret.current === null) return;
              e.preventDefault();
              ref.current?.focus();
              ref.current?.setSelectionRange(caret.current, caret.current);
              caret.current = null;
            }}
          >
            <MergeTagItems onPick={insert} />
          </DropdownMenuContent>
        </DropdownMenu>
        </>
      }
    >
      <Input
        id={id}
        ref={ref}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === "z" && onUndo?.()) e.preventDefault();
        }}
        placeholder={placeholder}
        disabled={disabled}
        {...errorProps(id, error)}
        className={FLAT_CONTROL}
      />
    </EnvelopeRow>
  );
}
