import { COMPANY_NAME, formatAmount, formatDateTime, formatDay, formatNaira } from "@/lib/format";
import type { SaleDetail } from "@/lib/sales.functions";
import { PAYMENT_LABELS } from "@/lib/types";

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-3 ${strong ? "font-bold" : ""}`}>
      <span>{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}

const Rule = () => <div className="my-2 border-t border-dashed border-foreground/50" />;

/** The branded receipt, laid out for an 80mm receipt roll. It prints as shown. */
export function Receipt({ sale }: { sale: SaleDetail }) {
  return (
    <article
      aria-label={`Receipt ${sale.reference}`}
      className="mx-auto w-full max-w-[80mm] bg-card px-4 py-5 font-mono text-[11px] leading-snug text-foreground print:max-w-[80mm] print:px-0 print:py-0 print:text-black"
    >
      <header className="text-center">
        <img src="/logo-192.png" alt="" width={72} height={72} className="mx-auto size-[72px]" />
        <p className="mt-2 font-sans text-[13px] font-extrabold leading-tight tracking-wide">{COMPANY_NAME}</p>
        <p className="font-sans text-[10px] font-bold tracking-[0.2em]">NIG. LTD.</p>
        <p className="mt-1.5 font-sans text-[11px] font-bold">{sale.branch.name}</p>
        {sale.branch.address ? <p>{sale.branch.address}</p> : null}
        {sale.branch.phone ? <p>Tel: {sale.branch.phone}</p> : null}
      </header>

      <Rule />
      <p className="text-center font-sans text-[11px] font-bold tracking-[0.15em]">SALES RECEIPT</p>
      <div className="mt-1 space-y-0.5">
        <Row label="Receipt No." value={sale.reference} strong />
        <Row label="Date" value={formatDateTime(sale.createdAt)} />
        <Row label="Served by" value={sale.cashierName} />
        {sale.customerName ? <Row label="Customer" value={sale.customerName} /> : null}
      </div>

      <Rule />
      <ul className="space-y-2">
        {sale.items.map((item) => (
          <li key={item.id}>
            <p className="font-bold">
              {item.brandName} <span className="font-normal">({item.packSize})</span>
            </p>
            <div className="flex justify-between gap-3">
              <span>
                {item.quantity} x {formatAmount(item.unitPrice)}
              </span>
              <span>{formatAmount(item.lineTotal)}</span>
            </div>
            {item.batches.map((batch) => (
              <p key={batch.batchNumber} className="text-[9px] text-muted-foreground print:text-black">
                Batch {batch.batchNumber} · Exp {formatDay(batch.expiryDate)}
              </p>
            ))}
          </li>
        ))}
      </ul>

      <Rule />
      <div className="space-y-0.5">
        <Row label="Items" value={String(sale.itemCount)} />
        <div className="flex items-baseline justify-between gap-3 py-1 font-sans text-[15px] font-extrabold">
          <span>TOTAL</span>
          <span>{formatNaira(sale.total)}</span>
        </div>
        <Row label="Paid by" value={PAYMENT_LABELS[sale.paymentMethod]} />
        {sale.amountTendered !== null ? (
          <>
            <Row label="Cash received" value={formatNaira(sale.amountTendered)} />
            <Row label="Change" value={formatNaira(Math.max(sale.amountTendered - sale.total, 0))} />
          </>
        ) : null}
      </div>

      <Rule />
      <footer className="text-center">
        <p className="font-sans font-bold">Thank you for your patronage.</p>
        <p>Please keep this receipt.</p>
      </footer>
    </article>
  );
}
