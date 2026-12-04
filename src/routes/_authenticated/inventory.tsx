import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Boxes, PackagePlus } from "lucide-react";

import { BranchSelect } from "@/components/branch-select";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { ReceiveStockDialog } from "@/components/receive-stock-dialog";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SearchInput } from "@/components/search-input";
import { StockStatus } from "@/components/stock-status";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listBranches } from "@/lib/branches.functions";
import { formatDay, formatNaira } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { listBatches, listStock, type StockRow } from "@/lib/inventory.functions";
import { compact, readParam, readUuid } from "@/lib/search";
import { canManageStock } from "@/lib/types";

type Search = { q?: string; branch?: string; filter?: string };
const FILTERS = [
  { value: "all", label: "All stock" },
  { value: "low", label: "Low stock" },
  { value: "expiring", label: "Expiring soon" },
  { value: "expired", label: "Expired" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];
const filterOf = (value: string | undefined): Filter => FILTERS.find((item) => item.value === value)?.value ?? "all";

export const Route = createFileRoute("/_authenticated/inventory")({
  validateSearch: (search: Record<string, unknown>): Search =>
    compact<Search>({ q: readParam(search, "q"), branch: readUuid(search, "branch"), filter: readParam(search, "filter", 10) }),
  loaderDeps: ({ search }) => ({ q: search.q, branch: search.branch, filter: search.filter }),
  loader: async ({ deps }) => {
    const [stock, branches] = await Promise.all([
      listStock({ data: { q: deps.q, branchId: deps.branch, filter: filterOf(deps.filter) } }),
      listBranches(),
    ]);
    return { stock, branches };
  },
  head: () => pageHead("Inventory", "Stock by branch and batch, with low-stock and expiry alerts."),
  component: InventoryPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function InventoryPage() {
  const { stock, branches } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = Route.useRouteContext();
  const canReceive = canManageStock(me.roles);
  const [receiving, setReceiving] = useState(false);
  const [selected, setSelected] = useState<StockRow | null>(null);
  const filter = filterOf(search.filter);

  const update = (patch: { [K in keyof Search]?: string | undefined }) =>
    void navigate({ to: ".", search: (prev) => compact<Search>({ ...prev, ...patch }), replace: true });

  const filtered = Boolean(search.q || search.branch || filter !== "all");

  return (
    <>
      <PageHeader
        title="Inventory"
        description="What each branch has on the shelf, batch by batch. Expired stock is never counted as available."
        actions={
          canReceive ? (
            <Button onClick={() => setReceiving(true)}>
              <PackagePlus aria-hidden /> Receive stock
            </Button>
          ) : null
        }
      />

      <div className="mb-3 flex flex-col gap-3 sm:flex-row">
        <SearchInput label="Search stock" placeholder="Search by brand, generic name or SKU" value={search.q ?? ""} onChange={(q) => update({ q })} />
        <BranchSelect branches={branches} value={search.branch} onChange={(branch) => update({ branch })} allowAll />
      </div>
      <div className="mb-4 flex flex-wrap gap-2" role="group" aria-label="Stock filter">
        {FILTERS.map((item) => (
          <Button
            key={item.value}
            size="sm"
            variant={filter === item.value ? "default" : "outline"}
            aria-pressed={filter === item.value}
            onClick={() => update({ filter: item.value === "all" ? undefined : item.value })}
          >
            {item.label}
          </Button>
        ))}
      </div>

      {stock.rows.length === 0 ? (
        <EmptyState icon={<Boxes className="size-9" aria-hidden />} title={filtered ? "Nothing matches" : "No stock received yet"}>
          {filtered ? "Try a different search, branch or filter." : canReceive ? "Receive your first batch to start tracking stock." : "A manager needs to receive stock first."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead className="text-right">Available</TableHead>
                <TableHead className="hidden md:table-cell">Next expiry</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="w-24" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {stock.rows.map((row) => (
                <TableRow key={`${row.productId}-${row.branchId}`}>
                  <TableCell>
                    <p className="font-semibold">{row.brandName}</p>
                    <p className="text-xs text-muted-foreground">
                      {row.genericName} · <span className="font-mono">{row.sku}</span>
                    </p>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{row.branchName}</TableCell>
                  <TableCell className="text-right">
                    <span className="tabular text-base font-bold">{row.available}</span>
                    <p className="text-xs text-muted-foreground">reorder at {row.reorderThreshold}</p>
                  </TableCell>
                  <TableCell className="hidden whitespace-nowrap md:table-cell">{formatDay(row.nextExpiry)}</TableCell>
                  <TableCell>
                    <StockStatus row={row} />
                  </TableCell>
                  <TableCell className="text-right">
                    <Button variant="outline" size="sm" onClick={() => setSelected(row)} aria-label={`View batches of ${row.brandName} at ${row.branchName}`}>
                      Batches
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {stock.hasMore ? <p className="mt-3 text-sm text-muted-foreground">Showing the first 200 lines. Search or pick a branch to narrow the list.</p> : null}

      <ReceiveStockDialog branches={branches} defaultBranchId={search.branch} open={receiving} onOpenChange={setReceiving} />
      <BatchesDialog row={selected} onClose={() => setSelected(null)} />
    </>
  );
}

function BatchesDialog({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  const load = useServerFn(listBatches);
  const batches = useQuery({
    queryKey: ["live", "batches", row?.productId, row?.branchId],
    queryFn: () => load({ data: { productId: row?.productId ?? "", branchId: row?.branchId ?? "" } }),
    enabled: row !== null,
  });

  return (
    <Dialog open={row !== null} onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{row?.brandName}</DialogTitle>
          <DialogDescription>
            Batches at {row?.branchName}, in the order they will be sold (earliest expiry first).
          </DialogDescription>
        </DialogHeader>
        {batches.isPending ? (
          <p className="py-6 text-center text-sm text-muted-foreground">Loading batches…</p>
        ) : batches.isError ? (
          <p className="py-6 text-center text-sm text-destructive">The batches could not be loaded.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Batch</TableHead>
                  <TableHead>Expiry</TableHead>
                  <TableHead className="text-right">Remaining</TableHead>
                  <TableHead className="text-right">Received</TableHead>
                  <TableHead className="text-right">Cost</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {batches.data.map((batch) => (
                  <TableRow key={batch.id} className={batch.quantityRemaining === 0 ? "opacity-55" : ""}>
                    <TableCell>
                      <span className="font-mono text-xs font-semibold">{batch.batchNumber}</span>
                      <p className="text-xs text-muted-foreground">
                        {formatDay(batch.receivedAt)} · {batch.receivedByName}
                      </p>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatDay(batch.expiryDate)} {batch.isExpired ? <Pill tone="bad">Expired</Pill> : null}
                    </TableCell>
                    <TableCell className="tabular text-right font-bold">{batch.quantityRemaining}</TableCell>
                    <TableCell className="tabular text-right">{batch.quantityReceived}</TableCell>
                    <TableCell className="tabular text-right whitespace-nowrap">{formatNaira(batch.purchaseCost)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
