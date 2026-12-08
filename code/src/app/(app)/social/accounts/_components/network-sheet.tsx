"use client";

import { SCROLL_SHEET_BODY } from "@/lib/scroll";
import { Fragment, useState } from "react";
import { toast } from "sonner";
import { CheckIcon, CornerDownRightIcon, EllipsisIcon, PlusIcon, UnplugIcon } from "lucide-react";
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
import { Field, FieldLabel } from "@/components/ui/field";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Hint } from "@/components/saella/hint";
import { UnsavedDialog } from "@/components/saella/unsaved-dialog";
import { cn } from "@/lib/utils";
import type { NetworkInfo, SocialAccount, SocialNetwork } from "@/lib/mock/social";
import { brand, kindLabel, NET_LABEL, NET_WHAT } from "../../_components/rules";
import { NetworkIcon } from "../../_components/network-icon";
import { AccountAvatar } from "../../_components/shared";
import { QueueSettings, settleSlots, useUnsavedSlots } from "./queue-settings";

const MAX_PROMPT = 2000;
export const UNAVAILABLE = "Not available on this deployment yet";
export type ConnectHow = "new" | "login" | "reconnect";

// One network's settings (live NetworkConfig.tsx), opened from the account map: how Saella writes for it, which of its
// pages or accounts posts may go to (pausing stops posts without disconnecting), and each page's posting slots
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
}: {
  network: SocialNetwork | null;
  info?: NetworkInfo;
  accounts: SocialAccount[];
  prompt: string;
  onClose: () => void;
  onSetStatus: (id: number, status: "active" | "disabled") => void;
  /** Disconnect a login (many) or one account (one). */
  onDisconnect: (a: SocialAccount, wholeLogin: boolean) => void;
  onConnect: (network: SocialNetwork, how: ConnectHow, loginId?: number) => void;
  onPromptSaved: (network: SocialNetwork, prompt: string) => void;
  /** Only a workspace admin connects, reconnects or disconnects (PRD-12 BR-RULE-SOC-16); pausing is open to all. */
  admin: boolean;
  /** Every account, to show a Page's linked Instagram and the Page an Instagram comes in through (AC-SOC-C-10/11). */
  allAccounts: readonly SocialAccount[];
}) {
  // Closing with posting times not saved asks first (M7): Save / Discard / Keep editing.
  const unsaved = useUnsavedSlots(accounts);
  const [asking, setAsking] = useState(false);
  const close = () => (unsaved.length ? setAsking(true) : onClose());
  return (
    <>
      <UnsavedDialog
        open={asking}
        title="Save posting times?"
        description={`${unsaved.map((a) => a.name).join(", ")}: new posting times aren't saved yet.`}
        onKeepEditing={() => setAsking(false)}
        onDiscard={() => {
          settleSlots(unsaved, false);
          setAsking(false);
          onClose();
        }}
        onSave={() => {
          settleSlots(unsaved, true);
          setAsking(false);
          toast.success("Posting times saved");
          onClose();
        }}
      />
      <Sheet open={network !== null} onOpenChange={(o) => !o && close()}>
        <SheetContent className="w-full gap-0 data-[side=right]:sm:max-w-lg">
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
            />
          )}
        </SheetContent>
      </Sheet>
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
}) {
  const [draft, setDraft] = useState(prompt);
  const [saving, setSaving] = useState(false);
  const [justSaved, setJustSaved] = useState(false);
  const [confirm, setConfirm] = useState<{ a: SocialAccount; whole: boolean } | null>(null);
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
  const save = () => {
    if (over) return toast.error(`Keep it under ${MAX_PROMPT.toLocaleString("en-US")} characters`);
    setSaving(true);
    window.setTimeout(() => {
      onPromptSaved(network, draft.trim());
      setSaving(false);
      setJustSaved(true);
    }, 700);
  };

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
          one way to act on each (its switch, or Reconnect when it can't post: never a banner and a badge both);
          Disconnect and Add page in ⋯; Add account beside the list, not a footer; the page picker on the Posting times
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
          {logins.map((group) => {
            const login = group[0].login;
            const lapsed = login.status !== "active";
            const reconnect = admin && (
              <Hint label={unavailable ? UNAVAILABLE : undefined}>
                <span>
                  <Button variant="outline" size="sm" disabled={unavailable} onClick={() => onConnect(network, "reconnect", group[0].loginId)}>
                    Reconnect
                  </Button>
                </span>
              </Hint>
            );
            return (
              <div key={group[0].loginId} className="flex flex-col divide-y rounded-lg border">
                {many && (
                  <div className="flex items-center gap-3 px-3 py-2.5">
                    <AccountAvatar name={login.displayName ?? NET_LABEL[network]} />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate text-sm font-medium">{login.displayName ?? NET_LABEL[network]}</span>
                      <span className={cn("truncate text-sm", lapsed ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
                        {lapsed ? "Needs reconnecting" : "Personal account that connected"}
                      </span>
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
                  // An Instagram that also comes in through a Page says which (AC-SOC-C-11); a Page shows its linked
                  // Instagram right under it (AC-SOC-C-10).
                  const viaPage = network === "instagram" ? allAccounts.find((x) => x.network === "facebook" && x.linkedIg === a.id) : undefined;
                  const ig = network === "facebook" ? allAccounts.find((x) => x.id === a.linkedIg) : undefined;
                  return (
                    <Fragment key={a.id}>
                    <div className={cn("flex items-center gap-3 px-3 py-2.5", many && "pl-4")}>
                      {/* "↳" ties each page to the personal login above it (designer 2026-12-04), as on the Accounts list. */}
                      {many && <CornerDownRightIcon className="size-4 shrink-0 text-subtle-foreground" aria-hidden />}
                      <AccountAvatar name={a.name} kind={a.kind} />
                      <span className="flex min-w-0 flex-1 flex-col">
                        <span className="truncate text-sm font-medium">{a.name}</span>
                        {/* Can't post: said once, on the row's second line; Reconnect sits on the login's row when
                            there is one, else on this row. */}
                        {lost && !many ? (
                          <span className="truncate text-sm text-destructive-soft-foreground">Needs reconnecting</span>
                        ) : !a.canPublish ? (
                          // Lost the right to post (EC-SOC-08).
                          <Hint label="Ask for Content Admin on this page">
                            <span tabIndex={0} className="w-fit truncate text-sm text-warning-soft-foreground">
                              No permission
                            </span>
                          </Hint>
                        ) : a.noDrafts ? (
                          // Connected before TikTok drafts: one reconnect turns them on (EC-SOC-25).
                          <span className="flex items-center gap-1 text-sm text-muted-foreground">
                            Drafts off
                            {admin && (
                              <>
                                <span aria-hidden>·</span>
                                <Button variant="link" className="h-auto border-0 p-0 text-sm" onClick={() => onConnect(network, "reconnect", a.loginId)}>
                                  Reconnect
                                </Button>
                              </>
                            )}
                          </span>
                        ) : network === "facebook" && a.realtime !== undefined ? (
                          // Live updates for comments and messages (AC-SOC-C-09).
                          a.realtime ? (
                            <span className="truncate text-sm text-muted-foreground">Real-time updates: On</span>
                          ) : (
                            <Hint label="Reconnect and allow every permission">
                              <span tabIndex={0} className="w-fit truncate text-sm text-warning-soft-foreground">
                                Real-time updates: Off
                              </span>
                            </Hint>
                          )
                        ) : (
                          (sub || viaPage) && (
                            <span className="truncate text-sm text-muted-foreground">
                              {[sub, viaPage && `comments via ${viaPage.name}`].filter(Boolean).join(" · ")}
                            </span>
                          )
                        )}
                      </span>
                      {lost ? (
                        !many && reconnect
                      ) : (
                        <Hint label={a.status === "active" ? "Posts can go here. Switch off to pause" : "Paused. Switch on to post here again"}>
                          {/* Wrapped: the tooltip trigger's data-state would override the switch's own. */}
                          <span className="flex">
                            <Switch
                              checked={a.status === "active"}
                              aria-label={`Post to ${a.name}`}
                              onCheckedChange={(v) => onSetStatus(a.id, v ? "active" : "disabled")}
                            />
                          </span>
                        </Hint>
                      )}
                      {!many && admin && <RowMenu label={`${a.name} options`} onDisconnect={() => setConfirm({ a, whole: false })} />}
                    </div>
                    {network === "facebook" &&
                      (ig ? (
                        <div className="flex items-center gap-3 py-2 pr-3 pl-12">
                          <CornerDownRightIcon className="size-4 shrink-0 text-subtle-foreground" aria-hidden />
                          <NetworkIcon network="instagram" size={20} />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-sm">{ig.handle ? `@${ig.handle}` : ig.name}</span>
                            <Hint label="Its comments come in through this Page">
                              <span tabIndex={0} className="w-fit truncate text-xs text-muted-foreground">
                                Linked Instagram account
                              </span>
                            </Hint>
                          </span>
                        </div>
                      ) : (
                        <p className="py-2 pr-3 pl-12 text-xs text-muted-foreground">No Instagram account is linked to this Page.</p>
                      ))}
                    </Fragment>
                  );
                })}
              </div>
            );
          })}
        </section>

        <QueueSettings accounts={accounts.filter((a) => a.status !== "lost")} />

        {/* Lean (designer 2026-12-03): the label says what it is, the placeholder shows an example and the default; the
            count shows only near the limit. Save only while there are unsaved changes, Saving… with a spinner, then
            ✓ Saved. Untouched, nothing shows under it (designer 2026-12-08: the placeholder already says it). */}
        <section className="flex flex-col gap-2">
          <Field data-invalid={over || undefined}>
            <FieldLabel htmlFor="nc-prompt">Writing style</FieldLabel>
            <Textarea
              id="nc-prompt"
              value={draft}
              aria-invalid={over || undefined}
              placeholder={`Saella's usual ${brand(network)} style. Or your own, e.g. friendly, 1–2 emoji, 3 hashtags`}
              className="min-h-20"
              onChange={(e) => {
                setDraft(e.target.value);
                setJustSaved(false);
              }}
            />
          </Field>
          {(saving || changed || justSaved || len > MAX_PROMPT * 0.8) && (
            <div className="flex min-h-8 items-center justify-end gap-3 text-sm" aria-live="polite">
              {len > MAX_PROMPT * 0.8 && (
                <span className={cn("mr-auto text-xs tabular-nums", over ? "text-destructive-soft-foreground" : "text-muted-foreground")}>
                  {len.toLocaleString("en-US")} / {MAX_PROMPT.toLocaleString("en-US")}
                </span>
              )}
              {saving ? (
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Spinner className="size-3.5" />
                  Saving…
                </span>
              ) : changed ? (
                <>
                  <span className="text-xs text-muted-foreground">Unsaved changes</span>
                  <Button variant="outline" size="sm" onClick={save}>
                    Save
                  </Button>
                </>
              ) : (
                justSaved && (
                  <span className="flex items-center gap-1.5 text-success-soft-foreground">
                    <CheckIcon className="size-3.5" aria-hidden />
                    Saved
                  </span>
                )
              )}
            </div>
          )}
        </section>
      </div>

      <AlertDialog open={confirm !== null} onOpenChange={(o) => !o && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            {/* Named so it can't be mistaken (L1): several pages share one name, so the title carries the network and
                the handle; the text says what goes, one account or every page of the login. */}
            <AlertDialogTitle>{confirm ? disconnectTitle(confirm.a, confirm.whole) : ""}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm?.whole
                ? `${pagesOfLogin(confirm.a.loginId)} Posts already published stay on ${brand(network)}.`
                : `Saella stops posting to this account. Posts already published stay on ${brand(network)}.`}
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
