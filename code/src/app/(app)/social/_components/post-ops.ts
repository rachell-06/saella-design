import { toast } from "sonner";
import type { SocialPost } from "@/lib/mock/social";
import { socialActions, socialNow } from "@/lib/mock/social-store";
import { failedOf, NOW_MS, phaseOf, publishingNow, startedOf, whenText } from "./model";

// What a post's buttons do (mock of /api/social/posts/:id), shared by the Posts row and the post sheet.

const nowIso = () => new Date(NOW_MS).toISOString();

/**
 * Which actions a post offers (QC 2026-12-07 L6): one answer for the row's ⋯ menu and the post sheet, so both always
 * offer the same. There is no review step (PRD-12 US-SOC-A dropped 2026-12-08).
 */
export function postActions(p: SocialPost) {
  const started = startedOf(p);
  const upcoming = phaseOf(p) === "upcoming";
  return {
    edit: phaseOf(p) !== "published" && !started,
    publishNow: upcoming && !!p.scheduledAt && Date.parse(p.scheduledAt) > NOW_MS && p.targets.some((t) => t.status === "queued"),
    /** Off the schedule ("Move to drafts"). */
    toDrafts: upcoming && !started,
    retry: failedOf(p).length > 0,
  };
}

/**
 * Why a post can't move to another time on Posts › Schedule › Week, or null when it can (designer 2026-12-07,
 * AC-SOC-S-03): only a post that hasn't gone out moves (scheduled, or a draft with a time).
 */
export function moveBlocked(p: SocialPost): string | null {
  if (!p.scheduledAt) return "It has no time yet.";
  if (startedOf(p) || phaseOf(p) === "published") return "It has already gone out.";
  if (publishingNow(p)) return "It's going out now.";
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
          q.targets.some((t) => t.accountId === a.id && t.status === "queued")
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

/** A scheduled post goes out now instead of at its time. */
export function publishNow(p: SocialPost) {
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    scheduledAt: nowIso(),
    targets: q.targets.map((t) => (t.status === "queued" ? { ...t, status: "publishing" } : t)),
  }));
  toast.success("Publishing now");
}

/** Takes a scheduled post off the schedule; it stays in Drafts with its time. */
export function moveToDrafts(p: SocialPost) {
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    targets: q.targets.map((t) => (t.status === "queued" ? { ...t, status: "draft" } : t)),
  }));
  toast.success("Moved to Drafts");
}
