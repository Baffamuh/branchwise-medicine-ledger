import { useEffect, useRef } from "react";

import { EMPTY_BURST, feedKey } from "@/lib/barcode";

function isEditable(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName);
}

/** Calls `onScan` when a handheld scanner types a code while no text box is focused. */
export function useScanner(onScan: (code: string) => void, enabled = true) {
  const handler = useRef(onScan);
  useEffect(() => {
    handler.current = onScan;
  }, [onScan]);

  useEffect(() => {
    if (!enabled) return;
    let burst = EMPTY_BURST;
    const onKey = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey || isEditable(event.target)) {
        burst = EMPTY_BURST;
        return;
      }
      const next = feedKey(burst, event.key, event.timeStamp);
      burst = next.burst;
      if (next.scanned) {
        // Enter would otherwise press whichever button has focus.
        event.preventDefault();
        handler.current(next.scanned);
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [enabled]);
}
