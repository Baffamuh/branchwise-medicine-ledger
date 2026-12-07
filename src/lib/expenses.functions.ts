import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe, getRoles, staffName } from "./db.server";
import { todayInLagos } from "./format";
import { resolveRange } from "./reports";
import { expenseSchema } from "./schemas";
import { canManageStock, isAdmin, type Result } from "./types";

export type Expense = {
  id: string;
  branchName: string;
  category: string;
  description: string;
  amount: number;
  expenseDate: string;
  recordedByName: string;
};

export type ExpenseList = {
  from: string;
  to: string;
  total: number;
  count: number;
  byCategory: { category: string; amount: number; count: number }[];
  expenses: Expense[];
  hasMore: boolean;
};

const EXPENSE_PAGE = 200;
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.coerce.number();
const summaryShape = z.object({
  total: amount,
  count: amount,
  by_category: z.array(z.object({ category: z.string(), amount, count: amount })),
});

/** Expenses of a period. The database shows an administrator everything and a manager only what they recorded. */
export const listExpenses = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ branchId: z.string().uuid().optional(), from: day.optional(), to: day.optional() }).parse(input ?? {}))
  .handler(async ({ data, context }): Promise<ExpenseList> => {
    const range = resolveRange(data.from, data.to, todayInLagos());
    let query = context.supabase
      .from("expenses")
      .select("id, category, description, amount, expense_date, recorded_by_name, branch:branches(name)")
      .gte("expense_date", range.from)
      .lte("expense_date", range.to)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .limit(EXPENSE_PAGE + 1);
    if (data.branchId) query = query.eq("branch_id", data.branchId);

    const [rows, summary] = await Promise.all([
      query,
      context.supabase.rpc("expense_summary", { _from: range.from, _to: range.to, ...(data.branchId ? { _branch_id: data.branchId } : {}) }),
    ]);
    if (rows.error) throw new Error(describe(rows.error));
    if (summary.error) throw new Error(describe(summary.error));
    const totals = summaryShape.parse(summary.data);
    const all = rows.data ?? [];
    return {
      from: range.from,
      to: range.to,
      total: totals.total,
      count: totals.count,
      byCategory: totals.by_category,
      hasMore: all.length > EXPENSE_PAGE,
      expenses: all.slice(0, EXPENSE_PAGE).map((row) => ({
        id: row.id,
        branchName: row.branch?.name ?? "",
        category: row.category,
        description: row.description,
        amount: Number(row.amount),
        expenseDate: row.expense_date,
        recordedByName: row.recorded_by_name,
      })),
    };
  });

export const addExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => expenseSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!canManageStock(roles)) return { ok: false, error: "Only a manager or administrator can record expenses." };
    if (data.expenseDate > todayInLagos()) return { ok: false, error: "An expense cannot be dated in the future." };

    const { error } = await context.supabase.from("expenses").insert({
      branch_id: data.branchId,
      category: data.category,
      description: data.description,
      amount: data.amount,
      expense_date: data.expenseDate,
      recorded_by: context.userId,
      recorded_by_name: await staffName(context.supabase, context.userId),
    });
    if (error) return { ok: false, error: describe(error) };
    return { ok: true };
  });

export const deleteExpense = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!isAdmin(roles)) return { ok: false, error: "Only an administrator can delete an expense." };
    const { data: rows, error } = await context.supabase.from("expenses").delete().eq("id", data.id).select("id");
    if (error) return { ok: false, error: describe(error) };
    if (!rows?.length) return { ok: false, error: "That expense could not be found." };
    return { ok: true };
  });
