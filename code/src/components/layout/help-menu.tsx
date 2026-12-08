"use client";

import { Fragment, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { CircleHelpIcon, KeyboardIcon, LifeBuoyIcon, MegaphoneIcon, MessageCircleQuestionMarkIcon } from "lucide-react";
import { composeInChat } from "@/app/(app)/agent/_components/thread-view";
import { ContactSupportDialog, openContactSupport } from "@/components/features/support-dialog";
import { WhatsNewSheet, useWhatsNewUnread } from "@/components/features/whats-new-sheet";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Kbd, KbdGroup } from "@/components/ui/kbd";
import { askAgentInDock } from "@/lib/mock/agent-status";
import { useFocusReturn } from "@/lib/use-focus-return";

// The top bar's "?" (Mailchimp, Clay, HubSpot keep help in the top bar; draft for review, decisions.md "Chưa chốt").
// Neither the PRD nor the live app (Repo) has a help center or docs URL, so none is made up:
// - Ask about Saella: the agent answers how-to questions; opens the dock with "How do I " in its composer (on /agent,
//   the page's own composer). Never sends by itself.
// - Keyboard shortcuts: only the keys the app really has.
// - Contact support: ContactSupportDialog (components/features/support-dialog.tsx), mounted here once for the app.
// - What's new: the releases (WhatsNewSheet); an orange dot here and on the item until the current one is opened.
// - Replay tour: the main product tour again; on a section with its own tour, also "Replay this page's tour"
//   (product-tours.tsx).
const HELP_OPENER = "How do I ";

export function HelpMenu() {
  const [shortcuts, setShortcuts] = useState(false);
  const [whatsNew, setWhatsNew] = useState(false);
  const unread = useWhatsNewUnread();
  const pathname = usePathname();
  const onAgentPage = pathname === "/agent";
  // The menu hands focus back to "?" when it closes; after Ask about Saella it goes to the composer instead, the caret
  // after "How do I ".
  const toComposer = useRef(false);
  const askAboutSaella = () => {
    toComposer.current = true;
    if (onAgentPage) composeInChat(HELP_OPENER);
    else askAgentInDock(HELP_OPENER);
  };
  const focusComposer = (e: Event) => {
    if (!toComposer.current) return;
    toComposer.current = false;
    e.preventDefault();
    requestAnimationFrame(() => {
      const ta = document.querySelector<HTMLTextAreaElement>(onAgentPage ? "#page-content textarea" : 'aside[aria-label="Agent"] textarea');
      ta?.focus();
      ta?.setSelectionRange(ta.value.length, ta.value.length);
    });
  };
  return (
    <>
      <DropdownMenu>
        <Hint label={unread ? "Help · new update" : "Help"}>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label={unread ? "Help, new update" : "Help"} className="relative">
              <CircleHelpIcon />
              {/* Unread release: an orange dot, its meaning also in the name and tooltip (never colour alone). */}
              {unread && <span aria-hidden className="absolute top-1.5 right-1.5 size-2 rounded-full bg-brand ring-2 ring-background" />}
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end" className="w-52" onCloseAutoFocus={focusComposer}>
          <DropdownMenuItem onSelect={askAboutSaella}>
            <MessageCircleQuestionMarkIcon />
            Ask about Saella
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setShortcuts(true)}>
            <KeyboardIcon />
            Keyboard shortcuts
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openContactSupport()}>
            <LifeBuoyIcon />
            Contact support
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setWhatsNew(true)}>
            <MegaphoneIcon />
            What&apos;s new
            {unread && (
              <>
                <span aria-hidden className="ml-auto size-2 rounded-full bg-brand" />
                <span className="sr-only">, new update</span>
              </>
            )}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <KeyboardShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
      <ContactSupportDialog />
      <WhatsNewSheet open={whatsNew} onOpenChange={setWhatsNew} />
    </>
  );
}

type Shortcut = { keys: string[][]; label: string };

/** Only keys the app handles today: Ctrl K (search-command.tsx), Ctrl B (ui/sidebar.tsx), the agent composer and
 *  question's option rows (chat-composer.tsx, choice-card.tsx), the email editor's block move (design-canvas.tsx). `keys`: each
 *  inner list is one combination; several mean "or". */
const SHORTCUTS: { group: string; items: Shortcut[] }[] = [
  {
    group: "Anywhere",
    items: [
      { keys: [["Ctrl", "K"]], label: "Search Saella" },
      { keys: [["Ctrl", "B"]], label: "Open or close the sidebar" },
    ],
  },
  {
    group: "Agent",
    items: [
      { keys: [["Enter"]], label: "Send" },
      { keys: [["Shift", "Enter"]], label: "New line" },
      { keys: [["1"], ["2"]], label: "Pick an answer" },
    ],
  },
  {
    group: "Email editor",
    items: [{ keys: [["Alt", "↑"], ["Alt", "↓"]], label: "Move the selected block" }],
  },
];

/**
 * The Keyboard shortcuts dialog, controlled: render it next to the control that opens it and pass `open` /
 * `onOpenChange` (HelpMenu does; the dock's "Settings & Help" menu can do the same). Focus goes back to that control
 * on close, a menu item's menu trigger included (useFocusReturn).
 */
export function KeyboardShortcutsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const focusReturn = useFocusReturn();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className="sm:max-w-md"
        tabIndex={-1}
        // Nothing to type: focus the dialog itself (dialog.meta), then hand focus back to "?" on close.
        onOpenAutoFocus={(e) => {
          focusReturn.onOpenAutoFocus();
          e.preventDefault();
          (e.currentTarget as HTMLElement).focus();
        }}
        onCloseAutoFocus={focusReturn.onCloseAutoFocus}
      >
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
          <DialogDescription className="sr-only">Keys you can use in Saella</DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-4">
          {SHORTCUTS.map((g) => (
            <section key={g.group} aria-label={g.group} className="flex flex-col gap-1">
              <h3 className="text-xs font-semibold text-muted-foreground">{g.group}</h3>
              <dl className="flex flex-col">
                {g.items.map((s) => (
                  <div key={s.label} className="flex items-center justify-between gap-4 py-1.5 text-sm">
                    <dt>{s.label}</dt>
                    <dd className="flex items-center gap-1.5 text-muted-foreground">
                      {s.keys.map((combo, i) => (
                        <Fragment key={combo.join("+")}>
                          {i > 0 && <span className="text-xs">or</span>}
                          <KbdGroup>
                            {combo.map((k) => (
                              <Kbd key={k}>{k}</Kbd>
                            ))}
                          </KbdGroup>
                        </Fragment>
                      ))}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
