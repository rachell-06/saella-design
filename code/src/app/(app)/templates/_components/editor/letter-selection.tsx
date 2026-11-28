"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { type Editor, Extension, useEditorState } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { closeHistory } from "@tiptap/pm/history";
import type { Mark } from "@tiptap/pm/model";
import { type EditorState, Plugin, PluginKey, TextSelection } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useStream } from "@/app/(app)/agent/_components/thread-view";
import { openAgent } from "@/components/features/agent-chat/agent-chat-provider";
import {
  type RewriteAct,
  SelectionActionsBar,
  type SelectionMode,
  useSelectionRewrite,
} from "@/components/saella/selection-actions";
import { type RewriteAction, rewrite } from "@/lib/mock/rewrite";
import { cn } from "@/lib/utils";

// Select words in the Letter and the agent's toolbar appears under them, after Beautiful UI's SelectionActions (MIT);
// the pill and its steps are shared with the agent's Emails panel (components/saella/selection-actions.tsx). TipTap's
// BubbleMenu places it. A rewrite marks the words (decorations, the document is untouched), streams the new words in
// their place, and Replace applies them in one transaction, so Ctrl Z undoes it in one step.
// Merge tags ({{company_name}}) never change: the rewrite works on the words around them, and a selection that cuts a
// tag in half takes the whole tag. Formatting stays: each run of bold / italic / linked text is rewritten on its own.
// Not shown: on an empty or tags-only selection, in a read-only editor, in the Subject field (a plain input).

const TAG = /\{\{\s*[a-zA-Z0-9_]+\s*\}\}/g;
/** The marked words. The email canvas keeps the light palette in dark mode, so its soft accent, not --peach. */
const MARK = "box-decoration-clone rounded-[3px] bg-primary-soft";
const CARET = "ml-0.5 inline-block h-[1.05em] w-0.5 rounded-full bg-foreground align-text-bottom";

const REWRITE_KEY = new PluginKey<DecorationSet>("selectionRewrite");
const BUBBLE_KEY = new PluginKey("selectionActions");

/** Draws the marked words and the rewrite over them; any edit to the letter drops it. */
export const SelectionRewrite = Extension.create({
  name: "selectionRewrite",
  addProseMirrorPlugins() {
    return [
      new Plugin<DecorationSet>({
        key: REWRITE_KEY,
        state: {
          init: () => DecorationSet.empty,
          apply(tr, set) {
            const next = tr.getMeta(REWRITE_KEY) as Decoration[] | null | undefined;
            if (next !== undefined) return next ? DecorationSet.create(tr.doc, next) : DecorationSet.empty;
            return tr.docChanged ? DecorationSet.empty : set;
          },
        },
        props: { decorations: (state) => REWRITE_KEY.getState(state) },
      }),
    ];
  },
});

/** A run of the selection with one set of marks, or one merge tag (`next` = `text`). */
type Piece = { from: number; to: number; text: string; next: string; marks: readonly Mark[] };
/** One rewrite: the selection (snapped to whole tags), its pieces, a host element per changed piece. */
type Job = { from: number; to: number; pieces: Piece[]; els: (HTMLElement | null)[]; key: string };

/** `pos` moved out of a merge tag it falls inside: to the tag's start (side -1) or end (side 1). */
function snap(state: EditorState, pos: number, side: -1 | 1) {
  const $p = state.doc.resolve(pos);
  if (!$p.parent.isTextblock) return pos;
  const start = $p.start();
  const text = $p.parent.textBetween(0, $p.parent.content.size, undefined, "￼");
  const off = pos - start;
  for (const m of text.matchAll(TAG)) {
    const s = m.index;
    const e = s + m[0].length;
    if (off > s && off < e) return start + (side < 0 ? s : e);
  }
  return pos;
}

/** The text before `pos` in its paragraph doesn't end a sentence (so a lowercase start is right). */
function midSentence(state: EditorState, pos: number) {
  const before = state.doc.textBetween(state.doc.resolve(pos).start(), pos, undefined, " ");
  return before.trim() !== "" && !/[.?!]\s*$/.test(before);
}

