"use client";

import { useState } from "react";
import { CalendarClockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { DatePicker, TimePicker } from "@/components/saella/date-picker";
import { TODAY } from "@/lib/mock/constants";
import { ACCOUNT_TZ, localIso, type SocialPost } from "@/lib/mock/social";
import { addDays, dayKey, NOW_MS, TODAY_KEY } from "./model";
import { scheduleAgain } from "./post-ops";

/** "Schedule again" on a cancelled post (PRD-12 AC-SOC-P-15): opens Pick a time; the post reads Scheduled once saved.
 *  Used on the Posts row and in the post sheet. */
export function ScheduleAgainButton({ post, primary = false }: { post: SocialPost; primary?: boolean }) {
  const [open, setOpen] = useState(false);
  // Its old time when still ahead, else tomorrow 9:00 AM.
  const ahead = post.scheduledAt && Date.parse(post.scheduledAt) > NOW_MS ? post.scheduledAt : null;
  const [date, setDate] = useState(ahead ? dayKey(ahead) : addDays(TODAY_KEY, 1));
  const [time, setTime] = useState(
    ahead ? new Date(ahead).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }) : "09:00"
  );
  const [tried, setTried] = useState(false);
  const past = Date.parse(localIso(date, time)) <= NOW_MS;
  return (
    <>
      <Button variant={primary ? "default" : "outline"} size="sm" onClick={() => setOpen(true)}>
        <CalendarClockIcon data-icon="inline-start" />
        Schedule again
      </Button>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          setTried(false);
        }}
      >
        <DialogContent className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Pick a time</DialogTitle>
            <DialogDescription>{ACCOUNT_TZ}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[minmax(0,1fr)_7rem] gap-2">
            <DatePicker aria-label="Date" value={date} min={TODAY} onChange={setDate} />
            <Label htmlFor={`sa-time-${post.id}`} className="sr-only">
              Time
            </Label>
            <TimePicker id={`sa-time-${post.id}`} value={time} onChange={setTime} />
          </div>
          {tried && past && <FieldError>Pick a date and a time in the future</FieldError>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setTried(true);
                if (past) return;
                scheduleAgain(post, localIso(date, time));
                setOpen(false);
              }}
            >
              Schedule
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
