// Every date and time in the app is shown in the workspace time zone (GMT+7).
// Mock data stores UTC ISO strings; format them through these, never with timeZone "UTC" or the viewer's zone.
export const WORKSPACE_TZ = "Asia/Ho_Chi_Minh";
export const WORKSPACE_TZ_LABEL = "GMT+7";

/** Month, day, hour and minute of a moment in workspace time. */
export function workspaceParts(d: Date) {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat("en-US", {
      timeZone: WORKSPACE_TZ,
      month: "numeric",
      day: "numeric",
      hour: "numeric",
      minute: "numeric",
      hourCycle: "h23",
    })
      .formatToParts(d)
      .map((p) => [p.type, p.value])
  );
  return { month: Number(parts.month), day: Number(parts.day), hour: Number(parts.hour), minute: Number(parts.minute) };
}

/** A calendar day stored as "YYYY-MM-DD" (a release date), e.g. "Nov 3, 2026". Read at noon workspace time, so the
 *  day never shifts (PATTERNS.md §9.13). */
export function formatDay(iso: string) {
  return new Date(`${iso}T12:00:00+07:00`).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: WORKSPACE_TZ,
  });
}

/** Time of day in workspace time, e.g. "2:28 PM" (PATTERNS.md §9.13). */
export function formatTime(d: Date) {
  return d.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit", timeZone: WORKSPACE_TZ });
}
