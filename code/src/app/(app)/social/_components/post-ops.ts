import { toast } from "sonner";
import type { SocialAccount, SocialPost, SocialTarget } from "@/lib/mock/social";
import { socialActions, socialNow } from "@/lib/mock/social-store";
import { clashAt, failedOf, NOW_MS, phaseOf, publishingNow, startedOf, targetAt, whenText, withTimes } from "./model";
import { pageOff } from "./adapt";
import { accountProblem, reconnectLogin } from "./reconnect";
import { brand } from "./rules";

// What a post's buttons do (mock of /api/social/posts/:id), shared by the Posts row and the post sheet.

const nowIso = () => new Date(NOW_MS).toISOString();

/** A failed page Retry can send again: not a TikTok drafts refusal, which waits for the person (EC-SOC-25: never retried). */
const retryable = (t: SocialTarget) => t.status === "failed" && t.issue !== "tiktok_drafts";
export const retryableOf = (p: SocialPost) => p.targets.filter(retryable);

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
    /** Stop a scheduled post (PRD-12 AC-SOC-P-14, EC-SOC-30): it turns Failed · "Cancelled", never back to Draft. */
    cancel: upcoming && !started,
    /** A cancelled post goes back on the schedule at a time the user picks (AC-SOC-P-15). */
    scheduleAgain: p.targets.some((t) => t.status === "cancelled") && !failedOf(p).length,
    retry: retryableOf(p).length > 0,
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
 *  composer's clash, never blocking). A piece of a post whose pages go at different times (`timeParts`) moves only its
 *  own pages; the rest keep their times. */
export function reschedule(p: SocialPost, at: string) {
  const { posts, accounts } = socialNow();
  const before = posts.find((q) => q.id === p.id);
  if (!before) return;
  const moving = new Set(p.targets.map((t) => t.id));
  const pages = accounts.filter((a) => p.targets.some((t) => t.accountId === a.id && t.status !== "cancelled"));
  const clash = clashAt(pages, posts, at, p.id);
  socialActions.savePost(withTimes(before, (t) => (moving.has(t.id) ? at : targetAt(before, t))));
  toast.success(`Moved to ${whenText(at)}`, {
    id: `soc-move-${p.id}`,
    description: clash.length
      ? `${clash.length === 1 ? clash[0].name : `${clash.length} pages`} already ${clash.length === 1 ? "has" : "have"} a post then.`
      : undefined,
    action: { label: "Undo", onClick: () => socialActions.savePost(before) },
  });
}

/** Sends only the failed pages again (PRD-12 EC-SOC-03), or just `only`; the live ones are left alone. */
export function retryFailed(p: SocialPost, only?: number) {
  const { accounts } = socialNow();
  const asked = p.targets.filter((t) => retryable(t) && (only === undefined || t.id === only));
  // A page whose account still needs reconnecting would only fail again: it waits, and the toast offers Reconnect.
  const broken = asked.map((t) => accounts.find((a) => a.id === t.accountId)).filter((a): a is SocialAccount => !!a && !!accountProblem(a));
  const go = asked.filter((t) => !broken.some((a) => a.id === t.accountId));
  if (go.length) {
    socialActions.updatePost(p.id, (q) => ({
      ...q,
      targets: q.targets.map((t) => (go.some((g) => g.id === t.id) ? { ...t, status: "publishing", issue: null } : t)),
    }));
    toast.success(go.length === 1 ? "Retrying the failed page" : `Retrying ${go.length} failed pages`);
  }
  if (broken.length)
    toast.error(`Reconnect ${brand(broken[0].network)} first`, {
      id: `soc-retry-${p.id}`,
      description: go.length ? `${broken[0].name} waits until then.` : undefined,
      action: { label: "Reconnect", onClick: () => reconnectLogin(broken[0], () => retryFailed(p, only)) },
    });
}

/** A scheduled post goes out now instead of at its time. A page disconnected meanwhile can't take it: it fails there. */
export function publishNow(p: SocialPost) {
  const { accounts } = socialNow();
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    scheduledAt: nowIso(),
    sentNow: true,
    // Every page goes now: none keeps its own later time.
    targets: q.targets.map((t) =>
      t.status !== "queued"
        ? t
        : pageOff(t, accounts.find((a) => a.id === t.accountId))
          ? { ...t, status: "failed", issue: "reconnect", scheduledAt: undefined }
          : { ...t, status: "publishing", scheduledAt: undefined }
    ),
  }));
  toast.success("Publishing now");
}

/** Stops a scheduled post: its pages that haven't gone are cancelled, so it reads Failed · "Cancelled" (EC-SOC-30). */
export function cancelPost(p: SocialPost) {
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    targets: q.targets.map((t) => (t.status === "queued" || t.status === "draft" ? { ...t, status: "cancelled", issue: null } : t)),
  }));
  toast.success("Post cancelled", { description: "Schedule it again any time." });
}

/** Puts a cancelled post back on the schedule at `at` (AC-SOC-P-15): it reads Scheduled again. */
export function scheduleAgain(p: SocialPost, at: string) {
  socialActions.updatePost(p.id, (q) => ({
    ...q,
    scheduledAt: at,
    // Every page back on the schedule goes at the one picked time.
    targets: q.targets.map((t) => (t.status === "cancelled" ? { ...t, status: "queued", scheduledAt: undefined } : t)),
  }));
  toast.success(`Scheduled for ${whenText(at)}`);
}
