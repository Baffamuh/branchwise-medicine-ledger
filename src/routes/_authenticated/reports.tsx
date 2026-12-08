import type { ReactNode } from "react";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { BarChart3, Coins, Download, ReceiptText, TrendingUp, Wallet } from "lucide-react";
import { toast } from "sonner";

import { BranchSelect } from "@/components/branch-select";
import { DatePicker } from "@/components/date-picker";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listBranches } from "@/lib/branches.functions";
import { deliverFile } from "@/lib/download";
import { addDays, formatDay, formatNaira, todayInLagos } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { marginPercent, netProfitOf, profitOf, reportCsv, resolveRange, seriesOf, type ReportRow } from "@/lib/reports";
import { getReport } from "@/lib/reports.functions";
import { compact, readDay, readUuid } from "@/lib/search";
import { PAYMENT_LABELS, isAdmin } from "@/lib/types";

type Search = { branch?: string; from?: string; to?: string };

export const Route = createFileRoute("/_authenticated/reports")({
  validateSearch: (search: Record<string, unknown>): Search =>
    compact<Search>({ branch: readUuid(search, "branch"), from: readDay(search, "from"), to: readDay(search, "to") }),
  loaderDeps: ({ search }) => ({ branch: search.branch, from: search.from, to: search.to }),
  beforeLoad: ({ context }) => {
    if (!isAdmin(context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: async ({ deps }) => {
    const [report, branches] = await Promise.all([
      getReport({
        data: {
          ...(deps.branch ? { branchId: deps.branch } : {}),
          ...(deps.from ? { from: deps.from } : {}),
          ...(deps.to ? { to: deps.to } : {}),
        },
      }),
      listBranches(),
    ]);
    return { report, branches };
  },
  head: () => pageHead("Reports", "Revenue, cost and profit by branch, staff member and product."),
  component: ReportsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Stat({ label, value, note, icon, tone }: { label: string; value: string; note: string; icon: ReactNode; tone?: "bad" }) {
  return (
    <div className="rounded-xl border bg-card p-5 shadow-card">
      <div className="flex items-start justify-between gap-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">{label}</p>
        <span
          className={`flex size-9 shrink-0 items-center justify-center rounded-lg ${tone === "bad" ? "bg-destructive/10 text-destructive" : "bg-secondary text-primary"}`}
        >
          {icon}
        </span>
      </div>
      <p className={`tabular mt-2 text-2xl font-extrabold tracking-tight ${tone === "bad" ? "text-destructive" : ""}`}>{value}</p>
      <p className="mt-1 text-xs text-muted-foreground">{note}</p>
    </div>
  );
}

function Panel({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="rounded-xl border bg-card shadow-card">
      <h2 className="border-b px-5 py-3 font-bold">{title}</h2>
      <div className="overflow-x-auto">{children}</div>
    </section>
  );
}

function Margin({ revenue, cost }: { revenue: number; cost: number }) {
  const margin = marginPercent(revenue, cost);
  if (margin === null) return <span className="text-muted-foreground">—</span>;
  return <Pill tone={margin < 0 ? "bad" : "ok"}>{margin}%</Pill>;
}

function GroupTable({ first, rows }: { first: string; rows: ReportRow[] }) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{first}</TableHead>
          <TableHead className="text-right">Sales</TableHead>
          <TableHead className="text-right">Revenue</TableHead>
          <TableHead className="text-right">Profit</TableHead>
          <TableHead className="text-right">Margin</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row) => (
          <TableRow key={row.name}>
            <TableCell className="font-semibold">{row.name}</TableCell>
            <TableCell className="tabular text-right">{row.saleCount}</TableCell>
            <TableCell className="tabular text-right whitespace-nowrap">{formatNaira(row.revenue)}</TableCell>
            <TableCell className="tabular text-right font-bold whitespace-nowrap">{formatNaira(profitOf(row.revenue, row.cost))}</TableCell>
            <TableCell className="text-right">
              <Margin revenue={row.revenue} cost={row.cost} />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function ReportsPage() {
  const { report, branches } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const today = todayInLagos();

  const update = (patch: { [K in keyof Search]?: string | undefined }) =>
    void navigate({ to: ".", search: (prev) => compact<Search>({ ...prev, ...patch }), replace: true });

  const { totals } = report;
  const profit = profitOf(totals.revenue, totals.cost);
  const margin = marginPercent(totals.revenue, totals.cost);
  const netProfit = netProfitOf(totals.revenue, totals.cost, report.expenses.total);
  const { unit, points } = seriesOf(report.byDay, report.from, report.to);
  const peak = Math.max(...points.map((point) => point.revenue), 0);
  const branchName = branches.find((branch) => branch.id === search.branch)?.name ?? "All branches";
  const period = report.from === report.to ? formatDay(report.from) : `${formatDay(report.from)} – ${formatDay(report.to)}`;

  const presets = [
    { label: "Today", ...resolveRange(today, today, today) },
    { label: "Last 7 days", ...resolveRange(addDays(today, -6), today, today) },
    { label: "This month", ...resolveRange(undefined, undefined, today) },
    { label: "Last 30 days", ...resolveRange(addDays(today, -29), today, today) },
    { label: "Last 12 months", ...resolveRange(addDays(today, -364), today, today) },
  ];

  const download = () => {
    const blob = new Blob([`\uFEFF${reportCsv(report, branchName)}`], { type: "text/csv;charset=utf-8" });
    deliverFile(blob, `uas-rahamah-report-${report.from}-to-${report.to}.csv`).catch(() =>
      toast.error("The report could not be downloaded. Please try again."),
    );
  };

  return (
    <>
      <PageHeader
        title="Reports"
        description={`${period} · ${branchName}`}
        actions={
          <Button onClick={download} disabled={totals.saleCount === 0 && report.expenses.total === 0}>
            <Download aria-hidden /> Download spreadsheet
          </Button>
        }
      />

      <div className="mb-3 flex flex-wrap gap-2" role="group" aria-label="Period">
        {presets.map((preset) => {
          const active = preset.from === report.from && preset.to === report.to;
          return (
            <Button
              key={preset.label}
              size="sm"
              variant={active ? "default" : "outline"}
              aria-pressed={active}
              className={active ? "" : "bg-card"}
              onClick={() => update({ from: preset.from, to: preset.to })}
            >
              {preset.label}
            </Button>
          );
        })}
      </div>

      <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:max-w-3xl">
        <BranchSelect branches={branches} value={search.branch} onChange={(branch) => update({ branch })} allowAll className="h-10 w-full bg-card" />
        <DatePicker value={report.from} onChange={(from) => update({ from })} placeholder="From date" maxDay={report.to} />
        <DatePicker value={report.to} onChange={(to) => update({ to })} placeholder="To date" minDay={report.from} maxDay={today} />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Stat label="Revenue" value={formatNaira(totals.revenue)} note={`${totals.itemsSold} items sold`} icon={<TrendingUp className="size-4.5" aria-hidden />} />
        <Stat label="Cost of stock sold" value={formatNaira(totals.cost)} note="What the stock sold cost to buy" icon={<Wallet className="size-4.5" aria-hidden />} />
        <Stat
          label="Gross profit"
          value={formatNaira(profit)}
          note={margin === null ? "No sales in this period" : `${margin}% margin`}
          icon={<Coins className="size-4.5" aria-hidden />}
          {...(profit < 0 ? { tone: "bad" as const } : {})}
        />
        <Stat
          label="Sales"
          value={String(totals.saleCount)}
          note={totals.saleCount > 0 ? `${formatNaira(totals.revenue / totals.saleCount)} average sale` : "No sales in this period"}
          icon={<ReceiptText className="size-4.5" aria-hidden />}
        />
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        <Stat
          label="Running expenses"
          value={formatNaira(report.expenses.total)}
          note={
            report.expenses.byCategory.length === 0
              ? "No expenses recorded in this period"
              : report.expenses.byCategory.map((row) => `${row.category} ${formatNaira(row.amount)}`).join(" · ")
          }
          icon={<Wallet className="size-4.5" aria-hidden />}
        />
        <Stat
          label="Net profit"
          value={formatNaira(netProfit)}
          note="Gross profit minus running expenses"
          icon={<Coins className="size-4.5" aria-hidden />}
          {...(netProfit < 0 ? { tone: "bad" as const } : {})}
        />
      </div>

      {totals.saleCount === 0 ? (
        <div className="mt-6">
          <EmptyState icon={<BarChart3 className="size-9" aria-hidden />} title="No sales in this period">
            Choose another period or branch. Figures appear here as soon as sales are recorded.
          </EmptyState>
        </div>
      ) : (
        <>
          <section className="mt-6 rounded-xl border bg-card p-5 shadow-card">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-bold">Revenue by {unit}</h2>
              <p className="tabular text-xs text-muted-foreground">Highest: {formatNaira(peak)}</p>
            </div>
            <ul className="mt-4 flex h-48 items-end gap-px sm:gap-1" aria-label={`Revenue by ${unit}`}>
              {points.map((point) => (
                <li
                  key={point.key}
                  className="group relative flex h-full min-w-0 flex-1 items-end"
                  title={`${point.label}: ${formatNaira(point.revenue)} revenue, ${formatNaira(point.profit)} profit, ${point.saleCount} ${point.saleCount === 1 ? "sale" : "sales"}`}
                >
                  <span className="sr-only">
                    {point.label}: {formatNaira(point.revenue)}
                  </span>
                  <span
                    aria-hidden
                    className="w-full rounded-t-sm bg-primary/85 transition-colors group-hover:bg-primary"
                    style={{ height: point.revenue > 0 && peak > 0 ? `${Math.max((point.revenue / peak) * 100, 2)}%` : "1px" }}
                  />
                </li>
              ))}
            </ul>
            <div className="mt-2 flex justify-between text-xs text-muted-foreground">
              <span>{points[0]?.label}</span>
              {points.length > 1 ? <span>{points[points.length - 1]?.label}</span> : null}
            </div>
          </section>

          <div className="mt-6 grid gap-6 xl:grid-cols-2">
            <Panel title="By branch">
              <GroupTable first="Branch" rows={report.byBranch} />
            </Panel>
            <Panel title="By staff member">
              <GroupTable first="Served by" rows={report.byCashier} />
            </Panel>
          </div>

          <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
            <Panel title="Payment methods">
              <ul className="divide-y px-5">
                {report.byPayment.map((row) => {
                  const share = totals.revenue > 0 ? Math.round((row.revenue / totals.revenue) * 100) : 0;
                  return (
                    <li key={row.method} className="py-3">
                      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-3">
                        <p className="truncate text-sm font-semibold">{PAYMENT_LABELS[row.method]}</p>
                        <p className="tabular text-sm font-bold">{formatNaira(row.revenue)}</p>
                      </div>
                      <div className="mt-2 h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
                        <div className="h-full rounded-full bg-primary" style={{ width: `${share}%` }} />
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">
                        {share}% of revenue · {row.saleCount} {row.saleCount === 1 ? "sale" : "sales"}
                      </p>
                    </li>
                  );
                })}
              </ul>
            </Panel>

            <Panel title="Best-selling products">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Product</TableHead>
                    <TableHead className="text-right">Packs</TableHead>
                    <TableHead className="text-right">Revenue</TableHead>
                    <TableHead className="text-right">Profit</TableHead>
                    <TableHead className="text-right">Margin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {report.topProducts.map((row) => (
                    <TableRow key={row.sku}>
                      <TableCell>
                        <p className="font-semibold">{row.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">{row.sku}</p>
                      </TableCell>
                      <TableCell className="tabular text-right">{row.quantity}</TableCell>
                      <TableCell className="tabular text-right whitespace-nowrap">{formatNaira(row.revenue)}</TableCell>
                      <TableCell className="tabular text-right font-bold whitespace-nowrap">{formatNaira(profitOf(row.revenue, row.cost))}</TableCell>
                      <TableCell className="text-right">
                        <Margin revenue={row.revenue} cost={row.cost} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </Panel>
          </div>
        </>
      )}
    </>
  );
}
