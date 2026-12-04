// Cart rules for the sales screen. The database repeats every check at checkout.

export type CartLine = {
  productId: string;
  brandName: string;
  genericName: string;
  packSize: string;
  sku: string;
  unitPrice: number;
  available: number;
  quantity: number;
};

export type CartProduct = Omit<CartLine, "quantity">;

const round2 = (value: number) => Math.round(value * 100) / 100;

export function lineTotal(line: Pick<CartLine, "unitPrice" | "quantity">): number {
  return round2(line.unitPrice * line.quantity);
}

export function cartTotal(lines: readonly CartLine[]): number {
  return round2(lines.reduce((sum, line) => sum + lineTotal(line), 0));
}

export function cartCount(lines: readonly CartLine[]): number {
  return lines.reduce((sum, line) => sum + line.quantity, 0);
}

/** Adds one unit, never going above the stock available at the branch. */
export function addToCart(lines: readonly CartLine[], product: CartProduct): CartLine[] {
  if (product.available <= 0) return [...lines];
  const existing = lines.find((line) => line.productId === product.productId);
  if (!existing) return [...lines, { ...product, quantity: 1 }];
  return lines.map((line) =>
    line.productId === product.productId
      ? { ...line, ...product, quantity: Math.min(line.quantity + 1, product.available) }
      : line,
  );
}

/** Sets a quantity, clamped to 1..available. Zero or less removes the line. */
export function setQuantity(lines: readonly CartLine[], productId: string, quantity: number): CartLine[] {
  const wanted = Math.floor(quantity);
  if (!Number.isFinite(wanted) || wanted <= 0) return lines.filter((line) => line.productId !== productId);
  return lines.map((line) =>
    line.productId === productId ? { ...line, quantity: Math.min(wanted, line.available) } : line,
  );
}

export function removeFromCart(lines: readonly CartLine[], productId: string): CartLine[] {
  return lines.filter((line) => line.productId !== productId);
}

/** Lines asking for more than the branch has in sellable stock. */
export function stockProblems(lines: readonly CartLine[]): string[] {
  return lines
    .filter((line) => line.quantity > line.available)
    .map((line) => `${line.brandName}: only ${line.available} in stock, ${line.quantity} in cart`);
}

/** Change to hand back for a cash sale; null when the cash received does not cover the total. */
export function changeDue(total: number, tendered: number): number | null {
  if (!Number.isFinite(tendered) || tendered < total) return null;
  return round2(tendered - total);
}

export type FefoBatch = { id: string; expiryDate: string; remaining: number };

/**
 * First expiry, first out: takes from the batch that expires soonest, skipping
 * batches that expire on or before today. Mirrors the checkout rule in the database.
 */
export function allocateFefo(
  batches: readonly FefoBatch[],
  quantity: number,
  today: string,
): { allocations: { batchId: string; quantity: number }[]; shortBy: number } {
  const sellable = batches
    .filter((batch) => batch.remaining > 0 && batch.expiryDate > today)
    .sort((a, b) => a.expiryDate.localeCompare(b.expiryDate));
  let need = quantity;
  const allocations: { batchId: string; quantity: number }[] = [];
  for (const batch of sellable) {
    if (need <= 0) break;
    const take = Math.min(need, batch.remaining);
    allocations.push({ batchId: batch.id, quantity: take });
    need -= take;
  }
  return { allocations, shortBy: Math.max(need, 0) };
}
