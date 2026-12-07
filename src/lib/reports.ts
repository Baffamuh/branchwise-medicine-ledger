import { addDays, formatDay } from "./format";
import { PAYMENT_LABELS, type PaymentMethod } from "./types";

export type ReportRow = { name: string; revenue: number; cost: number; saleCount: number };

export type Report = {
  from: string;
  to: string;
  totals: { revenue: number; cost: number; saleCount: number; itemsSold: number };
  byDay: { day: string; revenue: number; cost: number; saleCount: number }[];
  byBranch: ReportRow[];
  byCashier: ReportRow[];
  byPayment: { method: PaymentMethod; revenue: number; saleCount: number }[];
  topProducts: { name: string; sku: string; quantity: number; revenue: number; cost: number }[];
  expenses: { total: number; byCategory: { category: string; amount: number; count: number }[] };
};

/** The longest period one report may cover. */
export const MAX_REPORT_DAYS = 366;
/** Longer periods are charted month by month instead of day by day. */
const DAILY_CHART_DAYS = 62;

const round2 = (value: number) => Math.round(value * 100) / 100;

/** Gross profit: what the sales brought in minus what the stock sold cost to buy. */
export function profitOf(revenue: number, cost: number): number {
  return round2(revenue - cost);
}

/** Net profit: gross profit minus the running expenses (rent, salaries, fuel and so on) of the period. */
export function netProfitOf(revenue: number, cost: number, expenses: number): number {
  return round2(revenue - cost - expenses);
}

/** Profit as a share of revenue, to one decimal place; null when nothing was sold. */
export function marginPercent(revenue: number, cost: number): number | null {
  if (revenue <= 0) return null;
  return Math.round(((revenue - cost) / revenue) * 1000) / 10;
}

function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** The period a report covers: this month so far unless dates are chosen, never in the future, never over a year. */
export function resolveRange(from: string | undefined, to: string | undefined, today: string): { from: string; to: string } {
  const end = to && to <= today ? to : today;
  let start = from ?? `${end.slice(0, 7)}-01`;
  if (start > end) start = end;
  if (daysBetween(start, end) >= MAX_REPORT_DAYS) start = addDays(end, -(MAX_REPORT_DAYS - 1));
  return { from: start, to: end };
}

export type SeriesPoint = { key: string; label: string; revenue: number; profit: number; saleCount: number };

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** One point per day of the period (days without sales count as zero), or one per month for long periods. */
export function seriesOf(byDay: Report["byDay"], from: string, to: string): { unit: "day" | "month"; points: SeriesPoint[] } {
  const sold = new Map(byDay.map((row) => [row.day, row]));
  const monthly = daysBetween(from, to) >= DAILY_CHART_DAYS;
  const points = new Map<string, SeriesPoint>();

  for (let day = from; day <= to; day = addDays(day, 1)) {
    const key = monthly ? day.slice(0, 7) : day;
    let point = points.get(key);
    if (!point) {
      const label = monthly ? `${MONTHS[Number(day.slice(5, 7)) - 1] ?? ""} ${day.slice(0, 4)}` : formatDay(day);
      point = { key, label, revenue: 0, profit: 0, saleCount: 0 };
      points.set(key, point);
    }
    const row = sold.get(day);
    if (row) {
      point.revenue = round2(point.revenue + row.revenue);
      point.profit = round2(point.profit + row.revenue - row.cost);
      point.saleCount += row.saleCount;
    }
  }
  return { unit: monthly ? "month" : "day", points: [...points.values()] };
}

function cell(value: string | number): string {
  if (typeof value === "number") return Number.isInteger(value) ? String(value) : value.toFixed(2);
  // A leading =, +, - or @ would run as a formula when the file is opened in a spreadsheet.
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return /[",\n\r]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

const line = (...values: (string | number)[]) => values.map(cell).join(",");
const percent = (revenue: number, cost: number) => {
  const margin = marginPercent(revenue, cost);
  return margin === null ? "" : margin;
};

/** The whole report as a spreadsheet file (CSV), amounts in naira. */
export function reportCsv(report: Report, branchName: string): string {
  const { totals } = report;
  const rows: string[] = [
    line("U.A.S RAHAMAH PHARMACEUTICALS - Sales report"),
    line("Period", `${report.from} to ${report.to}`),
    line("Branch", branchName),
    "",
    line("Summary"),
    line("Revenue (NGN)", totals.revenue),
    line("Cost of stock sold (NGN)", totals.cost),
    line("Gross profit (NGN)", profitOf(totals.revenue, totals.cost)),
    line("Profit margin (%)", percent(totals.revenue, totals.cost)),
    line("Expenses (NGN)", report.expenses.total),
    line("Net profit (NGN)", netProfitOf(totals.revenue, totals.cost, report.expenses.total)),
    line("Number of sales", totals.saleCount),
    line("Items sold", totals.itemsSold),
    "",
    line("Sales by day"),
    line("Date", "Sales", "Revenue (NGN)", "Cost (NGN)", "Profit (NGN)"),
    ...report.byDay.map((row) => line(row.day, row.saleCount, row.revenue, row.cost, profitOf(row.revenue, row.cost))),
    "",
    line("Sales by branch"),
    line("Branch", "Sales", "Revenue (NGN)", "Cost (NGN)", "Profit (NGN)", "Margin (%)"),
    ...report.byBranch.map((row) =>
      line(row.name, row.saleCount, row.revenue, row.cost, profitOf(row.revenue, row.cost), percent(row.revenue, row.cost)),
    ),
    "",
    line("Sales by staff member"),
    line("Staff member", "Sales", "Revenue (NGN)", "Cost (NGN)", "Profit (NGN)"),
    ...report.byCashier.map((row) => line(row.name, row.saleCount, row.revenue, row.cost, profitOf(row.revenue, row.cost))),
    "",
    line("Payment methods"),
    line("Method", "Sales", "Revenue (NGN)"),
    ...report.byPayment.map((row) => line(PAYMENT_LABELS[row.method], row.saleCount, row.revenue)),
    "",
    line("Best-selling products"),
    line("Product", "SKU", "Packs sold", "Revenue (NGN)", "Cost (NGN)", "Profit (NGN)", "Margin (%)"),
    ...report.topProducts.map((row) =>
      line(row.name, row.sku, row.quantity, row.revenue, row.cost, profitOf(row.revenue, row.cost), percent(row.revenue, row.cost)),
    ),
    "",
    line("Expenses by category"),
    line("Category", "Entries", "Amount (NGN)"),
    ...report.expenses.byCategory.map((row) => line(row.category, row.count, row.amount)),
  ];
  return rows.join("\r\n");
}
