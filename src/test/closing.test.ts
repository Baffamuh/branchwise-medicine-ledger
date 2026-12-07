import { describe, expect, it } from "vitest";

import { closingDifference, takingsTotal } from "@/lib/closing";

describe("daily closing", () => {
  it("compares what was counted with the recorded sales, per payment method", () => {
    const diff = closingDifference({ cash: 10000, card: 5000, bankTransfer: 2500.5 }, { cash: 9500, card: 5000, bankTransfer: 2600.5 });
    expect(diff).toEqual({ cash: -500, card: 0, bankTransfer: 100, total: -400 });
  });

  it("balances when the count matches the sales", () => {
    expect(closingDifference({ cash: 700.1, card: 0, bankTransfer: 0.2 }, { cash: 700.1, card: 0, bankTransfer: 0.2 }).total).toBe(0);
  });

  it("adds the three payment methods up", () => {
    expect(takingsTotal({ cash: 0.1, card: 0.2, bankTransfer: 1000 })).toBe(1000.3);
  });
});
