"use client";

import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { EllipsisIcon, LockIcon, PlugIcon, PlusIcon, UnplugIcon } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Field, FieldError, FieldLabel } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Textarea } from "@/components/ui/textarea";
import { Hint } from "@/components/saella/hint";
import { UnsavedDialog } from "@/components/saella/unsaved-dialog";
import { focusField, useFocusReturn } from "@/lib/use-focus-return";
import { cn } from "@/lib/utils";
import { INBOX_NETWORKS, TIKTOK_AUDITED, type NetworkInfo, type QueueSlots, type SocialAccount, type SocialNetwork } from "@/lib/mock/social";
import { socialActions, useSocial } from "@/lib/mock/social-store";
import { waitingFor } from "../../_components/adapt";
import { brand, kindLabel, NET_LABEL, NET_WHAT, noPermission } from "../../_components/rules";
import { NetworkIcon } from "../../_components/network-icon";
import { AccountAvatar } from "../../_components/shared";
import { QueueSettings } from "./queue-settings";

const MAX_PROMPT = 2000;
export const UNAVAILABLE = "Not available yet";
export type ConnectHow = "new" | "login" | "reconnect";

/** A tree line, as on New post's Pages step and its rail. */
const STEM = "pointer-events-none absolute border-l border-border";

// One network's settings (live NetworkConfig.tsx), opened from the account map: how Saella writes for it, which of its
// pages or accounts posts may go to (each one connected or disconnected, one icon), and each page's posting slots
// (designer 2026-12-04, PRD-12 AC-SOC-S-02).
export function NetworkSheet({
  network,
  info,
  accounts,
  prompt,
  onClose,
  onSetStatus,
  onDisconnect,
  onConnect,
  onPromptSaved,
  admin,
  allAccounts,
  slotsFor,
}: {
  network: SocialNetwork | null;
  info?: NetworkInfo;
  accounts: SocialAccount[];
  prompt: string;
  onClose: () => void;
  onSetStatus: (id: number, status: "active" | "disabled") => void;
  /** Disconnect a whole login (removed), or one page or account (it stays listed, Connect brings it back). */
  onDisconnect: (a: SocialAccount, wholeLogin: boolean) => void;
  onConnect: (network: SocialNetwork, how: ConnectHow, loginId?: number) => void;
  onPromptSaved: (network: SocialNetwork, prompt: string) => void;
  /** Only a workspace admin connects, reconnects or disconnects (PRD-12 BR-RULE-SOC-16). */
  admin: boolean;
  /** Every account, to show the Page an Instagram's comments come in through (AC-SOC-C-11). */
  allAccounts: readonly SocialAccount[];
  /** Opened with ?slots=<page>: Posting times starts on this page and scrolls into view. */
  slotsFor?: number;
}) {
  // One Save for the sheet (designer 2026-12-10): posting times and the writing style are a draft until Save. Closing
  // with unsaved changes asks first (PATTERNS 9.10). Connect / Disconnect still act at once, with their own confirm.
  const dirty = useRef(false);
  const saveRef = useRef<() => boolean>(() => true);
  const [asking, setAsking] = useState(false);
  // The page or network that opened the sheet may be gone by then (Disconnect login).
  const focus = useFocusReturn(() => document.querySelector<HTMLElement>("#page-content section button, #page-content button"));
  const requestClose = () => (dirty.current ? setAsking(true) : onClose());
  return (
    <>
      <Sheet open={network !== null} onOpenChange={(o) => !o && requestClose()}>
        <SheetContent {...focus} className="w-full gap-0 data-[side=right]:sm:max-w-lg">
          {network && (
            <Body
              key={network}
              network={network}
              info={info}
              accounts={accounts}
              prompt={prompt}
              onSetStatus={onSetStatus}
              onDisconnect={onDisconnect}
              onConnect={onConnect}
              onPromptSaved={onPromptSaved}
              admin={admin}
              allAccounts={allAccounts}
              slotsFor={slotsFor}
              onDirty={(d) => (dirty.current = d)}
              saveRef={saveRef}
              onCancel={requestClose}
              onSaved={() => {
                dirty.current = false;
                onClose();
              }}
            />
          )}
        </SheetContent>
      </Sheet>
      <UnsavedDialog
        open={asking}
        title="Save your changes?"
        description={`Your ${network ? brand(network) : ""} settings haven't been saved yet.`}
        onKeepEditing={() => setAsking(false)}
        onDiscard={() => {
          setAsking(false);
          dirty.current = false;
          onClose();
        }}
        onSave={() => {
          setAsking(false);
          saveRef.current();
        }}
      />
    </>
  );
}

