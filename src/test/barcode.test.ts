import { describe, expect, it } from "vitest";

import { EMPTY_BURST, feedKey, normalizeCode } from "@/lib/barcode";

function type(keys: string[], gap: number) {
  let burst = EMPTY_BURST;
  let time = 1000;
  let scanned: string | null = null;
  for (const key of keys) {
    time += gap;
    const next = feedKey(burst, key, time);
    burst = next.burst;
    scanned = next.scanned;
  }
  return scanned;
}

describe("barcode codes", () => {
  it("cleans a scanned code so it matches the stored one", () => {
    expect(normalizeCode(" 6151234567890\n")).toBe("6151234567890");
    expect(normalizeCode("pcm-500-tab")).toBe("PCM-500-TAB");
  });

  it("refuses text that cannot be a product code", () => {
    expect(normalizeCode("")).toBeNull();
    expect(normalizeCode("para cetamol")).toBeNull();
    expect(normalizeCode('1",sku.neq."x')).toBeNull();
  });
});

describe("handheld scanner detection", () => {
  it("reads a code typed in a fast burst that ends with Enter", () => {
    expect(type([..."6151234567890", "Enter"], 8)).toBe("6151234567890");
  });

  it("ignores a person typing and pressing Enter", () => {
    expect(type([..."6151234567890", "Enter"], 180)).toBeNull();
  });

  it("ignores a lone Enter and very short bursts", () => {
    expect(type(["Enter"], 5)).toBeNull();
    expect(type(["1", "2", "Enter"], 5)).toBeNull();
  });
});
