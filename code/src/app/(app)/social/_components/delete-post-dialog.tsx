"use client";

import { useState } from "react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { SUPPORTED_NETWORKS, type SocialNetwork, type SocialPost } from "@/lib/mock/social";
import { socialActions, useSocial } from "@/lib/mock/social-store";
import { brand, LIVE_DELETE } from "./rules";

const names = (nets: SocialNetwork[]) => {
  const b = nets.map(brand);
  return b.length < 2 ? (b[0] ?? "") : `${b.slice(0, -1).join(", ")} and ${b.at(-1)}`;
};

/**
 * Delete a post (Posts row ⋯ and the post sheet). Once a page has it live, Saella can also take it down where the
 * network allows (live rules.ts LIVE_DELETE). Instagram comes down only through a connected Facebook Page linked to it
 * (PRD-12 AC-SOC-P-12), so it counts as automatic then; elsewhere the post stays and is removed by hand in the app.
 * Asks first: taking a post down can't be undone.
 */
export function DeletePostDialog({ post, onClose, onDeleted }: { post: SocialPost | null; onClose: () => void; onDeleted?: () => void }) {
  return (
    <AlertDialog open={post !== null} onOpenChange={(o) => !o && onClose()}>
      <AlertDialogContent>{post && <Body key={post.id} post={post} onClose={onClose} onDeleted={onDeleted} />}</AlertDialogContent>
    </AlertDialog>
  );
}

function Body({ post, onClose, onDeleted }: { post: SocialPost; onClose: () => void; onDeleted?: () => void }) {
  const { accounts } = useSocial();
  // A TikTok draft sits in the creator's drafts, not live: nothing to take down.
  const out = post.targets.filter((t) => t.status === "published" && !t.tiktokDraft);
  const viaPage = (accountId: number) =>
    accounts.some((a) => a.network === "facebook" && a.linkedIg === accountId && a.status !== "lost" && a.login.status === "active");
  const down = (t: (typeof out)[number]) => LIVE_DELETE[t.network] || (t.network === "instagram" && viaPage(t.accountId));
  const live = SUPPORTED_NETWORKS.filter((n) => out.some((t) => t.network === n));
  const can = live.filter((n) => out.some((t) => t.network === n && down(t)));
  const byHand = live.filter((n) => out.some((t) => t.network === n && !down(t)));
  const [takeDown, setTakeDown] = useState(true);
  const stays = takeDown ? byHand : live;

  const confirm = () => {
    socialActions.removePost(post.id);
    onClose();
    onDeleted?.();
    toast.success(takeDown && can.length ? `Post deleted and removed from ${names(can)}` : "Post deleted");
  };

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>Delete this post?</AlertDialogTitle>
        <AlertDialogDescription>
          {!live.length
            ? "It won't go out, and it leaves Saella."
            : stays.length
              ? `It leaves Saella. It stays live on ${names(stays)}: remove it by hand in the app.`
              : "It leaves Saella and comes down from every page. This can't be undone."}
        </AlertDialogDescription>
      </AlertDialogHeader>
      {can.length > 0 && (
        <div className="flex items-center gap-2.5">
          <Checkbox id="dp-take-down" checked={takeDown} onCheckedChange={(v) => setTakeDown(v === true)} />
          <Label htmlFor="dp-take-down" className="font-normal">
            Also remove it from {names(can)}
          </Label>
        </div>
      )}
      <AlertDialogFooter>
        <AlertDialogCancel>Keep</AlertDialogCancel>
        <AlertDialogAction variant="destructive" onClick={confirm}>
          Delete
        </AlertDialogAction>
      </AlertDialogFooter>
    </>
  );
}
