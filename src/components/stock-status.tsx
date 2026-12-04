import { Pill } from "@/components/page-header";
import type { StockRow } from "@/lib/inventory.functions";

export function StockStatus({ row }: { row: StockRow }) {
  return (
    <div className="flex flex-wrap gap-1">
      {row.available === 0 ? <Pill tone="bad">Out of stock</Pill> : row.isLow ? <Pill tone="warn">Low stock</Pill> : <Pill tone="ok">In stock</Pill>}
      {row.expiringSoon ? <Pill tone="warn">Expiring soon</Pill> : null}
      {row.expired > 0 ? <Pill tone="bad">{row.expired} expired</Pill> : null}
    </div>
  );
}
