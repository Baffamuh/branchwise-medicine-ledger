/** Reads an optional string search param from a raw search object. */
export function readParam(search: Record<string, unknown>, key: string, max = 80): string | undefined {
  const value = search[key];
  if (typeof value !== "string") return undefined;
  const trimmed = value.slice(0, max);
  return trimmed.length > 0 ? trimmed : undefined;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function readUuid(search: Record<string, unknown>, key: string): string | undefined {
  const value = readParam(search, key);
  return value && UUID.test(value) ? value : undefined;
}

export function readDay(search: Record<string, unknown>, key: string): string | undefined {
  const value = readParam(search, key);
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

/** Drops empty values so a search object only carries the filters in use. */
export function compact<T>(value: { [K in keyof T]?: string | undefined }): T {
  const out: Record<string, string> = {};
  for (const [key, entry] of Object.entries(value)) {
    if (typeof entry === "string" && entry.length > 0) out[key] = entry;
  }
  return out as T;
}
