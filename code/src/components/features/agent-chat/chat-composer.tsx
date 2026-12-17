"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { ArrowUpIcon, MicIcon, PaperclipIcon, PlusIcon, SquareIcon } from "lucide-react";
import { toast } from "sonner";
import { AttachmentGroup } from "@/components/ui/attachment";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupText,
  InputGroupTextarea,
} from "@/components/ui/input-group";
import { Hint } from "@/components/saella/hint";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import type { SentFile } from "./data";
import { FileAttachment, kindOf } from "./file-attachment";
import {
  type PromptMenuItem,
  type PromptMenus,
  PromptMenuPopover,
  mentionTokens,
  promptMatches,
  promptToken,
  splitMentions,
} from "./prompt-menu";

// The agent's composer, in the side panel and on the /agent page: sending, Stop and attachments. Images, PDF, Word, Excel and CSV up to 5 MB, for this turn only
// (PRD-03 AC-AG-A-01/02/04); a pasted image attaches too. Enter sends, Shift+Enter adds a line. With `menus`, `/` opens
// the commands and `@` the mentions (prompt-menu.tsx).
// The agent's own composers (with `menus`) follow Beautiful UI's PromptBar (MIT): a picked "@Name" shows as a chip in the
// text, a mic dictates where the browser can (Web
// Speech API), and Send stays neutral until there is something to send. No model picker: Saella has one agent.
const MAX_BYTES = 5 * 1024 * 1024;
const ACCEPT = "image/*,.pdf,.doc,.docx,.xls,.xlsx,.csv";

