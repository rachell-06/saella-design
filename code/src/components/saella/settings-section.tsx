import { InfoIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

// Settings pages are built from sections: a title above a bordered card of rows (PATTERNS.md §9.22). Each row has the
// label and a one-line description on the left and its control on the right; wide inputs sit under the label.
// Refs: Sentry Account Details, Linear General, v0 Preferences, Twenty Security (DESIGN.md §11).

/** A titled block on a settings page. `children` are `SettingsRow`s, or a table, which then fills the card. */
export function SettingsSection({
  id,
  title,
  description,
  info,
  actions,
  card = true,
  className,
  children,
}: {
  /** Anchor for links into the section (`/settings/profile#language`) and the heading's id. */
  id: string;
  title: string;
  description?: React.ReactNode;
  /** Secondary detail behind an ⓘ next to the title (DESIGN.md §2: 1–2 sentences). */
  info?: React.ReactNode;
  /** Section-wide actions (Add sender), right of the title; `outline` or `ghost`. */
  actions?: React.ReactNode;
  /** false when the content brings its own frame (Empty, a record list with its own summary line). */
  card?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  const titleId = `${id}-title`;
  return (
    <section id={id} aria-labelledby={titleId} className={cn("flex scroll-mt-6 flex-col gap-3", className)}>
      <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <div className="flex items-center gap-1">
            <h2 id={titleId} className="font-heading text-lg font-medium tracking-title">
              {title}
            </h2>
            {info && <SettingsInfo label={`About ${title.toLowerCase()}`}>{info}</SettingsInfo>}
          </div>
          {description && <div className="text-sm text-muted-foreground">{description}</div>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {card ? <SettingsCard>{children}</SettingsCard> : children}
    </section>
  );
}

/** The bordered frame of a section: rows divided by hairlines, no shadow (DESIGN.md §2). */
export function SettingsCard({ className, children }: { className?: string; children: React.ReactNode }) {
  // data-enter-list: the rows come in one after another with the page (globals.css "Page entrance").
  return (
    <div data-enter-list className={cn("flex flex-col divide-y rounded-card border", className)}>
      {children}
    </div>
  );
}

/** ⓘ with the detail in a tooltip, beside a section title or a row label. */
export function SettingsInfo({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button variant="ghost" size="icon-xs" aria-label={label} className="text-muted-foreground">
          <InfoIcon />
        </Button>
      </TooltipTrigger>
      <TooltipContent className="max-w-72">{children}</TooltipContent>
    </Tooltip>
  );
}