function Body({
  network,
  info,
  accounts,
  prompt,
  onSetStatus,
  onDisconnect,
  onConnect,
  onPromptSaved,
  admin,
  allAccounts,
  slotsFor,
  onDirty,
  saveRef,
  onCancel,
  onSaved,
}: {
  network: SocialNetwork;
  info?: NetworkInfo;
  accounts: SocialAccount[];
  prompt: string;
  onSetStatus: (id: number, status: "active" | "disabled") => void;
  onDisconnect: (a: SocialAccount, wholeLogin: boolean) => void;
  onConnect: (network: SocialNetwork, how: ConnectHow, loginId?: number) => void;
  onPromptSaved: (network: SocialNetwork, prompt: string) => void;
  admin: boolean;
  allAccounts: readonly SocialAccount[];
  slotsFor?: number;
  onDirty: (dirty: boolean) => void;
  /** Filled with this body's save, so the "Save your changes?" dialog can run it. Returns false when it can't save. */
  saveRef: React.RefObject<() => boolean>;
  onCancel: () => void;
  onSaved: () => void;
}) {
  const [draft, setDraft] = useState(prompt);
  const [slotDrafts, setSlotDrafts] = useState<Record<number, QueueSlots>>({});
  const [confirm, setConfirm] = useState<{ a: SocialAccount; whole: boolean } | null>(null);
  const askFocus = useFocusReturn(() => document.querySelector<HTMLElement>("[role=dialog] button"));
  const { posts } = useSocial();
  // Posts still to go out that count on what is being disconnected: said before, not found out later.
  const waiting = confirm
    ? waitingFor(posts, confirm.whole ? accounts.filter((a) => a.loginId === confirm.a.loginId).map((a) => a.id) : [confirm.a.id])
    : 0;
  const many = info?.fanout === "many";
  const unavailable = !info?.route || Boolean(info?.error);
  const logins = [...new Set(accounts.map((a) => a.loginId))].map((id) => accounts.filter((a) => a.loginId === id));
  /** "Disconnect Instagram @northwindceramics?" / "Disconnect Linh Tran's Facebook login?" */
  const disconnectTitle = (a: SocialAccount, whole: boolean) =>
    whole
      ? `Disconnect ${a.login.displayName ? `${a.login.displayName}'s` : "this"} ${brand(network)} login?`
      : `Disconnect ${brand(network)} ${a.handle ? `@${a.handle}` : a.name}?`;
  /** "Its 2 pages leave Saella: Northwind Ceramics, Northwind Studio Café." */
  const pagesOfLogin = (loginId: number) => {
    const names = accounts.filter((a) => a.loginId === loginId).map((a) => a.name);
    return names.length === 1 ? `${names[0]} leaves Saella.` : `Its ${names.length} pages leave Saella: ${names.join(", ")}.`;
  };
  const len = Array.from(draft).length;
  const over = len > MAX_PROMPT;
  const changed = draft.trim() !== prompt.trim();
  const key = (s?: QueueSlots) => JSON.stringify(s ?? { days: [], times: [] });
  const slotsChanged = Object.entries(slotDrafts).filter(([id, s]) => key(s) !== key(accounts.find((a) => a.id === Number(id))?.slots));
  const dirty = changed || slotsChanged.length > 0;
  const save = () => {
    if (over) {
      focusField("nc-prompt");
      return false;
    }
    for (const [id, s] of slotsChanged) socialActions.updateAccount(Number(id), (a) => ({ ...a, slots: s }));
    if (changed) onPromptSaved(network, draft.trim());
    if (changed || slotsChanged.length > 0) toast.success(`${brand(network)} settings saved`);
    onSaved();
    return true;
  };
  // The sheet's close guard and its "Save your changes?" read these (refs, so typing doesn't re-render the sheet).
  useEffect(() => {
    saveRef.current = save;
    onDirty(dirty);
  });

  return (
    <>
      <SheetHeader className="border-b p-6 pr-12">
        <SheetTitle className="flex items-center gap-2.5 text-lg">
          <NetworkIcon network={network} size={24} />
          {NET_LABEL[network]} settings
        </SheetTitle>
        <SheetDescription className="sr-only">How Saella writes for {brand(network)}, and the accounts posts may go to.</SheetDescription>
      </SheetHeader>

      {/* Clean pass (designer 2026-12-08: too many elements): the pages first, since they are what the sheet is about;
          one way to act on each (Connect / Disconnect icon, or Reconnect when it can't post: never a banner and a
          badge both); Add page and Disconnect login in the login's ⋯; Add account beside the list, not a footer; the page picker on the Posting times
          line; the writing style last. */}
      <div className={cn("flex flex-col gap-8 p-6", SCROLL_SHEET_BODY)}>
        <section className="flex flex-col gap-3">
          <div className="flex items-center justify-between gap-3">
            <h3 className="text-sm font-medium">Pages &amp; accounts</h3>
            {/* The hint only says why it can't be used: the sheet opens with focus here, and a hint that pops on
                every open is noise. */}
            {admin && (
              <Hint label={unavailable ? UNAVAILABLE : undefined}>
                <span>
                  <Button variant="ghost" size="sm" disabled={unavailable} onClick={() => onConnect(network, "new")}>
                    <PlusIcon data-icon="inline-start" />
                    Add account
                  </Button>
                </span>
              </Hint>
            )}
          </div>
          {/* TikTok's rule until it approves Saella: the same words as when connecting (connect-dialog.tsx). */}
          {network === "tiktok" && !TIKTOK_AUDITED && (
            <p className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <LockIcon aria-hidden className="size-3.5 shrink-0" />
              Posts stay private (Only me) until TikTok approves Saella.
            </p>
          )}
          {logins.map((group) => {
            const login = group[0].login;
            const lapsed = login.status !== "active";
            // A connection with a fault reads as Disconnected, the same Connect as a page switched off (designer
            // 2026-12-10); here Connect runs the network's sign-in again. Always in sight, a bare icon (no outline).
            const reconnect = admin && (
              // The fix in words, not a lone plug (designer 2026-12-17).
              <Hint label={unavailable ? UNAVAILABLE : undefined}>
                <span className="flex">
                  <Button
                    variant="outline"
                    size="xs"
                    aria-label={`Reconnect ${login.displayName ?? group[0].name}`}
                    disabled={unavailable}
                    onClick={() => onConnect(network, "reconnect", group[0].loginId)}
                  >
                    <PlugIcon data-icon="inline-start" />
                    Reconnect
                  </Button>
                </span>
              </Hint>
            );
            return (
              // Tree lines like New post's Pages step (designer 2026-12-10, was "↳"): a stem from the login to each page.
              // Rows under a login share one box, no lines between.
              <div key={group[0].loginId} className={cn("flex flex-col rounded-lg border", !many && "divide-y")}>
                {many && (
                  <div className="relative flex items-center gap-3 px-3 py-2.5">
                    <span aria-hidden className={cn(STEM, "top-[calc(50%+12px)] bottom-0 left-6")} />
                    <AccountAvatar name={login.displayName ?? NET_LABEL[network]} />
                    {/* A second line only when there is something to do (designer 2026-12-10: too much subtext); what
                        this row is sits in the tooltip. */}
                    <span className="flex min-w-0 flex-1 flex-col">
                      <Hint label="The personal account that connected these pages">
                        <span tabIndex={0} className="w-fit max-w-full truncate text-sm font-medium">
                          {login.displayName ?? NET_LABEL[network]}
                        </span>
                      </Hint>
                      {lapsed && <Faulty why="Saella lost access. Connect again" />}
                    </span>
                    {lapsed && reconnect}
                    {admin && (
                    <RowMenu
                      label={`${login.displayName ?? NET_LABEL[network]} options`}
                      add={unavailable ? undefined : { label: `Add ${NET_WHAT[network]}`, onSelect: () => onConnect(network, "login", group[0].loginId) }}
                      onDisconnect={() => setConfirm({ a: group[0], whole: true })}
                    />
                    )}
                  </div>
                )}
                {group.map((a) => {
                  const lost = a.status === "lost" || lapsed;
                  const sub = a.handle ? `@${a.handle}` : kindLabel(a.network, a.kind) !== NET_LABEL[network] ? kindLabel(a.network, a.kind) : "";
                  // An Instagram that also comes in through a Page says which, in its tooltip (AC-SOC-C-11). The
                  // Facebook sheet no longer lists a Page's linked Instagram under it (designer 2026-12-10): it is
                  // seen from the Instagram side.
                  const viaPage = network === "instagram" ? allAccounts.find((x) => x.network === "facebook" && x.linkedIg === a.id) : undefined;
                  // Real-time updates: its own, or for an Instagram tied to a Page, that Page's. None without an Inbox.
                  const rt = INBOX_NETWORKS.includes(network) ? (viaPage ? viaPage.realtime : a.realtime) : undefined;
                  return (
                    <div key={a.id} className={cn("relative", many && "not-last:after:absolute not-last:after:inset-y-0 not-last:after:left-6 not-last:after:border-l not-last:after:border-border")}>
                    <div className={cn("group/row relative flex items-center gap-3 py-2.5 pr-3", many ? "pl-11" : "pl-3")}>
                      {many && <span aria-hidden className={cn(STEM, "top-0 left-6 h-1/2 w-3.5 rounded-bl-md border-b")} />}
                      <AccountAvatar name={a.name} kind={a.kind} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{a.name}</span>
                        {/* Can't post: said once, on the row's second line; Reconnect sits on the login's row when
                            there is one, else on this row. */}
                        {lost && !many ? (
                          <Faulty why="Saella lost access. Connect again" />
                        ) : a.status === "disabled" ? (
                          <span className="truncate text-sm text-destructive-soft-foreground">Disconnected</span>
                        ) : !a.canPublish ? (
                          // Lost the right to post (EC-SOC-08).
                          <span className="text-sm text-warning-soft-foreground">{noPermission(network)}</span>
                        ) : a.noDrafts ? (
                          // Connected before TikTok drafts: one reconnect turns them on (EC-SOC-25).
                          <span className="flex items-center gap-1 text-sm text-muted-foreground">
                            Drafts off
                            {admin && (
                              <>
                                <span aria-hidden>·</span>
                                <Button variant="link" className="-mx-1 h-auto rounded-sm border-0 px-1 py-0 text-sm font-medium text-foreground hover:bg-muted hover:no-underline" onClick={() => onConnect(network, "reconnect", a.loginId)}>
                                  Reconnect
                                </Button>
                              </>
                            )}
                          </span>
                        ) : rt === false ? (
                          // Live updates for comments and messages, said only when off (designer 2026-12-17: On is the
                          // normal state, like "Disconnected" or "No permission" it shows only when something's wrong), on
                          // every network with an Inbox (PRD-12 AC-SOC-C-09 names Facebook Pages only). Off still posts;
                          // the bell says it too. An Instagram tied to a Page goes by that Page and names it.
                          <Hint label={viaPage ? `Comments come in through ${viaPage.name}. Reconnect that Page.` : "Reconnect and allow every permission"}>
                            <span tabIndex={0} className="w-fit max-w-full truncate text-sm text-warning-soft-foreground">
                              Real-time updates: Off
                            </span>
                          </Hint>
                        ) : (
                          // The Page its comments come through is in the tooltip, not a cut-off second half
                          // (designer 2026-12-10).
                          sub &&
                          (viaPage ? (
                            <Hint label={`Comments come in through ${viaPage.name}`}>
                              <span tabIndex={0} className="w-fit max-w-full truncate text-sm text-muted-foreground">
                                {sub}
                              </span>
                            </Hint>
                          ) : (
                            <span className="truncate text-sm text-muted-foreground">{sub}</span>
                          ))
                        )}
                      </span>
                      {/* One control per row (designer 2026-12-10, was a pause switch + Disconnect in ⋯): turning a
                          page on is connecting it. A row that needs connecting always shows Connect / Reconnect; a
                          connected row's Disconnect shows on hover or keyboard focus only, and asks first. */}
                      {lost ? (
                        !many && reconnect
                      ) : (
                        admin &&
                        (a.status === "active" ? (
                          <span className="flex shrink-0 items-center gap-1">
                            {/* Real-time updates off: signing in again with every permission fixes it; for an Instagram
                                tied to a Page, that Page's login. */}
                            {rt === false && (
                              <Button
                                variant="outline"
                                size="xs"
                                aria-label={`Reconnect ${viaPage?.name ?? a.name}`}
                                onClick={() => (viaPage ? onConnect("facebook", "reconnect", viaPage.loginId) : onConnect(network, "reconnect", a.loginId))}
                              >
                                <PlugIcon data-icon="inline-start" />
                                Reconnect
                              </Button>
                            )}
                            {/* Always shown (designer 2026-12-10: the way out stays in sight), light grey so it steps back
                                behind Connect / Reconnect, red on hover (designer 2026-12-17: red on pages that work read as
                                an error); no box behind it on hover (designer 2026-12-17), only the colour changes. */}
                            <Hint label="Disconnect">
                              <Button
                                variant="ghost"
                                size="icon-sm"
                                aria-label={`Disconnect ${a.name}`}
                                className="text-subtle-foreground/70 hover:bg-transparent hover:text-destructive-soft-foreground aria-expanded:bg-transparent dark:hover:bg-transparent"
                                onClick={() => setConfirm({ a, whole: false })}
                              >
                                <UnplugIcon />
                              </Button>
                            </Hint>
                          </span>
                        ) : (
                          // Lined up with Reconnect above it: the Disconnect column stays empty here.
                          <span className="flex shrink-0 items-center gap-1">
                            <Button variant="outline" size="xs" aria-label={`Connect ${a.name}`} onClick={() => onSetStatus(a.id, "active")}>
                              <PlugIcon data-icon="inline-start" />
                              Connect
                            </Button>
                            <span aria-hidden className="size-7" />
                          </span>
                        ))
                      )}
                    </div>
                    </div>
                  );
                })}
              </div>
            );
          })}
        </section>

        <QueueSettings
          accounts={accounts.filter((a) => a.status !== "lost")}
          initial={slotsFor}
          drafts={slotDrafts}
          onChange={(id, s) => setSlotDrafts((d) => ({ ...d, [id]: s }))}
        />

        {/* Lean (designer 2026-12-03): the label says what it is, the placeholder shows an example and the default; the
            count shows only near the limit. Saved with the sheet's Save (designer 2026-12-10). */}
        <section className="flex flex-col gap-2">
          <Field data-invalid={over || undefined}>
            <FieldLabel htmlFor="nc-prompt">Writing style</FieldLabel>
            <Textarea
              id="nc-prompt"
              value={draft}
              aria-invalid={over || undefined}
              aria-describedby={over ? "nc-prompt-error" : undefined}
              placeholder={`Saella's usual ${brand(network)} style. Or your own, e.g. friendly, 1–2 emoji, 3 hashtags`}
              className="min-h-20"
              onChange={(e) => setDraft(e.target.value)}
            />
          </Field>
          {len > MAX_PROMPT * 0.8 && (
            <div className="flex items-center justify-between gap-3">
              {over && <FieldError id="nc-prompt-error">Keep it under {MAX_PROMPT.toLocaleString("en-US")} characters.</FieldError>}
              <span className={cn("ml-auto text-xs tabular-nums", over ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
                {len.toLocaleString("en-US")} / {MAX_PROMPT.toLocaleString("en-US")}
              </span>
            </div>
          )}
        </section>
      </div>

      <SheetFooter className="flex-row justify-end border-t px-6 py-4">
        <Button variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button onClick={save}>Save</Button>
      </SheetFooter>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent {...askFocus}>
          <AlertDialogHeader>
            {/* Named so it can't be mistaken (L1): several pages share one name, so the title carries the network and
                the handle; the text says what goes, one account or every page of the login. */}
            <AlertDialogTitle>{confirm ? disconnectTitle(confirm.a, confirm.whole) : ""}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.whole
                ? `${pagesOfLogin(confirm.a.loginId)} Posts already published stay on ${brand(network)}.`
                : `Saella stops posting to this account. Posts already published stay on ${brand(network)}.`}
              {waiting > 0 && ` ${waiting} scheduled ${waiting === 1 ? "post" : "posts"} won't go out here.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                if (confirm) onDisconnect(confirm.a, confirm.whole);
                setConfirm(null);
              }}
            >
              Disconnect
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

/** A fault on a connection reads as Disconnected, in red (designer 2026-12-10); what went wrong is in the tooltip. */
function Faulty({ why }: { why: string }) {
  return (
    <Hint label={why}>
      <span tabIndex={0} className="w-fit truncate text-sm text-destructive-soft-foreground">
        Disconnected
      </span>
    </Hint>
  );
}

/** One quiet ⋯ per row: Add a page (on a login's row), then Disconnect, apart and red. */
function RowMenu({ label, add, onDisconnect }: { label: string; add?: { label: string; onSelect: () => void }; onDisconnect: () => void }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" className="text-muted-foreground" aria-label={label}>
          <EllipsisIcon />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-max min-w-44">
        {add && (
          <>
            <DropdownMenuItem onSelect={add.onSelect}>
              <PlusIcon />
              {add.label}
            </DropdownMenuItem>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem variant="destructive" onSelect={onDisconnect}>
          <UnplugIcon />
          Disconnect
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