function piecesOf(state: EditorState, from: number, to: number, action: RewriteAction): Piece[] {
  const out: Piece[] = [];
  state.doc.nodesBetween(from, to, (node, pos) => {
    if (!node.isText || !node.text) return;
    const s = Math.max(from, pos);
    const e = Math.min(to, pos + node.nodeSize);
    if (e <= s) return;
    const text = node.text.slice(s - pos, e - pos);
    const push = (a: number, b: number, tag: boolean) => {
      if (b <= a) return;
      const t = text.slice(a, b);
      let next = tag ? t : rewrite(t, action);
      // Fix grammar capitalises a selection's first letter; not when the selection starts mid-sentence.
      if (action === "grammar" && /^[a-z]/.test(t) && next[0] === t[0].toUpperCase() && midSentence(state, s + a)) next = t[0] + next.slice(1);
      out.push({ from: s + a, to: s + b, text: t, next, marks: node.marks });
    };
    let at = 0;
    for (const m of text.matchAll(TAG)) {
      push(at, m.index, false);
      push(m.index, m.index + m[0].length, true);
      at = m.index + m[0].length;
    }
    push(at, text.length, false);
  });
  return out;
}

/** Thinking: the selection marked and pulsing. Streaming / result: each changed piece hidden, its rewrite in front. */
function decorationsFor(job: Job, mode: SelectionMode): Decoration[] {
  if (mode === "thinking" || mode === "same")
    return [Decoration.inline(job.from, job.to, { class: cn(MARK, mode === "thinking" && "motion-safe:animate-pulse"), "data-rewrite": "" })];
  return job.pieces.flatMap((p, i) => {
    const el = job.els[i];
    if (!el) return [Decoration.inline(p.from, p.to, { class: MARK, "data-rewrite": "" })];
    return [
      Decoration.inline(p.from, p.to, { class: "hidden" }),
      Decoration.widget(p.from, el, { side: -1, marks: [...p.marks], key: `rewrite-${job.key}-${i}`, ignoreSelection: true }),
    ];
  });
}

function hostFor() {
  const el = document.createElement("span");
  el.className = MARK;
  el.contentEditable = "false";
  el.dataset.rewrite = "";
  return el;
}

/**
 * The selection toolbar of the Letter editor. `host`: where the bar is put (outside the email canvas, so it keeps the
 * app's palette); `name`: the template's name, for Ask agent.
 */
