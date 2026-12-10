// Barcode rules shared by the Sell, Receive stock and Products screens.

/** A code as stored and looked up: trimmed, upper case, no spaces. Null when it cannot be a product code. */
export function normalizeCode(raw: string): string | null {
  const code = raw.trim().toUpperCase();
  return /^[A-Z0-9._/-]{1,60}$/.test(code) ? code : null;
}

export const BARCODE_PATTERN = /^[A-Z0-9._/-]{3,60}$/;

export type Burst = { text: string; last: number };

export const EMPTY_BURST: Burst = { text: "", last: 0 };

/** A handheld scanner types a whole code within milliseconds and ends with Enter; people type slower. */
const MAX_GAP_MS = 50;
const MIN_LENGTH = 4;

/** Feeds one key press; `scanned` holds the code when the keys so far came from a scanner. */
export function feedKey(burst: Burst, key: string, time: number): { burst: Burst; scanned: string | null } {
  const fast = time - burst.last <= MAX_GAP_MS;
  if (key === "Enter") {
    const scanned = fast && burst.text.length >= MIN_LENGTH ? burst.text : null;
    return { burst: EMPTY_BURST, scanned };
  }
  if (key.length !== 1) return { burst, scanned: null };
  return { burst: { text: fast ? burst.text + key : key, last: time }, scanned: null };
}
