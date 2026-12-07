import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe } from "./db.server";
import { addDays, lagosDayStart, todayInLagos } from "./format";
import { resolveRange, type Report } from "./reports";

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const reportInput = z.object({
  branchId: z.string().uuid().optional(),
  from: day.optional(),
  to: day.optional(),
});

const amount = z.coerce.number();
const group = z.object({ name: z.string(), revenue: amount, cost: amount, sale_count: amount });
const reportShape = z.object({
  totals: z.object({ revenue: amount, cost: amount, sale_count: amount, items_sold: amount }),
  by_day: z.array(z.object({ day: z.string(), revenue: amount, cost: amount, sale_count: amount })),
  by_branch: z.array(group),
  by_cashier: z.array(group),
  by_payment: z.array(z.object({ method: z.enum(["cash", "card", "bank_transfer"]), revenue: amount, sale_count: amount })),
  top_products: z.array(z.object({ name: z.string(), sku: z.string(), quantity: amount, revenue: amount, cost: amount })),
});

const expenseShape = z.object({
  total: amount,
  by_category: z.array(z.object({ category: z.string(), amount, count: amount })),
});

/** Revenue, cost and profit for a period. The database refuses anyone who is not an administrator. */
export const getReport = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => reportInput.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<Report> => {
    const range = resolveRange(data.from, data.to, todayInLagos());
    const branch = data.branchId ? { _branch_id: data.branchId } : {};
    const [{ data: raw, error }, spent] = await Promise.all([
      context.supabase.rpc("owner_report", {
        _from: lagosDayStart(range.from),
        _to: lagosDayStart(addDays(range.to, 1)),
        ...branch,
      }),
      context.supabase.rpc("expense_summary", { _from: range.from, _to: range.to, ...branch }),
    ]);
    if (error) throw new Error(describe(error));
    if (spent.error) throw new Error(describe(spent.error));
    const expenses = expenseShape.parse(spent.data);

    const report = reportShape.parse(raw);
    const rows = (list: z.infer<typeof group>[]) =>
      list.map((row) => ({ name: row.name || "Unknown", revenue: row.revenue, cost: row.cost, saleCount: row.sale_count }));
    return {
      from: range.from,
      to: range.to,
      totals: {
        revenue: report.totals.revenue,
        cost: report.totals.cost,
        saleCount: report.totals.sale_count,
        itemsSold: report.totals.items_sold,
      },
      byDay: report.by_day.map((row) => ({ day: row.day, revenue: row.revenue, cost: row.cost, saleCount: row.sale_count })),
      byBranch: rows(report.by_branch),
      byCashier: rows(report.by_cashier),
      byPayment: report.by_payment.map((row) => ({ method: row.method, revenue: row.revenue, saleCount: row.sale_count })),
      topProducts: report.top_products,
      expenses: { total: expenses.total, byCategory: expenses.by_category },
    };
  });
