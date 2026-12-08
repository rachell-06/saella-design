import { toast } from "sonner";
import { CURRENT_USER } from "@/lib/mock/constants";
import type { SocialPost } from "@/lib/mock/social";
import { socialActions, socialNow } from "@/lib/mock/social-store";
import { failedOf, needsReview, NOW_MS, personName, phaseOf, publishingNow, startedOf, whenText } from "./model";
import { brand } from "./rules";

// What a post's buttons do (mock of /api/social/posts/:id), shared by the Posts row and the post sheet.

const nowIso = () => new Date(NOW_MS).toISOString();

/**
 * Which actions a post offers the current user, by role (QC 2026-12-07 L6): one answer for the row's ⋯ menu and the
 * post sheet, so both always offer the same. While a page waits for review, the reviewer (anyone but the writer)
 * approves or sends back and doesn't edit; the writer can edit it or take it back to drafts, but not publish it now.
 */
export function postActions(p: SocialPost) {
  const waiting = needsReview(p);
  const reviewer = waiting && p.createdBy !== CURRENT_USER;
  const started = startedOf(p);
  const upcoming = phaseOf(p) === "upcoming";
  return {
    /** Approve / Send back. */
    review: reviewer,
    edit: phaseOf(p) !== "published" && !started && !reviewer,
    publishNow: upcoming && !waiting && !!p.scheduledAt && Date.parse(p.scheduledAt) > NOW_MS && p.targets.some((t) => t.status === "queued"),
    /** Off the schedule, or out of review for the writer ("Move to drafts"). */
    toDrafts: upcoming && !started && !reviewer,
    retry: failedOf(p).length > 0,
  };
}

/**
 * Why a post can't move to another time on Posts › Schedule › Week, or null when it can (designer 2026-12-07,
 * AC-SOC-S-03): only a post that hasn't gone out moves (scheduled, waiting for review, a draft with a time), and only
 * by someone who may edit it (a reviewer approves or sends back, never edits; L6).
 */
export function moveBlocked(p: SocialPost): string | null {
  if (!p.scheduledAt) return "It has no time yet.";
  if (startedOf(p) || phaseOf(p) === "published") return "It has already gone out.";
  if (publishingNow(p)) return "It's going out now.";
  if (!postActions(p).edit) return "It's waiting for your review: approve or send it back.";
  return null;
}

/** Moves a post to a new time, says where with Undo, and says when one of its pages already has a post then (the
 *  composer's clash, never blocking). */
export function reschedule(p: SocialPost, at: string) {
  const before = p.scheduledAt;
  const { posts, accounts } = socialNow();
  const pages = new Set(p.targets.filter((t) => t.status !== "cancelled").map((t) => t.accountId));
  const clash = accounts.filter(
    (a) =>
      pages.has(a.id) &&
      posts.some(
        (q) =>
          q.id !== p.id &&
          !!q.scheduledAt &&
          Date.parse(q.scheduledAt) === Date.parse(at) &&
          q.targets.some((t) => t.accountId === a.id && (t.status === "queued" || t.status === "pending_review"))
      )
  );
  socialActions.reschedulePost(p.id, at);
  toast.success(`Moved to ${whenText(at)}`, {
    id: `soc-move-${p.id}`,
    description: clash.length
      ? `${clash.length === 1 ? clash[0].name : `${clash.length} pages`} already ${clash.length === 1 ? "has" : "have"} a post then.`
      : undefined,
    action: { label: "Undo", onClick: () => socialActions.reschedulePost(p.id, before) },
  });
}

/** Sends only the failed pages again (PRD-12 EC-SOC-03), or just `only`; the live ones are left alone. */
export function retryFailed(p: SocialPost, only?: number) {
  const again = (id: number, status: string) => status === "failed" && (only === undefined || id === only);
  const n = p.targets.filter((t) => again(t.id, t.status)).length;
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    targets: q.targets.map((t) => (again(t.id, t.status) ? { ...t, status: "publishing", issue: null } : t)),
  }));
  toast.success(n === 1 ? "Retrying the failed page" : `Retrying ${n} failed pages`);
}

/** A reviewer approves: the pages that waited go on schedule, or out now if their time has passed (AC-SOC-A-03). */
export function approve(p: SocialPost) {
  const future = !!p.scheduledAt && Date.parse(p.scheduledAt) > NOW_MS;
  const nets = [...new Set(p.targets.filter((t) => t.status === "pending_review").map((t) => brand(t.network)))].join(" and ");
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    review: null,
    targets: q.targets.map((t) => (t.status === "pending_review" ? { ...t, status: future ? "queued" : "publishing" } : t)),
  }));
  toast.success(future ? `Approved. ${nets} goes out ${whenText(p.scheduledAt!)}.` : `Approved. Publishing to ${nets} now.`);
}

/** Pages that don't wait for review keep their schedule when the others are sent back. */
export const othersStay = (p: SocialPost) => p.targets.some((t) => t.status !== "pending_review" && t.status !== "draft" && t.status !== "cancelled");

/** A reviewer sends it back (AC-SOC-A-04): only the pages that waited for review return to draft, with the note; the
 *  other pages keep their schedule. The author sees why on the post. */
export function sendBack(p: SocialPost, note: string) {
  const stay = othersStay(p);
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    review: { state: "sent_back", by: personName(CURRENT_USER), note: note.trim(), at: nowIso() },
    targets: q.targets.map((t) => (t.status === "pending_review" ? { ...t, status: "draft" } : t)),
  }));
  toast.success(
    stay ? `Sent back to ${personName(p.createdBy)}. The other pages stay scheduled.` : `Sent back to ${personName(p.createdBy)}. It's in Drafts.`
  );
}

/** A scheduled post goes out now instead of at its time. */
export function publishNow(p: SocialPost) {
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    scheduledAt: nowIso(),
    targets: q.targets.map((t) => (t.status === "queued" ? { ...t, status: "publishing" } : t)),
  }));
  toast.success("Publishing now");
}

/** Takes a scheduled post off the schedule, or a post out of review (the writer withdraws it); it stays in Drafts with
 *  its time. */
export function moveToDrafts(p: SocialPost) {
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    review: q.review?.state === "pending" ? null : q.review,
    targets: q.targets.map((t) => (t.status === "queued" || t.status === "pending_review" ? { ...t, status: "draft" } : t)),
  }));
  toast.success(needsReview(p) ? "Taken out of review. It's in Drafts." : "Moved to Drafts");
}
