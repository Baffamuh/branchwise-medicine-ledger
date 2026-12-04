import { Link, createFileRoute } from "@tanstack/react-router";
import { ReceiptText } from "lucide-react";

import { BranchSelect } from "@/components/branch-select";
import { DatePicker } from "@/components/date-picker";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listBranches } from "@/lib/branches.functions";
import { formatDateTime, formatNaira, todayInLagos } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { listSales } from "@/lib/sales.functions";
import { compact, readDay, readParam, readUuid } from "@/lib/search";
import { PAYMENT_LABELS } from "@/lib/types";

type Search = { q?: string; branch?: string; from?: string; to?: string };

export const Route = createFileRoute("/_authenticated/sales/")({
  validateSearch: (search: Record<string, unknown>): Search =>
    compact<Search>({
      q: readParam(search, "q"),
      branch: readUuid(search, "branch"),
      from: readDay(search, "from"),
      to: readDay(search, "to"),
    }),
  loaderDeps: ({ search }) => ({ q: search.q, branch: search.branch, from: search.from, to: search.to }),
  loader: async ({ deps }) => {
    const [sales, branches] = await Promise.all([
      listSales({ data: { q: deps.q, branchId: deps.branch, from: deps.from, to: deps.to } }),
      listBranches(),
    ]);
    return { sales, branches };
  },
  head: () => pageHead("Sales & Receipts", "Every sale, with its receipt ready to print or download."),
  component: SalesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function SalesPage() {
  const { sales, branches } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = todayInLagos();

  const update = (patch: { [K in keyof Search]?: string | undefined }) =>
    void navigate({ to: ".", search: (prev) => compact<Search>({ ...prev, ...patch }), replace: true });

  const filtered = Boolean(search.q || search.branch || search.from || search.to);

  return (
    <>
      <PageHeader
        title="Sales & Receipts"
        description="Open any sale to print its receipt again or download it as a PDF."
        actions={
          <Button asChild>
            <Link to="/pos">New sale</Link>
          </Button>
        }
      />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_11rem_11rem]">
        <SearchInput label="Search sales" placeholder="Search by receipt number or customer" value={search.q ?? ""} onChange={(q) => update({ q })} />
        <BranchSelect branches={branches} value={search.branch} onChange={(branch) => update({ branch })} allowAll className="h-10 w-full bg-card" />
        <DatePicker value={search.from} onChange={(from) => update({ from })} placeholder="From date" maxDay={search.to ?? today} clearable />
        <DatePicker value={search.to} onChange={(to) => update({ to })} placeholder="To date" maxDay={today} {...(search.from ? { minDay: search.from } : {})} clearable />
      </div>

      <div className="mb-4 grid grid-cols-2 gap-3 sm:max-w-md">
        <div className="rounded-xl border bg-card p-4 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Sales value</p>
          <p className="tabular mt-1 text-xl font-extrabold text-primary">{formatNaira(sales.total)}</p>
        </div>
        <div className="rounded-xl border bg-card p-4 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Number of sales</p>
          <p className="tabular mt-1 text-xl font-extrabold">{sales.saleCount}</p>
        </div>
      </div>

      {sales.sales.length === 0 ? (
        <EmptyState icon={<ReceiptText className="size-9" aria-hidden />} title={filtered ? "No sales match" : "No sales yet"}>
          {filtered ? "Try a different search, branch or date range." : "Completed sales appear here with their receipts."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Receipt</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead className="hidden md:table-cell">Served by</TableHead>
                <TableHead>Payment</TableHead>
                <TableHead className="text-right">Total</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sales.sales.map((sale) => (
                <TableRow key={sale.id}>
                  <TableCell>
                    <p className="font-mono text-xs font-bold">{sale.reference}</p>
                    <p className="text-xs whitespace-nowrap text-muted-foreground">{formatDateTime(sale.createdAt)}</p>
                    {sale.customerName ? <p className="text-xs text-muted-foreground">{sale.customerName}</p> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{sale.branchName}</TableCell>
                  <TableCell className="hidden md:table-cell">{sale.cashierName}</TableCell>
                  <TableCell>
                    <Pill tone="info">{PAYMENT_LABELS[sale.paymentMethod]}</Pill>
                  </TableCell>
                  <TableCell className="tabular text-right font-bold whitespace-nowrap">
                    {formatNaira(sale.total)}
                    <p className="text-xs font-normal text-muted-foreground">
                      {sale.itemCount} {sale.itemCount === 1 ? "item" : "items"}
                    </p>
                  </TableCell>
                  <TableCell className="text-right">
                    <Button asChild variant="outline" size="sm">
                      <Link to="/sales/$saleId" params={{ saleId: sale.id }} aria-label={`Open receipt ${sale.reference}`}>
                        Receipt
                      </Link>
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {sales.hasMore ? <p className="mt-3 text-sm text-muted-foreground">Showing the latest 100 sales. Use the filters to find older ones.</p> : null}
    </>
  );
}
