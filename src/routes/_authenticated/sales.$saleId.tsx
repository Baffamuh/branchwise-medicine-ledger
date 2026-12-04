import { useEffect, useState } from "react";
import { Link, createFileRoute, notFound } from "@tanstack/react-router";
import { ArrowLeft, Download, Printer, ShoppingCart } from "lucide-react";
import { toast } from "sonner";

import { Receipt } from "@/components/receipt";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { deliverFile } from "@/lib/download";
import { pageHead } from "@/lib/head";
import { getSale } from "@/lib/sales.functions";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const Route = createFileRoute("/_authenticated/sales/$saleId")({
  loader: ({ params }) => {
    if (!UUID.test(params.saleId)) throw notFound();
    return getSale({ data: { id: params.saleId } });
  },
  head: ({ loaderData }) => pageHead(loaderData ? `Receipt ${loaderData.reference}` : "Receipt", "A sales receipt you can print or download."),
  component: ReceiptPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function ReceiptPage() {
  const sale = Route.useLoaderData();
  const [pdf, setPdf] = useState<Blob | null>(null);
  const [pdfFailed, setPdfFailed] = useState(false);

  // Build the PDF ahead of the click, so the download starts the moment the button is pressed.
  useEffect(() => {
    let cancelled = false;
    setPdf(null);
    setPdfFailed(false);
    void import("@/lib/receipt-pdf")
      .then(({ buildReceiptPdf }) => buildReceiptPdf(sale))
      .then((blob) => {
        if (!cancelled) setPdf(blob);
      })
      .catch((error: unknown) => {
        console.error("Could not build the receipt PDF", error);
        if (!cancelled) setPdfFailed(true);
      });
    return () => {
      cancelled = true;
    };
  }, [sale]);

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Button asChild variant="ghost" size="sm">
          <Link to="/sales">
            <ArrowLeft aria-hidden /> All sales
          </Link>
        </Button>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => window.print()}>
            <Printer aria-hidden /> Print
          </Button>
          <Button
            variant="outline"
            disabled={!pdf}
            onClick={() => {
              if (!pdf) return;
              void deliverFile(pdf, `Receipt-${sale.reference}.pdf`).catch(() => toast.error("The PDF could not be saved."));
            }}
          >
            <Download aria-hidden /> {pdfFailed ? "PDF unavailable" : pdf ? "Download PDF" : "Preparing PDF…"}
          </Button>
          <Button asChild>
            <Link to="/pos">
              <ShoppingCart aria-hidden /> New sale
            </Link>
          </Button>
        </div>
      </div>

      <div className="rounded-xl border bg-card py-2 shadow-card print:rounded-none print:border-0 print:py-0 print:shadow-none">
        <Receipt sale={sale} />
      </div>
    </div>
  );
}