export function LetterSelectionActions({ editor, host, name }: { editor: Editor; host: React.RefObject<HTMLElement | null>; name?: string }) {
  const flow = useSelectionRewrite();
  const { mode, act, at, start, streamed, reset: resetFlow } = flow;
  const [job, setJob] = useState<Job | null>(null);
  const [shown, setShown] = useState(false);
  const barRef = useRef<HTMLDivElement>(null);
  /** A rewrite is under way: the bar stays up, whatever the selection. */
  const active = useRef(false);
  const jobRef = useRef<Job | null>(null);
  const selKey = useEditorState({ editor, selector: ({ editor: e }) => `${e.state.selection.from}:${e.state.selection.to}` });

  const nudge = useCallback(() => {
    if (!editor.isDestroyed) editor.view.dispatch(editor.state.tr.setMeta(BUBBLE_KEY, "updatePosition"));
  }, [editor]);

  /** End the rewrite, keeping the original words; the caret goes after them. */
  const finish = useCallback(
    ({ focus }: { focus: boolean }) => {
      if (!active.current) return;
      active.current = false;
      const j = jobRef.current;
      jobRef.current = null;
      setJob(null);
      resetFlow();
      if (editor.isDestroyed) return;
      const tr = editor.state.tr.setMeta(REWRITE_KEY, null);
      if (j) tr.setSelection(TextSelection.create(tr.doc, Math.min(j.to, tr.doc.content.size)));
      editor.view.dispatch(tr);
      if (focus) editor.view.focus();
    },
    [editor, resetFlow]
  );
  const finishRef = useRef(finish);
  useEffect(() => {
    finishRef.current = finish;
  }, [finish]);

  const run = (a: RewriteAct) => {
    const { state } = editor;
    const from = snap(state, state.selection.from, -1);
    const to = snap(state, state.selection.to, 1);
    const pieces = piecesOf(state, from, to, a.id);
    const j: Job = { from, to, pieces, els: pieces.map((p) => (p.next !== p.text ? hostFor() : null)), key: `${from}-${to}-${Date.now()}` };
    active.current = true;
    jobRef.current = j;
    setJob(j);
    start(a, j.els.some(Boolean));
    // Mark the words and let go of the selection (its highlight would cover the mark); the caret waits after them.
    editor.view.dispatch(state.tr.setMeta(REWRITE_KEY, decorationsFor(j, "thinking")).setSelection(TextSelection.create(state.doc, to)));
  };

  // Each step redraws the words and moves the bar to them.
  useLayoutEffect(() => {
    if (!job || mode === "idle" || editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta(REWRITE_KEY, decorationsFor(job, mode)).setMeta(BUBBLE_KEY, "updatePosition"));
  }, [editor, job, mode]);

  const replace = () => {
    const j = jobRef.current;
    if (!j) return;
    active.current = false;
    jobRef.current = null;
    const { state } = editor;
    const tr = state.tr;
    // From the end, so earlier positions still hold. Tags and unchanged runs are never touched.
    for (let i = j.pieces.length - 1; i >= 0; i--) {
      const p = j.pieces[i];
      if (p.next === p.text) continue;
      if (p.next) tr.replaceWith(p.from, p.to, state.schema.text(p.next, p.marks));
      else tr.delete(p.from, p.to);
    }
    closeHistory(tr);
    tr.setMeta(REWRITE_KEY, null).setSelection(TextSelection.create(tr.doc, tr.mapping.map(j.to)));
    editor.view.dispatch(tr);
    editor.view.focus();
    setJob(null);
    resetFlow();
  };

  const ask = () => {
    const { state } = editor;
    const { from, to } = state.selection;
    const words = state.doc.textBetween(from, to, " ", " ").replace(/\s+/g, " ").trim();
    const quote = words.length > 90 ? `${words.slice(0, 89)}…` : words;
    openAgent({ prompt: `In ${name ? `the “${name}” template` : "this template"}, change “${quote}”: ` });
    editor.commands.setTextSelection(to);
  };

  // Typing, undo or a toolbar change while a rewrite is shown: the words it was made for are gone, so drop it.
  useEffect(() => {
    const onUpdate = () => active.current && finishRef.current({ focus: false });
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor]);

  // A click anywhere but the bar keeps the original words; Esc does too, or drops a plain selection.
  useEffect(() => {
    if (!shown) return;
    const onDown = (e: PointerEvent) => active.current && !barRef.current?.contains(e.target as Node) && finish({ focus: false });
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (active.current) finish({ focus: true });
      else if (editor.view.hasFocus()) editor.commands.setTextSelection(editor.state.selection.to);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    };
    document.addEventListener("pointerdown", onDown, true);
    window.addEventListener("keydown", onKey, true);
    return () => {
      document.removeEventListener("pointerdown", onDown, true);
      window.removeEventListener("keydown", onKey, true);
    };
  }, [shown, editor, finish]);

  // The bar's width changes between steps (and eases there): keep it centred under the words.
  useEffect(() => {
    const bar = barRef.current;
    if (!shown || !bar) return;
    const watch = new ResizeObserver(nudge);
    watch.observe(bar);
    return () => watch.disconnect();
  }, [shown, nudge]);

  const shouldShow = useCallback(
    ({ editor: e, element, view, state, from, to }: { editor: Editor; element: HTMLElement; view: Editor["view"]; state: EditorState; from: number; to: number }) => {
      if (active.current) return true;
      if (!e.isEditable || !(view.hasFocus() || element.contains(document.activeElement))) return false;
      if (!(state.selection instanceof TextSelection) || state.selection.empty) return false;
      return state.doc.textBetween(from, to, " ", " ").replace(TAG, "").replace(/\s+/g, "").length >= 2;
    },
    []
  );
  /**
   * Centred on the selected words' box, under their last line (TipTap's own rect spans only the first and last
   * characters, so it drifts left on a selection over several lines). While a rewrite runs: the marked words.
   */
  const anchorOf = useCallback(() => {
    if (editor.isDestroyed) return null;
    let found: DOMRect[] = [];
    if (active.current) found = [...editor.view.dom.querySelectorAll("[data-rewrite]")].flatMap((el) => [...el.getClientRects()]);
    else {
      const ws = window.getSelection();
      if (!ws?.rangeCount || ws.isCollapsed || !editor.view.dom.contains(ws.anchorNode)) return null;
      found = [...ws.getRangeAt(0).getClientRects()];
    }
    const rects = found.filter((r) => r.width > 0);
    if (!rects.length) return null;
    const left = Math.min(...rects.map((r) => r.left));
    const top = Math.min(...rects.map((r) => r.top));
    const box = new DOMRect(left, top, Math.max(...rects.map((r) => r.right)) - left, Math.max(...rects.map((r) => r.bottom)) - top);
    return { getBoundingClientRect: () => box, getClientRects: () => rects };
  }, [editor]);
  // Stable for the plugin (new ones would re-send its options); the host is read when the bar shows or moves.
  const [appendTo] = useState(() => () => host.current ?? document.body);
  const [options] = useState(() => ({
    placement: "bottom" as const,
    offset: 8,
    flip: { padding: 8 },
    // Kept inside the editor column (the bar is wider than a short selection once › opens).
    shift: () => ({ padding: 4, boundary: host.current ?? ("clippingAncestors" as const) }),
    onShow: () => setShown(true),
    onHide: () => {
      setShown(false);
      finishRef.current({ focus: false });
    },
  }));

  return (
    <>
      <BubbleMenu
        editor={editor}
        pluginKey={BUBBLE_KEY}
        updateDelay={150}
        shouldShow={shouldShow}
        getReferencedVirtualElement={anchorOf}
        appendTo={appendTo}
        options={options}
        className="z-20"
      >
        {shown && (
          <SelectionActionsBar
            barRef={barRef}
            selectionKey={job?.key ?? selKey}
            mode={mode}
            act={act}
            onRun={run}
            onAsk={ask}
            onReplace={replace}
            onKeep={() => finish({ focus: true })}
          />
        )}
      </BubbleMenu>
      {job && (mode === "streaming" || mode === "result") && <Rewrite job={job} at={at} onProgress={nudge} onDone={streamed} />}
    </>
  );
}

/** The rewrite streaming into the marked pieces in turn (batch A's stream, thread-view useStream), a caret leading. */
function Rewrite({ job, at, onProgress, onDone }: { job: Job; at: number; onProgress: () => void; onDone: () => void }) {
  const changed = job.pieces.flatMap((p, i) => (job.els[i] ? [{ next: p.next, el: job.els[i] as HTMLElement, i }] : []));
  const starts = changed.map((_, k) => changed.slice(0, k).reduce((n, c) => n + c.next.length, 0));
  const whole = changed.map((c) => c.next).join("");
  const total = whole.length;
  const count = useStream(whole, at);
  const done = count >= total;
  useLayoutEffect(() => {
    onProgress();
    if (done) onDone();
  }, [count, done, onProgress, onDone]);
  return changed.map((c, k) => {
    const shown = Math.min(Math.max(count - starts[k], 0), c.next.length);
    const leading = !done && count >= starts[k] && count < starts[k] + c.next.length;
    return createPortal(
      <>
        {c.next.slice(0, shown)}
        {leading && <span aria-hidden className={CARET} />}
      </>,
      c.el,
      `rewrite-${c.i}`
    );
  });
}
