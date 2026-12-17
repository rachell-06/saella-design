import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

// Status badges, always a dot + a word, never color alone. Three families (per PRD-02 and the live app):
// - campaign: derived from the campaign period (starts_on / ends_on) or archived. Campaigns have no send status.
// - template: active / inactive (only active templates can send).
// - batch: one send run. Uses the status-* tokens (DESIGN.md §4.2).
// - schedule: running / waiting for credits / paused / completed, on the schedule cards.
// - recipient: one recipient of a batch, on every row of the report's Recipients table. Neutral for the plain
//   outcomes (queued, delivered), soft tones for what the user acts on.
// - social post: a post or page is Sending (Social › Posts), the warning tone of its yellow page mark (designer
//   2026-12-09); its other words reuse the batch tones (scheduled, sent, failed, draft).
// - video (Create › Videos): the two review gates are the warning tone (the seller has to act), making is the running
//   orange of Sending, ready and published the success of Sent, scheduled (to YouTube) the info of Scheduled.
export type CampaignStatus = "not-started" | "active" | "ended" | "archived";
export type TemplateStatus = "template-active" | "template-inactive";
export type BatchStatus = "draft" | "scheduled" | "sending" | "sent" | "paused" | "failed";
export type ScheduleCardStatus = "schedule-running" | "schedule-waiting" | "schedule-paused" | "schedule-completed";
export type RecipientStatus =
  | "recipient-queued"
  | "recipient-delivered"
  | "recipient-opened"
  | "recipient-clicked"
  | "recipient-bounced"
  | "recipient-unsubscribed"
  | "recipient-complained";
export type SocialPostStatus = "post-sending";
export type VideoBadgeStatus = "video-draft" | "video-making" | "video-review-clips" | "video-review" | "video-ready" | "video-published" | "video-scheduled" | "video-failed";
export type Status = CampaignStatus | TemplateStatus | BatchStatus | ScheduleCardStatus | RecipientStatus | SocialPostStatus | VideoBadgeStatus;

const statusStyles: Record<Status, { label: string; className: string }> = {
  "not-started": { label: "Not started", className: "bg-info-soft text-info-soft-foreground" },
  active: { label: "Active", className: "bg-status-active text-status-active-foreground [&>[data-dot]]:bg-status-active-dot" },
  ended: { label: "Ended", className: "bg-muted text-muted-foreground" },
  archived: { label: "Archived", className: "bg-muted text-subtle-foreground" },
  "template-active": { label: "Active", className: "bg-status-active text-status-active-foreground [&>[data-dot]]:bg-status-active-dot" },
  "template-inactive": { label: "Inactive", className: "bg-muted text-muted-foreground" },
  draft: { label: "Draft", className: "bg-status-draft text-status-draft-foreground" },
  scheduled: { label: "Scheduled", className: "bg-status-scheduled text-status-scheduled-foreground" },
  sending: { label: "Sending", className: "bg-status-sending text-status-sending-foreground" },
  sent: { label: "Sent", className: "bg-status-sent text-status-sent-foreground" },
  paused: { label: "Paused", className: "bg-status-paused text-status-paused-foreground" },
  failed: { label: "Failed", className: "bg-status-failed text-status-failed-foreground" },
  "schedule-running": { label: "Running", className: "bg-success-soft text-success-soft-foreground" },
  "schedule-waiting": { label: "Waiting for credits", className: "bg-warning-soft text-warning-soft-foreground" },
  "schedule-paused": { label: "Paused", className: "bg-status-paused text-status-paused-foreground" },
  "schedule-completed": { label: "Completed", className: "bg-muted text-muted-foreground" },
  "recipient-queued": { label: "Queued", className: "bg-muted text-muted-foreground" },
  "recipient-delivered": { label: "Delivered", className: "bg-muted text-muted-foreground" },
  "recipient-opened": { label: "Opened", className: "bg-info-soft text-info-soft-foreground" },
  "recipient-clicked": { label: "Clicked", className: "bg-success-soft text-success-soft-foreground" },
  "recipient-bounced": { label: "Bounced", className: "bg-destructive-soft text-destructive-soft-foreground" },
  "recipient-unsubscribed": { label: "Unsubscribed", className: "bg-warning-soft text-warning-soft-foreground" },
  "recipient-complained": { label: "Marked as spam", className: "bg-destructive-soft text-destructive-soft-foreground" },
  "post-sending": { label: "Sending", className: "bg-warning-soft text-warning-soft-foreground" },
  "video-draft": { label: "Draft", className: "bg-status-draft text-status-draft-foreground" },
  "video-making": { label: "Making", className: "bg-status-sending text-status-sending-foreground" },
  "video-review-clips": { label: "Review clips", className: "bg-warning-soft text-warning-soft-foreground" },
  "video-review": { label: "Review video", className: "bg-warning-soft text-warning-soft-foreground" },
  "video-ready": { label: "Ready", className: "bg-status-sent text-status-sent-foreground" },
  "video-published": { label: "Published", className: "bg-status-sent text-status-sent-foreground" },
  "video-scheduled": { label: "Scheduled", className: "bg-status-scheduled text-status-scheduled-foreground" },
  "video-failed": { label: "Failed", className: "bg-status-failed text-status-failed-foreground" },
};

export function statusLabel(status: Status) {
  return statusStyles[status].label;
}

export function StatusBadge({
  status,
  label,
  className,
}: {
  status: Status;
  /** Overrides the default word, e.g. "Auto-paused". */
  label?: string;
  className?: string;
}) {
  const style = statusStyles[status];
  return (
    <Badge data-status={status} className={cn("gap-1.5 border-current/20 px-2", style.className, className)}>
      {/* Static dot: no infinite animation on controls (DESIGN.md); the brand colour already marks Sending as live. */}
      <span aria-hidden data-dot className="size-1.5 rounded-full bg-current" />
      {label ?? style.label}
    </Badge>
  );
}
