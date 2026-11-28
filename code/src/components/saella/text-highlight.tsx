import { Fragment } from "react";

/**
 * The words a search matched, marked inside a result's label (after Beautiful UI's SearchList, MIT): every
 * case-insensitive hit of `query` gets the soft highlight token (`peach`), the rest stays as it is. No query, or no
 * hit (a fuzzy match), shows the label unchanged.
 */
export function TextHighlight({ text, query }: { text: string; query: string }) {
  const q = query.trim().toLowerCase();
  if (!q) return text;
  const parts: React.ReactNode[] = [];
  const lower = text.toLowerCase();
  let from = 0;
  for (let i = lower.indexOf(q); i >= 0; i = lower.indexOf(q, from)) {
    if (i > from) parts.push(<Fragment key={from}>{text.slice(from, i)}</Fragment>);
    parts.push(
      <mark key={`m${i}`} className="rounded-[3px] bg-peach text-foreground">
        {text.slice(i, i + q.length)}
      </mark>
    );
    from = i + q.length;
  }
  if (!parts.length) return text;
  if (from < text.length) parts.push(<Fragment key={from}>{text.slice(from)}</Fragment>);
  // One element, so a flex parent (a command item) keeps the label in one piece.
  return <span>{parts}</span>;
}
