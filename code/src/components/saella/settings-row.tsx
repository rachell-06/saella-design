import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

// One row of a settings card (PATTERNS.md §9.22): label + one-line description left, control right. Sits inside
// `SettingsSection` (settings-section.tsx), which draws the card and the hairlines between rows.

/** One setting: label + one-line description left, control right; `stacked` puts a wide control under the label. */
export function SettingsRow({
  label,
  htmlFor,
  labelAside,
  description,
  layout = "inline",
  control = "field",
  className,
  children,
}: {
  label: React.ReactNode;
  /** The control's id, so clicking the label focuses it. Leave out for buttons, plain values and groups. */
  htmlFor?: string;
  /** A badge (Drafted) or ⓘ right after the label. */
  labelAside?: React.ReactNode;
  /** One line: what the setting does or the limit that avoids an error. Leave out when the label says it. */
  description?: React.ReactNode;
  /** inline: control on the right. stacked: control full width under the label (textarea, a long input group). */
  layout?: "inline" | "stacked";
  /** Inline only. field: a fixed 20rem column, so inputs and selects line up down the card. fit: as wide as the
   *  control (switch, buttons, a plain value), pushed right. */
  control?: "field" | "fit";
  className?: string;
  children?: React.ReactNode;
}) {
  const stacked = layout === "stacked";
  return (
    <div
      data-slot="settings-row"
      className={cn(
        "flex flex-col gap-x-8 gap-y-3 px-4 py-4",
        !stacked && "sm:flex-row sm:items-center sm:justify-between",
        className
      )}
    >
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <div className="flex min-h-5 flex-wrap items-center gap-x-2 gap-y-1">
          {htmlFor ? (
            <Label htmlFor={htmlFor}>{label}</Label>
          ) : (
            <span className="text-sm leading-none font-medium">{label}</span>
          )}
          {labelAside}
        </div>
        {description && <div className="text-sm text-muted-foreground">{description}</div>}
      </div>
      {children !== undefined && (
        <div
          className={cn(
            "flex min-w-0 flex-col gap-2",
            !stacked && (control === "field" ? "w-full sm:w-80 sm:shrink-0" : "sm:shrink-0 sm:items-end")
          )}
        >
          {children}
        </div>
      )}
    </div>
  );
}
