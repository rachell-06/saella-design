"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import {
  prefersReducedMotion,
  type RewriteAct,
  SELECTION_MARK,
  SelectionActionsBar,
  useSelectionRewrite,
} from "@/components/saella/selection-actions";
import { rewrite } from "@/lib/mock/rewrite";
import { cn } from "@/lib/utils";
import { composeInChat, useStream } from "./thread-view";

// Select words in an email (the detail panel's Emails) and a small toolbar attaches under them, after Beautiful UI's
// SelectionActions (MIT). The pill, its actions and steps are shared (components/saella/selection-actions.tsx, also
// in the template Letter editor); this host reads the plain-text selection, marks the words, streams the agent's
// rewrite in their place (batch A's stream) and saves it on Replace. Ask agent hands the words to the chat. The bar
// centres on the selection, sits under its last line, follows the text as it streams. Mock: lib/mock/rewrite.ts.

type Sel = { i: number; start: number; end: number };

/**
 * Wraps the emails: `children` gets a renderer for email `i`'s body (a paragraph the user can select in). `texts`: the
 * bodies as shown; `names`: what each email is called ("Day 1"), for Ask agent; `onReplace`: the email's new body.
 */
export function SelectionActions({
  texts,
  names,
  onReplace,
  children,
}: {
  texts: string[];
  names: string[];
  onReplace: (i: number, body: string) => void;
  children: (body: (i: number) => React.ReactNode) => React.ReactNode;
}) {
  const hostRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const markRef = useRef<HTMLElement>(null);
  const [sel, setSel] = useState<Sel | null>(null);
  const flow = useSelectionRewrite();
  const { mode, reset: resetFlow } = flow;
  const [proposal, setProposal] = useState("");
  const [anchor, setAnchor] = useState<{ x: number; y: number } | null>(null);
  const [moved, setMoved] = useState(false);

  /** The selection inside one email body, as offsets into its text (trimmed of spaces), or null. */
  const readSelection = useCallback((): Sel | null => {
    const ws = window.getSelection();
    if (!ws || ws.isCollapsed || !ws.rangeCount) return null;
    const r = ws.getRangeAt(0);
    const bodyOf = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest<HTMLElement>("[data-email-body]");
    const el = bodyOf(r.startContainer);
    if (!el || el !== bodyOf(r.endContainer) || !hostRef.current?.contains(el)) return null;
    const i = Number(el.dataset.emailBody);
    const t = texts[i] ?? "";
    const pre = document.createRange();
    pre.selectNodeContents(el);
    pre.setEnd(r.startContainer, r.startOffset);
    let start = pre.toString().length;
    let end = start + r.toString().length;
    while (start < end && /\s/.test(t[start])) start++;
    while (end > start && /\s/.test(t[end - 1])) end--;
    return end - start >= 2 ? { i, start, end } : null;
  }, [texts]);

  /** Centre the bar on the selection (or the marked words) and put it under the last line, inside the host. */
  const place = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const ws = window.getSelection();
    const target: Range | HTMLElement | null = mode === "idle" ? (ws?.rangeCount ? ws.getRangeAt(0) : null) : markRef.current;
    if (!target) return;
    const lines = Array.from(target.getClientRects()).filter((l) => l.width > 0);
    const last = lines.at(-1);
    if (!last) return;
    const box = target.getBoundingClientRect();
    const h = host.getBoundingClientRect();
    const half = (barRef.current?.offsetWidth ?? 0) / 2;
    const x = Math.min(Math.max(box.left - h.left + box.width / 2, half + 4), h.width - half - 4);
    const next = { x: Math.round(x), y: Math.round(last.bottom - h.top + 8) };
    setAnchor((a) => (a && a.x === next.x && a.y === next.y ? a : next));
  }, [mode]);

  const reset = useCallback(() => {
    setSel(null);
    resetFlow();
    setAnchor(null);
    setMoved(false);
  }, [resetFlow]);

  // A finished selection (pointer up or Shift+arrows) shows the bar; a cleared one hides it while nothing runs.
  const pick = () =>
    requestAnimationFrame(() => {
      if (mode !== "idle") return;
      const next = readSelection();
      setSel(next);
      if (!next) {
        setAnchor(null);
        setMoved(false);
      }
    });
  useEffect(() => {
    if (mode !== "idle" || !sel) return;
    const onChange = () => !readSelection() && reset();
    document.addEventListener("selectionchange", onChange);
    return () => document.removeEventListener("selectionchange", onChange);
  }, [mode, sel, readSelection, reset]);

  // Esc: drop the selection, or keep the original words while a rewrite is shown.
  useEffect(() => {
    if (!sel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopImmediatePropagation();
      window.getSelection()?.removeAllRanges();
      reset();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [sel, reset]);

  const run = (a: RewriteAct) => {
    if (!sel) return;
    const words = texts[sel.i].slice(sel.start, sel.end);
    window.getSelection()?.removeAllRanges();
    const next = rewrite(words, a.id);
    setProposal(next);
    flow.start(a, next !== words);
  };

  // Follow the words: the selection, then the marked words (the stream calls place() as it grows).
  useLayoutEffect(() => {
    if (!sel) return;
    place();
  }, [sel, mode, place]);
  useEffect(() => {
    if (!sel) return;
    // Once the bar exists: place it again knowing its width, then let it glide on later moves.
    const id = requestAnimationFrame(() => {
      place();
      setMoved(true);
    });
    return () => cancelAnimationFrame(id);
  }, [sel, place]);
  useEffect(() => {
    const host = hostRef.current;
    if (!host || !sel) return;
    const watch = new ResizeObserver(() => place());
    watch.observe(host);
    return () => watch.disconnect();
  }, [sel, place]);

  const replace = () => {
    if (!sel) return;
    const t = texts[sel.i];
    onReplace(sel.i, t.slice(0, sel.start) + proposal + t.slice(sel.end));
    reset();
  };
  const ask = () => {
    if (!sel) return;
    const words = texts[sel.i].slice(sel.start, sel.end).replace(/\s+/g, " ");
    const quote = words.length > 90 ? `${words.slice(0, 89)}…` : words;
    composeInChat(`In the ${names[sel.i]} email, change “${quote}”: `);
    window.getSelection()?.removeAllRanges();
    reset();
  };

  const body = (i: number) => {
    const t = texts[i];
    if (!sel || sel.i !== i || mode === "idle") {
      return (
        <p data-email-body={i} className="whitespace-pre-line">
          {t}
        </p>
      );
    }
    const original = mode === "thinking" || mode === "same";
    return (
      <p data-email-body={i} className="whitespace-pre-line">
        {t.slice(0, sel.start)}
        <mark ref={markRef} className={cn(SELECTION_MARK, mode === "thinking" && "motion-safe:animate-pulse")}>
          {original ? (
            t.slice(sel.start, sel.end)
          ) : mode === "streaming" ? (
            <Streamed key={flow.at} text={proposal} at={flow.at} onProgress={place} onDone={flow.streamed} />
          ) : (
            proposal
          )}
        </mark>
        {t.slice(sel.end)}
      </p>
    );
  };

  return (
    <div
      ref={hostRef}
      className="relative"
      // Not from the bar itself: its buttons keep the selection and must not reset it.
      onMouseUp={(e) => !barRef.current?.contains(e.target as Node) && pick()}
      onKeyUp={(e) => e.shiftKey && pick()}
    >
      {children(body)}
      {sel && anchor && (
        <div
          className="absolute top-0 left-0 z-20"
          style={{
            transform: `translate3d(${anchor.x}px, ${anchor.y}px, 0) translateX(-50%)`,
            transition: moved && !prefersReducedMotion() ? `transform 320ms cubic-bezier(0.77,0,0.175,1)` : undefined,
          }}
        >
          <SelectionActionsBar
            barRef={barRef}
            selectionKey={`${sel.i}:${sel.start}:${sel.end}`}
            mode={mode}
            act={flow.act}
            onRun={run}
            onAsk={ask}
            onReplace={replace}
            onKeep={reset}
          />
        </div>
      )}
    </div>
  );
}

/** The rewrite as it arrives, with batch A's stream (thread-view useStream) and a solid caret leading it. */
function Streamed({ text, at, onProgress, onDone }: { text: string; at: number; onProgress: () => void; onDone: () => void }) {
  const count = useStream(text, at);
  const done = count >= text.length;
  useLayoutEffect(() => {
    onProgress();
    if (done) onDone();
  }, [count, done, onProgress, onDone]);
  return (
    <>
      {text.slice(0, count)}
      {!done && <span aria-hidden className="ml-0.5 inline-block h-[1.05em] w-0.5 rounded-full bg-foreground align-text-bottom" />}
    </>
  );
}
