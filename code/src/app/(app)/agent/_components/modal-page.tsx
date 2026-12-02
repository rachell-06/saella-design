"use client";

import { XIcon } from "lucide-react";
import { Hint } from "@/components/saella/hint";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

// The page inside the agent's result modal (PATTERNS 9.19 "Mở kết quả", boss 2026-12-02): a clean research document in
// a light Claude / Grok style. A top bar with the title in a small pill in the middle and × on the right; under it one
// centred column (~960px): a large title, a one-line description, then the view's sections. Neutral colours only; the
// brand orange is left for the one primary button a view may have.

export function ModalPage({
  pill,
  title,
  description,
  children,
}: {
  /** The short name in the top bar's pill. */
  pill: React.ReactNode;
  title: React.ReactNode;
  description: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <>
      <header className="grid h-14 shrink-0 grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-center gap-3 px-4">
        <span aria-hidden />
        <span aria-hidden className="max-w-[28rem] truncate rounded-full border px-3 py-1 text-sm font-medium tabular-nums">
          {pill}
        </span>
        <div className="flex justify-end">
          <Hint label="Close · Esc">
            <DialogClose asChild>
              <Button variant="ghost" size="icon-sm" aria-label="Close">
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
          {children}
        </article>
      </div>
    </>
  );
}

/** A section of the page: an H2 (~26px semibold), then its content. */
export function DocSection({ title, children, className, ...props }: { title: string } & React.ComponentProps<"section">) {
  return (
    <section aria-label={title} className={cn("flex scroll-mt-6 flex-col gap-4", className)} {...props}>
      <h2 className="text-[1.625rem] leading-tight font-semibold tracking-tight">{title}</h2>
      {children}
    </section>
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
 * The tables of the modal: a 1px light frame with rounded-xl corners and row lines only; the header row plain (the
 * page's own ground, regular weight, foreground), cells 16px with ~16px padding, no coloured fills. The page scrolls,
 * not the table: its header sticks to the top of the page.
 */
export const DOC_TABLE_FRAME =
  "overflow-clip rounded-xl border *:data-[slot=table-container]:max-h-none *:data-[slot=table-container]:overflow-visible";
export const DOC_TABLE =
  "text-base [&_thead]:bg-background [&_th]:h-12 [&_th]:font-normal [&_th]:text-foreground [&_td]:py-3.5 [&_tbody_tr]:hover:bg-transparent";
