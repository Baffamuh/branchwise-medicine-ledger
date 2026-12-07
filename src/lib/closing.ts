export type Takings = { cash: number; card: number; bankTransfer: number };

const round2 = (value: number) => Math.round(value * 100) / 100;

/** What was counted minus what the recorded sales say: negative is short, positive is over. */
export function closingDifference(expected: Takings, counted: Takings): Takings & { total: number } {
  const cash = round2(counted.cash - expected.cash);
  const card = round2(counted.card - expected.card);
  const bankTransfer = round2(counted.bankTransfer - expected.bankTransfer);
  return { cash, card, bankTransfer, total: round2(cash + card + bankTransfer) };
}

export function takingsTotal(takings: Takings): number {
  return round2(takings.cash + takings.card + takings.bankTransfer);
}
