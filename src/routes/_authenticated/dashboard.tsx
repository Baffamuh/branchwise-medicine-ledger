import type { ReactNode } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CalendarClock, PackageX, ReceiptText, ShoppingCart, TrendingUp } from "lucide-react";

import { BranchSelect } from "@/components/branch-select";
import { PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { listBranches } from "@/lib/branches.functions";
import { formatDateTime, formatDay, formatNaira } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { getDashboard } from "@/lib/inventory.functions";
import { compact, readUuid } from "@/lib/search";

type Search = { branch?: string };

export const Route = createFileRoute("/_authenticated/dashboard")({
  validateSearch: (search: Record<string, unknown>): Search => compact<Search>({ branch: readUuid(search, "branch") }),
  loaderDeps: ({ search }) => ({ branch: search.branch }),
  loader: async ({ deps }) => {
    const [dashboard, branches] = await Promise.all([getDashboard({ data: { branchId: deps.branch } }), listBranches()]);
    return { dashboard, branches };
  },
  head: () => pageHead("Dashboard", "Today's sales, low stock and expiry alerts at a glance."),
  component: DashboardPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Stat({ label, value, note, icon, tone }: { label: string; value: string; note: string; icon: ReactNode; tone?: "warn" | "bad" }) {
  const ring = tone === "bad" ? "text-destructive bg-destructive/10" : tone === "warn" ? "text-warning-foreground bg-warning/35" : "text-primary bg-secondary";
  return (
    <div className="rounded-xl border bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <span className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${ring}`}>{icon}</span>
      </div>
      <p className="tabular mt-2 text-2xl font-extrabold tracking-tight">{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function Panel({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card shadow-card">
      <div className="flex items-center justify-between gap-3 border-b px-5 py-3">
        <h2 className="font-bold">{title}</h2>
        {action}
      </div>
      <div className="px-5 py-2">{children}</div>
    </section>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="py-6 text-center text-sm text-muted-foreground">{children}</p>;

function DashboardPage() {
  const { dashboard, branches } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = Route.useRouteContext();
  const branchSearch = compact<Search>({ branch: search.branch });

  return (
    <>
      <PageHeader
        title={`Welcome${me.name ? `, ${me.name.split(" ")[0]}` : ""}`}
        description="Today at a glance."
        actions={
          <>
            <BranchSelect branches={branches} value={search.branch} onChange={(branch) => void navigate({ to: ".", search: compact<Search>({ branch }), replace: true })} allowAll />
            <Button asChild>
              <Link to="/pos" search={branchSearch}>
                <ShoppingCart aria-hidden /> New sale
              </Link>
            </Button>
          </>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Today's sales"
          value={formatNaira(dashboard.today.total)}
          note={`${dashboard.today.saleCount} ${dashboard.today.saleCount === 1 ? "sale" : "sales"} · ${dashboard.today.itemsSold} items`}
          icon={<TrendingUp className="size-4.5" aria-hidden />}
        />
        <Stat label="Low stock" value={String(dashboard.lowStockCount)} note="At or below the reorder level" icon={<AlertTriangle className="size-4.5" aria-hidden />} {...(dashboard.lowStockCount > 0 ? { tone: "warn" as const } : {})} />
        <Stat label="Expiring soon" value={String(dashboard.expiringCount)} note="Within the next 90 days" icon={<CalendarClock className="size-4.5" aria-hidden />} {...(dashboard.expiringCount > 0 ? { tone: "warn" as const } : {})} />
        <Stat label="Expired on shelf" value={String(dashboard.expiredCount)} note="Blocked from sale" icon={<PackageX className="size-4.5" aria-hidden />} {...(dashboard.expiredCount > 0 ? { tone: "bad" as const } : {})} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-3">
        <Panel
          title="Low stock"
          action={
            <Button asChild variant="link" size="sm" className="px-0">
              <Link to="/inventory" search={{ ...branchSearch, filter: "low" }}>
                View all
              </Link>
            </Button>
          }
        >
          {dashboard.lowStock.length === 0 ? (
            <Empty>Nothing is running low.</Empty>
          ) : (
            <ul className="divide-y">
              {dashboard.lowStock.map((row) => (
                <li key={`${row.productId}-${row.branchId}`} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{row.brandName}</p>
                    <p className="truncate text-xs text-muted-foreground">{row.branchName}</p>
                  </div>
                  <Pill tone={row.available === 0 ? "bad" : "warn"}>{row.available} left</Pill>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Expiry watch"
          action={
            <Button asChild variant="link" size="sm" className="px-0">
              <Link to="/inventory" search={{ ...branchSearch, filter: "expiring" }}>
                View all
              </Link>
            </Button>
          }
        >
          {dashboard.expiring.length === 0 ? (
            <Empty>No batch expires in the next 90 days.</Empty>
          ) : (
            <ul className="divide-y">
              {dashboard.expiring.map((batch) => (
                <li key={batch.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{batch.brandName}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {batch.branchName} · Batch {batch.batchNumber} · {batch.quantityRemaining} left
                    </p>
                  </div>
                  <Pill tone={batch.isExpired ? "bad" : "warn"}>{batch.isExpired ? "Expired" : formatDay(batch.expiryDate)}</Pill>
                </li>
              ))}
            </ul>
          )}
        </Panel>

        <Panel
          title="Recent sales"
          action={
            <Button asChild variant="link" size="sm" className="px-0">
              <Link to="/sales" search={branchSearch}>
                View all
              </Link>
            </Button>
          }
        >
          {dashboard.recentSales.length === 0 ? (
            <Empty>No sales recorded yet.</Empty>
          ) : (
            <ul className="divide-y">
              {dashboard.recentSales.map((sale) => (
                <li key={sale.id}>
                  <Link to="/sales/$saleId" params={{ saleId: sale.id }} className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 py-2.5 hover:text-primary">
                    <ReceiptText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs font-bold">{sale.reference}</p>
                      <p className="truncate text-xs text-muted-foreground">
                        {sale.branchName} · {formatDateTime(sale.createdAt)}
                      </p>
                    </div>
                    <span className="tabular text-sm font-bold">{formatNaira(sale.total)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Panel>
      </div>
    </>
  );
}
