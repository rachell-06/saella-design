"use client";

import { useRef, useState } from "react";
import { CalendarClockIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { FieldError } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { DatePicker, TimePicker } from "@/components/saella/date-picker";
import { TODAY } from "@/lib/mock/constants";
import { ACCOUNT_TZ, localIso, type SocialPost } from "@/lib/mock/social";
import { useFocusReturn } from "@/lib/use-focus-return";
import { addDays, dayKey, NOW_MS, TODAY_KEY } from "./model";
import { scheduleAgain } from "./post-ops";

/** "Schedule again" on a cancelled post (PRD-12 AC-SOC-P-15): opens Pick a time; the post reads Scheduled once saved.
 *  Used on the Posts row and in the post sheet. */
export function ScheduleAgainButton({ post, primary = false, onScheduled }: { post: SocialPost; primary?: boolean; onScheduled?: (at: string) => void }) {
  const [open, setOpen] = useState(false);
  // Its old time when still ahead, else tomorrow 9:00 AM.
  const ahead = post.scheduledAt && Date.parse(post.scheduledAt) > NOW_MS ? post.scheduledAt : null;
  const [date, setDate] = useState(ahead ? dayKey(ahead) : addDays(TODAY_KEY, 1));
  const [time, setTime] = useState(
    ahead ? new Date(ahead).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit", timeZone: "Asia/Ho_Chi_Minh" }) : "09:00"
  );
  const [tried, setTried] = useState(false);
  const past = Date.parse(localIso(date, time)) <= NOW_MS;
  // Once scheduled this button goes: focus stays in the sheet it sat in, else on the post's row.
  const sheet = useRef<HTMLElement | null>(null);
  const focus = useFocusReturn(() =>
    sheet.current?.isConnected ? sheet.current.querySelector<HTMLElement>("[aria-label='More actions']") : document.querySelector<HTMLElement>(`#soc-post-${post.id} button`)
  );
  const timeId = `sa-time-${post.id}`;
  const error = tried && past ? `${timeId}-error` : undefined;
  return (
    <>
      <Button variant={primary ? "default" : "outline"} size="sm"
        onClick={(e) => {
          sheet.current = e.currentTarget.closest<HTMLElement>("[role=dialog]");
          setOpen(true);
        }}
      >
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
        <DialogContent {...focus} className="sm:max-w-sm">
          <DialogHeader>
            <DialogTitle>Pick a time</DialogTitle>
            <DialogDescription>{ACCOUNT_TZ}</DialogDescription>
          </DialogHeader>
          <div className="grid grid-cols-[minmax(0,1fr)_8rem] gap-2">
            <DatePicker aria-label="Date" aria-describedby={error} value={date} min={TODAY} invalid={!!error} onChange={setDate} />
            <Label htmlFor={timeId} className="sr-only">
              Time
            </Label>
            <TimePicker id={timeId} aria-describedby={error} invalid={!!error} value={time} onChange={setTime} />
          </div>
          {error && <FieldError id={error}>Pick a time in the future.</FieldError>}
          <DialogFooter>
            <Button variant="outline" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={() => {
                setTried(true);
                if (past) {
                  document.getElementById(timeId)?.focus();
                  return;
                }
                scheduleAgain(post, localIso(date, time));
                onScheduled?.(localIso(date, time));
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