export function ChatComposer({
  busy,
  disabled,
  onSend,
  onStop,
  text: controlledText,
  onTextChange,
  placeholder = "Ask the agent…",
  textareaRef,
  className,
  inline: inlineProp,
  surfaceClassName,
  menus,
  ghost,
  stoppable,
}: {
  busy: boolean;
  /** The agent is working and can be stopped (Grok, designer 2026-12-02): with nothing typed, Send turns into a round
   *  Stop (■); typing brings Send back, so a long run can still take a message. Calls `onStop`. */
  stoppable?: boolean;
  /** e.g. rate limited: say why in the composer's hint. */
  disabled?: string;
  onSend: (text: string, attachments?: SentFile[]) => void;
  onStop: () => void;
  /** Controlled text, for a page that fills the composer from outside (the /agent page's task presets). */
  text?: string;
  onTextChange?: (text: string) => void;
  placeholder?: string;
  /** To focus the composer from outside, e.g. Edit on a message of the user's. */
  textareaRef?: React.Ref<HTMLTextAreaElement>;
  /** Extra classes on the textarea, e.g. a taller start composer. */
  className?: string;
  /** One row (attach · text · send) that grows as you type, for the /agent start page. Falls back to the stacked
   *  layout while a file is attached or the composer is disabled. */
  inline?: boolean;
  /** Extra classes on the composer's box, e.g. the floating glass pill over the agent thread (FLOAT_COMPOSER). */
  surfaceClassName?: string;
  /** Opt-in `/` commands and `@` mentions: the agent's own composers only. */
  menus?: PromptMenus;
  /** Grey text shown right after what's typed, e.g. an example of what to add ("hotels in Da Nang"); Tab or → at the
   *  end takes it. The caller decides when it shows (the /agent start, after a job's opening words). */
  ghost?: string;
}) {
  const [ownText, setOwnText] = useState("");
  const text = controlledText ?? ownText;
  const setText = (v: string) => (onTextChange ? onTextChange(v) : setOwnText(v));
  // One image and one document per turn, as in the live composer; a second of the same kind replaces the first.
  const [image, setImage] = useState<SentFile>();
  const [doc, setDoc] = useState<SentFile>();
  const files = [image, doc].filter((f): f is SentFile => Boolean(f));
  const fileRef = useRef<HTMLInputElement>(null);
  const attach = (f: File) => {
    const kind = kindOf(f);
    if (!kind || f.size > MAX_BYTES) {
      toast.error(kind ? `“${f.name}” is over 5 MB` : `The agent can't read “${f.name}”`, {
        description: "Attach an image, PDF, Word, Excel or CSV file up to 5 MB.",
      });
      return;
    }
    if (kind === "image") {
      revoke(image);
      setImage({ name: f.name, kind, bytes: f.size, url: URL.createObjectURL(f) });
    } else setDoc({ name: f.name, kind, bytes: f.size, raw: f });
  };

  const remove = (f: SentFile) => {
    revoke(f);
    if (f.kind === "image") setImage(undefined);
    else setDoc(undefined);
  };

  // `/` and `@` (opt-in): the token right before the caret opens its menu while the textarea has focus; Esc closes it
  // until that token is gone. The highlight resets whenever the token or its query changes.
  const taId = useId();
  const menuId = useId();
  const getTa = () => document.getElementById(taId) as HTMLTextAreaElement | null;
  // + : a short menu like Claude's and ChatGPT's (designer 2026-11-30): Attach a file, then one row per kind to mention
  // (Lists, Campaigns, Templates), each opening its items to the side. The `@` menu in the text is separate.
  const [plusOpen, setPlusOpen] = useState(false);
  const [caret, setCaret] = useState<number | null>(null);
  const [focused, setFocused] = useState(false);
  const [dismissed, setDismissed] = useState<number | null>(null);
  const [hl, setHl] = useState({ key: "", value: "" });
  const tokens = menus ? mentionTokens(menus) : [];
  const token = menus && focused && caret !== null ? promptToken(text.slice(0, caret)) : null;
  const groups = menus && token ? promptMatches(menus, token) : [];
  const flat = groups.flatMap((g) => g.items);
  const menuOpen = !!token && token.start !== dismissed && flat.length > 0;
  const menuKey = token ? `${token.kind}${token.start}:${token.query}` : "";
  const closeMenu = () => token && setDismissed(token.start);
  const active = (hl.key === menuKey && flat.find((i) => i.value === hl.value)) || flat[0];
  const move = (d: 1 | -1) => {
    const next = flat[(flat.indexOf(active) + d + flat.length) % flat.length];
    setHl({ key: menuKey, value: next.value });
  };
  // `fromPlus`: picked in the + menu, it goes in at the caret (a space before it if the word there isn't done); from
  // the `@` / `/` menu it replaces the token being typed.
  const pick = (item: PromptMenuItem, fromPlus = false) => {
    const at = fromPlus ? (caret ?? text.length) : token?.start;
    if (at === undefined || (!fromPlus && caret === null)) return;
    const before = text.slice(0, at);
    const after = text.slice(fromPlus ? at : caret!);
    const lead = fromPlus && before && !/\s$/.test(before) ? " " : "";
    const insert = lead + (after.startsWith(" ") ? item.insert.trimEnd() : item.insert);
    const pos = at + insert.length;
    setText(before + insert + after);
    setCaret(pos);
    requestAnimationFrame(() => {
      const el = document.getElementById(taId) as HTMLTextAreaElement | null;
      el?.focus();
      el?.setSelectionRange(pos, pos);
    });
  };

  // Dictation (opt-in composers, where the browser has the Web Speech API): the mic adds what was said to the text.
  const canDictate = useCanDictate() && !!menus;
  const [listening, setListening] = useState(false);
  const recRef = useRef<Recognition | null>(null);
  const textNow = useRef(text);
  useEffect(() => {
    textNow.current = text;
  }, [text]);
  useEffect(() => () => recRef.current?.abort(), []);
  const dictate = () => {
    if (listening) return recRef.current?.stop();
    const Rec = recognitionCtor();
    if (!Rec) return;
    const rec = new Rec();
    rec.lang = navigator.language || "en-US";
    rec.interimResults = false;
    rec.continuous = false;
    rec.onresult = (e) => {
      let said = "";
      for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) said += e.results[i][0].transcript;
      said = said.trim();
      if (said) setText(textNow.current.trim() ? `${textNow.current.trimEnd()} ${said}` : said);
    };
    rec.onerror = (e) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed")
        toast.error("The microphone is blocked", { description: "Allow it for this site in the browser, or type instead." });
      else if (e.error !== "no-speech" && e.error !== "aborted") toast.error("Couldn't hear that. Try again or type it.");
    };
    rec.onend = () => {
      recRef.current = null;
      setListening(false);
      getTa()?.focus();
    };
    recRef.current = rec;
    try {
      rec.start();
      setListening(true);
    } catch {
      recRef.current = null;
    }
  };
  // The textarea points at the list and its highlighted row (aria-activedescendant): cmdk sets their ids, so read them.
  const [aria, setAria] = useState<{ list?: string; item?: string }>({});
  useEffect(() => {
    if (!menuOpen) return;
    const f = requestAnimationFrame(() => {
      const root = document.querySelector(`[data-prompt-menu="${CSS.escape(menuId)}"]`);
      const row = root?.querySelector<HTMLElement>('[cmdk-item][aria-selected="true"]');
      row?.scrollIntoView({ block: "nearest" });
      setAria({ list: root?.querySelector("[cmdk-list]")?.id, item: row?.id });
    });
    return () => cancelAnimationFrame(f);
  }, [menuOpen, menuId, menuKey, active?.value]);

  // A file on its own is a message too (designer 2026-12-16).
  const ready = !!text.trim() || files.length > 0;
  const send = () => {
    if (!ready || busy || disabled) return;
    onSend(text.trim(), files.length ? files : undefined); // the sent message now shows the preview, so it is not revoked here
    setText("");
    // Attachments apply to this turn only (AC-AG-A-04).
    setImage(undefined);
    setDoc(undefined);
  };

  const attachButton = menus ? (
    <DropdownMenu open={plusOpen} onOpenChange={setPlusOpen}>
      <DropdownMenuTrigger asChild>
        <InputGroupButton
          size="icon-sm"
          aria-label="Add a file or something to mention"
          disabled={busy || Boolean(disabled)}
          className={cn("text-subtle-foreground hover:text-foreground", plusOpen && "bg-muted text-foreground")}
        >
          <PlusIcon className={cn("transition-transform duration-200 ease-emphasized motion-reduce:transition-none", plusOpen && "rotate-45")} />
        </InputGroupButton>
      </DropdownMenuTrigger>
      {/* Back to the text after a pick (pick() puts the caret after the mention), not to the + button. */}
      <DropdownMenuContent align="start" className="w-56" onCloseAutoFocus={(e) => e.preventDefault()}>
        <DropdownMenuItem onSelect={() => fileRef.current?.click()}>
          <PaperclipIcon />
          Attach a file
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        {menus.mentions.map((g) => {
          const Icon = g.items[0]?.icon;
          return (
            <DropdownMenuSub key={g.heading}>
              <DropdownMenuSubTrigger disabled={!g.items.length}>
                {Icon && <Icon />}
                {g.heading}
              </DropdownMenuSubTrigger>
              <DropdownMenuSubContent className="max-h-72 w-60 overflow-y-auto">
                {g.items.map((i) => (
                  <DropdownMenuItem key={i.value} onSelect={() => pick(i, true)}>
                    {i.icon && <i.icon />}
                    <span className="truncate">{i.label}</span>
                  </DropdownMenuItem>
                ))}
              </DropdownMenuSubContent>
            </DropdownMenuSub>
          );
        })}
      </DropdownMenuContent>
    </DropdownMenu>
  ) : (
    <InputGroupButton
      size="icon-sm"
      aria-label="Attach file (image, PDF, Word, Excel or CSV, up to 5 MB)"
      onClick={() => fileRef.current?.click()}
      disabled={busy || Boolean(disabled)}
    >
      <PaperclipIcon />
    </InputGroupButton>
  );
  const micButton = canDictate && (
    <InputGroupButton
      size="icon-sm"
      aria-label={listening ? "Stop dictation" : "Dictate"}
      aria-pressed={listening}
      onClick={dictate}
      disabled={busy || Boolean(disabled)}
      className={cn("text-subtle-foreground hover:text-foreground", listening && "bg-foreground text-background hover:bg-foreground/90 hover:text-background")}
    >
      {listening ? <SquareIcon className="size-3 fill-current" /> : <MicIcon />}
    </InputGroupButton>
  );
  const sendButton = busy ? (
    <InputGroupButton variant="outline" size="sm" className="ml-auto" onClick={onStop}>
      <SquareIcon data-icon="inline-start" />
      Stop
    </InputGroupButton>
  ) : stoppable && !ready && !disabled ? (
    <Hint label="Stop">
      <InputGroupButton
        size="icon-sm"
        aria-label="Stop"
        onClick={onStop}
        className={cn(
          "ml-auto bg-foreground text-background transition-transform hover:bg-foreground/85 hover:text-background active:scale-95",
          micButton && "ml-0"
        )}
      >
        <SquareIcon className="size-3 fill-current" />
      </InputGroupButton>
    </Hint>
  ) : (
    <InputGroupButton
      variant="default"
      size="icon-sm"
      // Agent composers, as Grok (designer 2026-12-02): a round ink Send, like the Stop it turns into; grey until there is
      // something to send. Not orange, so the page's one orange action stays its own.
      className={cn(
        "ml-auto",
        menus &&
          "rounded-full bg-foreground text-background transition-[background-color,color,transform] hover:bg-foreground/85 active:scale-95 disabled:bg-muted disabled:text-subtle-foreground disabled:opacity-100",
        micButton && "ml-0"
      )}
      aria-label="Send"
      disabled={!ready || Boolean(disabled)}
      onClick={send}
    >
      <ArrowUpIcon />
    </InputGroupButton>
  );
  // The slots below keep their order in both layouts, so the textarea keeps focus when an attachment switches layout.
  const inline = inlineProp && files.length === 0 && !disabled;

  // bg-card: a white field even on the agent thread's grey ground, like the cards above it.
  const box = (
    <InputGroup className={cn("bg-card", inline && "rounded-card", surfaceClassName)}>
      <input
        ref={fileRef}
        type="file"
        accept={ACCEPT}
        className="sr-only"
        tabIndex={-1}
        aria-hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) attach(f);
        }}
      />
      {files.length > 0 && (
        <InputGroupAddon align="block-start" className="min-w-0">
          <AttachmentGroup className="max-w-full">
            {files.map((f) => (
              <FileAttachment key={f.kind} file={f} onRemove={() => remove(f)} className="max-w-72" />
            ))}
          </AttachmentGroup>
        </InputGroupAddon>
      )}
      {inline && (
        <InputGroupAddon align="inline-start" className="self-end">
          {attachButton}
        </InputGroupAddon>
      )}
      {menus && <MentionChips textareaId={taId} text={text} tokens={tokens} />}
      {ghost && !menuOpen && <GhostText textareaId={taId} text={text} ghost={ghost} />}
      <InputGroupTextarea
        ref={textareaRef}
        id={taId}
        aria-label="Message the agent"
        {...(menus && {
          "aria-autocomplete": "list" as const,
          "aria-controls": menuOpen ? aria.list : undefined,
          "aria-activedescendant": menuOpen ? aria.item : undefined,
        })}
        placeholder={listening ? "Listening…" : placeholder}
        value={text}
        disabled={Boolean(disabled)}
        onChange={(e) => {
          setText(e.target.value);
          setCaret(e.target.selectionStart);
          if (!promptToken(e.target.value.slice(0, e.target.selectionStart))) setDismissed(null);
        }}
        onSelect={(e) => setCaret(e.currentTarget.selectionStart)}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        // A pasted screenshot attaches like a picked image (AC-AG-A-01).
        onPaste={(e) => {
          const img = [...e.clipboardData.files].find((f) => f.type.startsWith("image/"));
          if (!img || busy) return;
          e.preventDefault();
          attach(img);
        }}
        onKeyDown={(e) => {
          // While the menu is open the keys drive it: Enter picks instead of sending.
          if (menuOpen && !e.nativeEvent.isComposing) {
            if (e.key === "ArrowDown" || e.key === "ArrowUp") {
              e.preventDefault();
              move(e.key === "ArrowDown" ? 1 : -1);
              return;
            }
            if ((e.key === "Enter" && !e.shiftKey) || e.key === "Tab") {
              e.preventDefault();
              pick(active);
              return;
            }
            if (e.key === "Escape") {
              e.preventDefault();
              closeMenu();
              return;
            }
          }
          // The grey example after the text: Tab, or → at the very end, takes it.
          const ta = e.currentTarget;
          const atEnd = ta.selectionStart === text.length && ta.selectionEnd === text.length;
          if (ghost && !menuOpen && atEnd && (e.key === "Tab" || e.key === "ArrowRight") && !e.shiftKey) {
            e.preventDefault();
            setText(text + ghost);
            return;
          }
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            send();
          }
        }}
        className={cn("max-h-48", inline ? "min-h-0 py-3" : "min-h-14", menus && "relative", className)}
      />
      {inline ? (
        <InputGroupAddon align="inline-end" className="self-end">
          {micButton}
          {sendButton}
        </InputGroupAddon>
      ) : (
        <InputGroupAddon align="block-end">
          {attachButton}
          {/* No approval chip (designer decision 2026-11-12): the agent works on its own and asks only at the send step, on the approval card. */}
          {disabled && <InputGroupText className="min-w-0 text-sm text-muted-foreground">{disabled}</InputGroupText>}
          {micButton && <span className="ml-auto flex">{micButton}</span>}
          {sendButton}
        </InputGroupAddon>
      )}
    </InputGroup>
  );
  if (!menus) return box;
  return (
    <PromptMenuPopover
      open={menuOpen}
      kind={token?.kind ?? "command"}
      groups={groups}
      active={active?.value ?? ""}
      menuId={menuId}
      onActive={(value) => setHl({ key: menuKey, value })}
      onPick={(i) => pick(i)}
      onClose={closeMenu}
    >
      {box}
    </PromptMenuPopover>
  );
}

