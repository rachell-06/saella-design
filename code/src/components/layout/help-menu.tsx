"use client";

import { Fragment, useState } from "react";
import { BookOpenIcon, CircleHelpIcon, KeyboardIcon, LifeBuoyIcon, MegaphoneIcon } from "lucide-react";
import { toast } from "sonner";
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
import { useFocusReturn } from "@/lib/use-focus-return";

// The top bar's "?" (Mailchimp, Clay, HubSpot keep help in the top bar; draft for review, decisions.md "Chưa chốt").
// Neither the PRD nor the live app (Repo) has a help center, a support channel or a changelog page, so those three
// are stubs, like the app's other stubs ("Not in this preview."). No URL is made up. Keyboard shortcuts lists only
// the keys the app really has.
const notHere = () => toast("Not in this preview.");

export function HelpMenu() {
  const [shortcuts, setShortcuts] = useState(false);
  return (
    <>
      <DropdownMenu>
        <Hint label="Help">
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" aria-label="Help">
              <CircleHelpIcon />
            </Button>
          </DropdownMenuTrigger>
        </Hint>
        <DropdownMenuContent align="end" className="w-52">
          <DropdownMenuItem onSelect={notHere}>
            <BookOpenIcon />
            Help center
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setShortcuts(true)}>
            <KeyboardIcon />
            Keyboard shortcuts
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={notHere}>
            <LifeBuoyIcon />
            Contact support
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={notHere}>
            <MegaphoneIcon />
            What&apos;s new
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <KeyboardShortcutsDialog open={shortcuts} onOpenChange={setShortcuts} />
    </>
  );
}

type Shortcut = { keys: string[][]; label: string };

/** Only keys the app handles today: Ctrl K (search-command.tsx), Ctrl B (ui/sidebar.tsx), the agent composer and
 *  question card (chat-composer.tsx, choice-card.tsx), the email editor's block move (design-canvas.tsx). `keys`: each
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
