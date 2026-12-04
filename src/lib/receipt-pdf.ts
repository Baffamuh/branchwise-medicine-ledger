import { COMPANY_NAME, formatAmount, formatDateTime, formatDay } from "./format";
import type { SaleDetail } from "./sales.functions";
import { PAYMENT_LABELS } from "./types";

const WIDTH = 80; // mm, standard receipt roll
const MARGIN = 5;

async function loadLogo(): Promise<HTMLImageElement | null> {
  try {
    const img = new Image();
    img.src = "/logo-192.png";
    await img.decode();
    return img;
  } catch {
    return null;
  }
}

/** Builds the receipt as a PDF sized like an 80mm receipt roll. Browser only. */
export async function buildReceiptPdf(sale: SaleDetail): Promise<Blob> {
  const [{ jsPDF }, logo] = await Promise.all([import("jspdf"), loadLogo()]);
  const inner = WIDTH - MARGIN * 2;

  // The standard PDF fonts have no naira sign, so amounts are labelled NGN.
  const money = (value: number) => formatAmount(value);

  const render = (height: number) => {
    const doc = new jsPDF({ unit: "mm", format: [WIDTH, height] });
    let y = MARGIN;
    const center = WIDTH / 2;
    const right = WIDTH - MARGIN;

    const line = (text: string, size: number, style: "normal" | "bold" = "normal", gap = 1.4) => {
      doc.setFont("helvetica", style);
      doc.setFontSize(size);
      const rows = doc.splitTextToSize(text, inner) as string[];
      for (const row of rows) {
        y += size * 0.3528 + 0.4;
        doc.text(row, center, y, { align: "center" });
      }
      y += gap - 0.4;
    };
    const rule = () => {
      y += 1.5;
      doc.setLineDashPattern([0.8, 0.8], 0);
      doc.setLineWidth(0.15);
      doc.line(MARGIN, y, right, y);
      y += 1.5;
    };
    const pair = (label: string, value: string, size = 8, style: "normal" | "bold" = "normal") => {
      doc.setFont("helvetica", style);
      doc.setFontSize(size);
      y += size * 0.3528 + 0.8;
      doc.text(label, MARGIN, y);
      doc.text(value, right, y, { align: "right" });
    };

    if (logo) {
      const size = 20;
      doc.addImage(logo, "PNG", center - size / 2, y, size, size);
      y += size + 1;
    }
    line(COMPANY_NAME, 10.5, "bold", 0.6);
    line("NIG. LTD.", 8, "bold", 1);
    line(sale.branch.name, 8.5, "bold", 0.4);
    if (sale.branch.address) line(sale.branch.address, 7.5, "normal", 0.4);
    if (sale.branch.phone) line(`Tel: ${sale.branch.phone}`, 7.5, "normal", 0.4);
    rule();
    line("SALES RECEIPT", 9, "bold", 0.5);
    pair("Receipt No.", sale.reference, 8, "bold");
    pair("Date", formatDateTime(sale.createdAt));
    pair("Served by", sale.cashierName);
    if (sale.customerName) pair("Customer", sale.customerName);
    rule();

    for (const item of sale.items) {
      doc.setFont("helvetica", "bold");
      doc.setFontSize(8);
      const name = doc.splitTextToSize(`${item.brandName} (${item.packSize})`, inner) as string[];
      for (const row of name) {
        y += 3.4;
        doc.text(row, MARGIN, y);
      }
      doc.setFont("helvetica", "normal");
      doc.setFontSize(7.5);
      y += 3.2;
      doc.text(`${item.quantity} x ${money(item.unitPrice)}`, MARGIN, y);
      doc.text(money(item.lineTotal), right, y, { align: "right" });
      doc.setFontSize(6.5);
      doc.setTextColor(90);
      for (const batch of item.batches) {
        y += 2.8;
        doc.text(`Batch ${batch.batchNumber} · Exp ${formatDay(batch.expiryDate)}`.replace("·", "-"), MARGIN, y);
      }
      doc.setTextColor(0);
      y += 1;
    }
    rule();
    pair("Items", String(sale.itemCount));
    pair("TOTAL (NGN)", money(sale.total), 11, "bold");
    y += 0.8;
    pair("Paid by", PAYMENT_LABELS[sale.paymentMethod]);
    if (sale.amountTendered !== null) {
      pair("Cash received", money(sale.amountTendered));
      pair("Change", money(Math.max(sale.amountTendered - sale.total, 0)));
    }
    rule();
    line("Thank you for your patronage.", 8, "bold", 0.4);
    line("Please keep this receipt.", 7, "normal", 0);
    y += MARGIN;
    return { doc, height: y };
  };

  // First pass measures the content, second pass draws on a page of that height.
  const measured = render(400);
  return render(Math.max(measured.height, 60)).doc.output("blob");
}