// An image keeps a local preview URL: free it when the file is removed or replaced before sending.
function revoke(file?: SentFile) {
  if (file?.url) URL.revokeObjectURL(file.url);
}

// ---------- "@Name" as chips ----------

/**
 * A picked "@Name" shows as a chip in the text (PromptBar's sources as chips): a mirror of the textarea under it, same
 * box and type, with the text transparent and only the mentions painted; the real text stays on top, so typing,
 * selection and the caret are untouched.
 */
function MentionChips({ textareaId, text, tokens }: { textareaId: string; text: string; tokens: string[] }) {
  const ref = useRef<HTMLDivElement>(null);
  const runs = splitMentions(text, tokens);
  const any = runs.some((r) => r.mention);
  useMirror(ref, textareaId, any, text);
  if (!any) return null;
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute box-border overflow-hidden break-words whitespace-pre-wrap text-transparent">
      {runs.map((r, i) =>
        r.mention ? (
          <span key={i} className="rounded-sm bg-foreground/7 ring-2 ring-foreground/7">
            {r.text}
          </span>
        ) : (
          r.text
        )
      )}
      {"​"}
    </div>
  );
}

/** The grey example after the typed text, on the same kind of mirror: the typed part transparent, then the example
 *  and a small "Tab" key. */
function GhostText({ textareaId, text, ghost }: { textareaId: string; text: string; ghost: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useMirror(ref, textareaId, true, text);
  return (
    <div ref={ref} aria-hidden className="pointer-events-none absolute box-border overflow-hidden break-words whitespace-pre-wrap text-transparent">
      {text}
      <span className="text-subtle-foreground">{ghost}</span>
    </div>
  );
}

/** Keeps a mirror `ref` on the textarea's box and type (position, size, padding, font, scroll). */
function useMirror(ref: React.RefObject<HTMLDivElement | null>, textareaId: string, on: boolean, text: string) {
  useLayoutEffect(() => {
    const ta = document.getElementById(textareaId) as HTMLTextAreaElement | null;
    const el = ref.current;
    if (!ta || !el || !on) return;
    const sync = () => {
      const cs = getComputedStyle(ta);
      for (const k of MIRRORED) el.style.setProperty(k, cs.getPropertyValue(k));
      el.style.left = `${ta.offsetLeft}px`;
      el.style.top = `${ta.offsetTop}px`;
      el.style.width = `${ta.offsetWidth}px`;
      el.style.height = `${ta.offsetHeight}px`;
      el.scrollTop = ta.scrollTop;
    };
    sync();
    const ro = new ResizeObserver(sync);
    ro.observe(ta);
    ta.addEventListener("scroll", sync);
    return () => {
      ro.disconnect();
      ta.removeEventListener("scroll", sync);
    };
  }, [ref, textareaId, on, text]);
}
const MIRRORED = [
  "font-family",
  "font-size",
  "font-weight",
  "font-style",
  "font-feature-settings",
  "letter-spacing",
  "line-height",
  "word-spacing",
  "tab-size",
  "padding-top",
  "padding-right",
  "padding-bottom",
  "padding-left",
];

// ---------- dictation ----------

type Recognition = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
const recognitionCtor = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};
const noSubscribe = () => () => {};
/** The browser can dictate: known only after hydration (false on the server), so the mic never mismatches. */
const useCanDictate = () => useSyncExternalStore(noSubscribe, () => !!recognitionCtor(), () => false);
