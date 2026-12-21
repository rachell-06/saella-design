"use client";

import { XIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// The page inside the agent's result modal (PATTERNS 9.19 "Mở kết quả", boss 2026-12-02): a clean research document in
// a light Claude / Grok style. A top bar with the title in a small pill in the middle and × on the right; under it one
// centred column (~960px): a large title, a one-line description, an "On this page" card when there are 3 sections or
// more, then the view's sections. Neutral colours only; the brand orange is left for the one primary button a view may
// have.

/** A section in the "On this page" card: the id of its DocSection, its title, and its H3 parts (indented). */
export type TocItem = { id: string; title: string; sub?: { id: string; title: string }[] };

/** Scrolls the modal's page to a section (smooth unless reduced motion). */
const goTo = (id: string) =>
  document.getElementById(id)?.scrollIntoView({ behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth", block: "start" });

const TOC_LINK = "h-auto justify-start border-0 p-0 text-left text-[15px] font-normal whitespace-normal text-muted-foreground hover:text-foreground hover:no-underline";

/** "On this page" (Claude's research documents): a framed card of section links, sub-items indented. */
function OnThisPage({ items }: { items: TocItem[] }) {
  return (
    <nav aria-label="On this page" className="flex flex-col gap-3 rounded-xl border border-border/70 p-5">
      <p className="text-sm text-muted-foreground">On this page</p>
      <ul className="flex flex-col gap-2">
        {items.map((t) => (
          <li key={t.id} className="flex flex-col gap-2">
            <Button variant="link" className={TOC_LINK} onClick={() => goTo(t.id)}>
              {t.title}
            </Button>
            {!!t.sub?.length && (
              <ul className="flex flex-col gap-2 pl-4">
                {t.sub.map((x) => (
                  <li key={x.id} className="flex">
                    <Button variant="link" className={TOC_LINK} onClick={() => goTo(x.id)}>
                      {x.title}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </li>
        ))}
      </ul>
    </nav>
  );
}

export function ModalPage({
  pill,
  title,
  description,
  toc,
  children,
}: {
  /** The short name in the top bar's pill. */
  pill: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  /** The page's sections, listed in an "On this page" card when there are 3 or more. */
  toc?: TocItem[];
  children: React.ReactNode;
}) {
  return (
    <>
      {/* The bar shares the page's column (designer 2026-12-02: × at the far corner was hard to find), so × sits over
          the content's right edge, as a round outlined button. */}
      <header className="mx-auto grid h-16 w-full max-w-[60rem] shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-6">
        <span aria-hidden />
        <span aria-hidden className="max-w-[28rem] truncate rounded-full border px-3 py-1 text-sm font-medium tabular-nums">
          {pill}
        </span>
        <div className="flex justify-end">
          <Hint label="Close · Esc">
            <DialogClose asChild>
              <Button variant="outline" size="icon" aria-label="Close" className="rounded-full">
                <XIcon />
              </Button>
            </DialogClose>
          </Hint>
        </div>
      </header>
      <div data-modal-scroll className="min-h-0 flex-1 overflow-y-auto">
        <article className="mx-auto flex w-full max-w-[60rem] flex-col gap-10 px-6 pt-10 pb-24 text-base leading-relaxed">
          <div className="flex flex-col gap-3">
            <DialogTitle className="text-[2rem] leading-tight font-semibold tracking-tight text-foreground tabular-nums">{title}</DialogTitle>
            <DialogDescription className="text-lg text-foreground tabular-nums">{description}</DialogDescription>
          </div>
          {toc && toc.length >= 3 && <OnThisPage items={toc} />}
          {children}
        </article>
      </div>
    </>
  );
}

/** A section of the page: an H2 (~26px semibold, 40px above: the article's gap), then its content. */
export function DocSection({ title, children, className, ...props }: { title: string } & React.ComponentProps<"section">) {
  return (
    <section aria-label={title} className={cn("flex scroll-mt-6 flex-col gap-4", className)} {...props}>
      <h2 className="text-[1.625rem] leading-tight font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
  );
}

/** A part of a section: an H3 (~20px regular, 24px above), then its content. */
export function DocSub({ title, id, children }: { title: string; id?: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-2 pt-2">
      <h3 id={id} className="scroll-mt-6 text-xl leading-snug font-normal tracking-tight">
        {title}
      </h3>
      {children}
    </div>
  );
}

/** A note from the agent: muted ground, rounded-xl, a bold first line then regular text. */
export function Callout({ title, children }: { title: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1 rounded-xl bg-muted p-5">
      <p className="font-semibold">{title}</p>
      {children}
    </div>
  );
}

/**
 * The tables of the modal (Claude's research documents): a 1px light frame with rounded-xl corners, thin row and column
 * lines; the header row on the page's own ground in semibold ink, so it reads apart from the rows (designer 2026-12-07), cells 16px with 16px padding,
 * top-aligned and wrapping; no coloured fills or badges, a status is a word. A long table scrolls inside its frame at
 * the height of a table in a card on a page (lib/scroll SCROLL_CARD_TABLE_BOX), its header sticking to the frame's top
 * (designer 2026-12-07: 38 merge pairs made the modal one long page); a short one looks as before.
 */
export const DOC_TABLE_FRAME =
  "max-h-[min(60vh,40rem)] overflow-auto overscroll-contain rounded-xl border border-border/70 [&_thead]:shadow-[inset_0_-1px_0_var(--border)] *:data-[slot=table-container]:max-h-none *:data-[slot=table-container]:overflow-visible";
export const DOC_TABLE =
  "text-base leading-relaxed [&_thead]:bg-background [&_tr]:border-border/70 [&_th]:h-auto [&_th]:border-border/70 [&_th]:px-4 [&_th]:py-3.5 [&_th]:font-semibold [&_th]:text-foreground [&_th+th]:border-l [&_td]:border-border/70 [&_td]:p-4 [&_td]:align-top [&_td]:whitespace-normal [&_td]:wrap-break-word [&_td+td]:border-l [&_td:has([role=checkbox])]:align-middle [&_td:has([role=checkbox])]:leading-none [&_tbody_tr]:hover:bg-transparent";
