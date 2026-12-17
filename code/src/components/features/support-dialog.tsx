"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { PanelTopIcon, XIcon } from "lucide-react";
import { toast } from "sonner";
import { navItems, subPages } from "@/components/layout/app-sidebar";
import { Hint } from "@/components/saella/hint";
import { useAskBeforeClose } from "@/components/saella/unsaved-dialog";
import {
  Attachment,
  AttachmentAction,
  AttachmentActions,
  AttachmentContent,
  AttachmentDescription,
  AttachmentMedia,
  AttachmentTitle,
} from "@/components/ui/attachment";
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
import { Field, FieldError, FieldGroup, FieldLabel, FieldTitle } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { useFocusReturn } from "@/lib/use-focus-return";

// Contact support (help menu "?", support-dialog.meta.ts). The live app has no support channel, yet its agent tells
// users to "flag it to support" (Repo src/lib/agent/product-knowledge.ts): this is that channel. A topic, the message,
// and the page the user is on, attached so support sees where it happened (removable). Prototype: nothing is sent; no
// address or URL is shown, since none exists yet (where messages go: decisions.md "Chưa chốt").
// One dialog for the whole app, mounted once by HelpMenu; anything (the agent, an error) opens it with
// openContactSupport(), optionally on a topic.

export const SUPPORT_TOPICS = [
  { value: "broken", label: "Something isn't working" },
  { value: "billing", label: "Billing & credits" },
  { value: "account", label: "Account & access" },
  { value: "other", label: "Other" },
] as const;
export type SupportTopic = (typeof SUPPORT_TOPICS)[number]["value"];

type SupportRequest = { topic: SupportTopic; page: string | null; n: number };
let request: SupportRequest | null = null;
let count = 0;
const listeners = new Set<() => void>();
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => listeners.delete(l);
};
const emit = () => listeners.forEach((l) => l());

/** The name of the page the user is on: its menu name, else its title (a template, a batch), else the parent section. */
function currentPageName() {
  const path = window.location.pathname;
  const pages = [...navItems, ...subPages];
  const exact = pages.find((p) => p.href === path);
  if (exact) return exact.label;
  const title = document.querySelector("#page-content h1")?.textContent?.trim();
  if (title) return title;
  const parent = pages.filter((p) => path.startsWith(`${p.href}/`)).sort((a, b) => b.href.length - a.href.length)[0];
  return parent?.label ?? null;
}

/** Opens Contact support on `topic` (default "Something isn't working"), with the current page attached. */
export function openContactSupport(topic: SupportTopic = "broken") {
  request = { topic, page: currentPageName(), n: ++count };
  emit();
}

function closeContactSupport() {
  request = null;
  emit();
}

/** Mount once (HelpMenu does). Opens on openContactSupport(). */
export function ContactSupportDialog() {
  const req = useSyncExternalStore(subscribe, () => request, () => null);
  const typed = useRef(false);
  const guard = useAskBeforeClose({
    filled: () => typed.current,
    title: "Discard this message?",
    description: "It hasn't been sent.",
    close: closeContactSupport,
  });
  return (
    <Dialog open={!!req} onOpenChange={guard.onOpenChange}>
      {/* Keyed by the request: each opening starts a fresh form (closing never keeps or sends anything, PATTERNS 9.10). */}
      {req && (
        <SupportForm
          key={req.n}
          req={req}
          onTyped={(on) => {
            typed.current = on;
          }}
        />
      )}
      {guard.ask}
    </Dialog>
  );
}

function SupportForm({ req, onTyped }: { req: SupportRequest; onTyped: (on: boolean) => void }) {
  const focusReturn = useFocusReturn();
  const [topic, setTopic] = useState<SupportTopic>(req.topic);
  const [message, setMessage] = useState("");
  const [page, setPage] = useState(req.page);
  const [showError, setShowError] = useState(false);
  const missing = !message.trim();
  useEffect(() => onTyped(!missing));

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (missing) {
      setShowError(true);
      document.getElementById("support-message")?.focus();
      return;
    }
    closeContactSupport();
    toast.success("Message sent");
  };

  return (
    <DialogContent
      className="sm:max-w-lg"
      // The message is what there is to write: focus it, not the topic (dialog.meta).
      onOpenAutoFocus={(e) => {
        focusReturn.onOpenAutoFocus();
        e.preventDefault();
        document.getElementById("support-message")?.focus();
      }}
      onCloseAutoFocus={focusReturn.onCloseAutoFocus}
    >
      <form onSubmit={submit} className="flex flex-col gap-6" noValidate>
        <DialogHeader>
          <DialogTitle>Contact support</DialogTitle>
          <DialogDescription>We&apos;ll reply by email.</DialogDescription>
        </DialogHeader>
        <FieldGroup>
          <Field>
            <FieldLabel htmlFor="support-topic">Topic</FieldLabel>
            <Select value={topic} onValueChange={(v) => setTopic(v as SupportTopic)}>
              <SelectTrigger id="support-topic" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {SUPPORT_TOPICS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field data-invalid={(showError && missing) || undefined}>
            <FieldLabel htmlFor="support-message">Message</FieldLabel>
            <Textarea
              id="support-message"
              placeholder="What were you doing, and what went wrong?"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              aria-invalid={(showError && missing) || undefined}
              aria-describedby={showError && missing ? "support-message-error" : undefined}
              className="min-h-28"
            />
            {showError && missing && <FieldError id="support-message-error">Write a message</FieldError>}
          </Field>
          {page && (
            <Field>
              <FieldTitle>Attached</FieldTitle>
              <Attachment size="sm" className="w-full">
                <AttachmentMedia>
                  <PanelTopIcon />
                </AttachmentMedia>
                <AttachmentContent>
                  <AttachmentTitle>{page}</AttachmentTitle>
                  <AttachmentDescription>The page you&apos;re on</AttachmentDescription>
                </AttachmentContent>
                <AttachmentActions>
                  <Hint label="Don't attach">
                    <AttachmentAction type="button" aria-label={`Don't attach ${page}`} onClick={() => setPage(null)}>
                      <XIcon />
                    </AttachmentAction>
                  </Hint>
                </AttachmentActions>
              </Attachment>
            </Field>
          )}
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
  );
}
