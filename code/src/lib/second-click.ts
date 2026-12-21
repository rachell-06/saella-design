"use client";

// The second click of a double click belongs to the first. When a button closes its dialog, that click would land on
// whatever is under the cursor next: the backdrop of the dialog that follows (which closes it), a table row, another
// button. Call this with the click that closed it, and a click on the same spot right after is dropped. Keyboard
// presses and clicks anywhere else go through.

const SECOND_CLICK_MS = 1500;
const SAME_SPOT_PX = 10;
const EVENTS = ["pointerdown", "mousedown", "pointerup", "mouseup", "click", "dblclick"] as const;

export function ignoreSecondClick(e: { clientX: number; clientY: number; detail: number; timeStamp: number }) {
  // detail 0: pressed with Enter or Space, so there is no second click to expect.
  if (e.detail === 0) return;
  const { clientX, clientY, timeStamp } = e;
  const drop = (next: MouseEvent) => {
    if (next.timeStamp - timeStamp > SECOND_CLICK_MS) return;
    if (Math.hypot(next.clientX - clientX, next.clientY - clientY) > SAME_SPOT_PX) return;
    next.preventDefault();
    next.stopImmediatePropagation();
  };
  EVENTS.forEach((type) => window.addEventListener(type, drop, true));
  // Later than the window itself: a slow render can hold a click back, its timeStamp still says when it was made.
  window.setTimeout(() => EVENTS.forEach((type) => window.removeEventListener(type, drop, true)), SECOND_CLICK_MS * 2);
}
