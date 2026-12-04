import { describe, expect, it } from "vitest";

import { addToCart, allocateFefo, cartTotal, changeDue, setQuantity, stockProblems, type CartLine, type CartProduct } from "@/lib/pos";

const paracetamol: CartProduct = {
  productId: "p1",
  brandName: "Paracetamol",
  genericName: "Paracetamol 500mg",
  packSize: "10 tablets",
  sku: "PCM-500",
  unitPrice: 350.5,
  available: 3,
};

describe("cart", () => {
  it("multiplies price by quantity and adds the lines", () => {
    const lines: CartLine[] = [
      { ...paracetamol, quantity: 2 },
      { ...paracetamol, productId: "p2", unitPrice: 1200, available: 10, quantity: 3 },
    ];
    expect(cartTotal(lines)).toBe(4301);
  });

  it("never adds more than the stock available at the branch", () => {
    let lines: CartLine[] = [];
    for (let i = 0; i < 5; i++) lines = addToCart(lines, paracetamol);
    expect(lines[0]?.quantity).toBe(3);
    expect(setQuantity(lines, "p1", 99)[0]?.quantity).toBe(3);
  });

  it("does not add a product with no sellable stock", () => {
    expect(addToCart([], { ...paracetamol, available: 0 })).toEqual([]);
  });

  it("flags a line whose stock dropped below the quantity in the cart", () => {
    const lines: CartLine[] = [{ ...paracetamol, available: 1, quantity: 2 }];
    expect(stockProblems(lines)).toHaveLength(1);
  });

  it("works out change for cash and refuses too little cash", () => {
    expect(changeDue(4301, 5000)).toBe(699);
    expect(changeDue(4301, 4000)).toBeNull();
  });
});

describe("first expiry, first out", () => {
  const batches = [
    { id: "late", expiryDate: "2028-06-30", remaining: 10 },
    { id: "expired", expiryDate: "2026-11-30", remaining: 50 },
    { id: "early", expiryDate: "2027-01-31", remaining: 4 },
  ];

  it("sells the earliest-expiring batch first and spills into the next", () => {
    expect(allocateFefo(batches, 6, "2026-12-04")).toEqual({
      allocations: [
        { batchId: "early", quantity: 4 },
        { batchId: "late", quantity: 2 },
      ],
      shortBy: 0,
    });
  });

  it("never sells expired stock, even when nothing else is left", () => {
    const result = allocateFefo(batches, 20, "2026-12-04");
    expect(result.allocations.some((item) => item.batchId === "expired")).toBe(false);
    expect(result.shortBy).toBe(6);
  });

  it("treats a batch expiring today as expired", () => {
    expect(allocateFefo([{ id: "today", expiryDate: "2026-12-04", remaining: 5 }], 1, "2026-12-04").shortBy).toBe(1);
  });
});
