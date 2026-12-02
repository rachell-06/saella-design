import { cn } from "@/lib/utils";

// The agent's words as markdown-like text (PATTERNS 9.19 "Trả lời tự do"). Two registers:
// - plain (the outreach flow, designer 2026-12-02): paragraphs a blank line apart, a paragraph whose every line starts
//   "1. " is a numbered list, and **marked** runs read as plain text (no bold in those sentences, only titles are bold);
// - rich (free-form answers: out-of-scope replies, page answers; Grok's chat answers): **bold**, "## " headings (16px
//   semibold, ~16px above), "- " bullets, "1. " numbered items, blank lines between paragraphs. Hierarchy from weight
//   and size only: every line in the same ink, no grey, no colour.

const HEAD = /^#{1,3}(\s|$)/;
const BULLET = /^[-•](\s|$)/;
const NUM = /^\d+\.\s/;

type Block = { k: "p" | "h" | "ul" | "ol"; lines: string[] };

function blocks(text: string, rich: boolean): Block[] {
  const out: Block[] = [];
  for (const para of text.split(/\n[ \t]*\n/)) {
    const lines = para.split("\n");
    if (!rich) {
      out.push(lines.length > 1 && lines.every((l) => NUM.test(l)) ? { k: "ol", lines: lines.map((l) => l.replace(NUM, "")) } : { k: "p", lines: [para] });
      continue;
    }
    // Line by line: runs of the same kind (bullets, numbers, sentences) make one block; a heading stands alone.
    let last: Block | undefined;
    for (const l of lines) {
      const k = HEAD.test(l) ? "h" : BULLET.test(l) ? "ul" : NUM.test(l) ? "ol" : "p";
      const body = k === "h" ? l.replace(HEAD, "") : k === "ul" ? l.replace(BULLET, "") : k === "ol" ? l.replace(NUM, "") : l;
      if (last && last.k === k && k !== "h") last.lines.push(body);
      else out.push((last = { k, lines: [body] }));
    }
  }
  return out;
}

/** One line's **marked** runs: bold in a rich answer, plain in the outreach flow; numbers keep even figures. */
export function Inline({ text, bold = false }: { text: string; bold?: boolean }) {
  return text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
    part.startsWith("**") && part.endsWith("**") && part.length > 4 ? (
      bold ? (
        <strong key={i} className="font-semibold tabular-nums">
          {part.slice(2, -2)}
        </strong>
      ) : (
        <span key={i} className="tabular-nums">
          {part.slice(2, -2)}
        </span>
      )
    ) : (
      part
    )
  );
}

/**
 * The agent's words as blocks, for a flex column with a 12px gap (the bubble, AGENT_MSG; a modal section). `tail` goes
 * at the end of the last block (the stream's blurred edge and caret).
 */
export function Rich({ text, tail, rich = false }: { text: string; tail?: React.ReactNode; rich?: boolean }) {
  const bs = blocks(text, rich);
  return bs.map((b, k) => {
    const end = k === bs.length - 1 ? tail : null;
    if (b.k === "ul" || b.k === "ol") {
      const List = b.k;
      return (
        <List key={k} className={cn("flex flex-col gap-1.5 pl-5 marker:text-foreground", b.k === "ul" ? "list-disc" : "list-decimal")}>
          {b.lines.map((l, i) => (
            <li key={i} className="pl-1">
              <Inline text={l} bold={rich} />
              {i === b.lines.length - 1 && end}
            </li>
          ))}
        </List>
      );
    }
    if (b.k === "h")
      return (
        <h3 key={k} className="pt-1 text-base leading-snug font-semibold">
          <Inline text={b.lines[0]} />
          {end}
        </h3>
      );
    return (
      <p key={k}>
        <Inline text={b.lines.join("\n")} bold={rich} />
        {end}
      </p>
    );
  });
}
