import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Takings } from "./closing";
import { describe, getRoles, staffName } from "./db.server";
import { todayInLagos } from "./format";
import { closingSchema } from "./schemas";
import { canManageStock, isAdmin, type Result } from "./types";

export type Closing = {
  id: string;
  branchName: string;
  date: string;
  expected: Takings;
  counted: Takings;
  saleCount: number;
  notes: string;
  closedByName: string;
  createdAt: string;
};

export type ClosingDay = { date: string; expected: Takings; saleCount: number; closing: Closing | null };

const COLUMNS =
  "id, closing_date, expected_cash, expected_card, expected_transfer, counted_cash, counted_card, counted_transfer, sale_count, notes, closed_by_name, created_at, branch:branches(name)";

type Row = {
  id: string;
  closing_date: string;
  expected_cash: number;
  expected_card: number;
  expected_transfer: number;
  counted_cash: number;
  counted_card: number;
  counted_transfer: number;
  sale_count: number;
  notes: string;
  closed_by_name: string;
  created_at: string;
  branch: { name: string } | null;
};

function toClosing(row: Row): Closing {
  return {
    id: row.id,
    branchName: row.branch?.name ?? "",
    date: row.closing_date,
    expected: { cash: Number(row.expected_cash), card: Number(row.expected_card), bankTransfer: Number(row.expected_transfer) },
    counted: { cash: Number(row.counted_cash), card: Number(row.counted_card), bankTransfer: Number(row.counted_transfer) },
    saleCount: row.sale_count,
    notes: row.notes,
    closedByName: row.closed_by_name,
    createdAt: row.created_at,
  };
}

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const amount = z.coerce.number();
const takingsShape = z.object({ cash: amount, card: amount, bank_transfer: amount, sale_count: amount });

/** What the recorded sales say a branch took on a day, and the closing for that day if it was already done. */
export const getClosingDay = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ branchId: z.string().uuid(), date: day.optional() }).parse(input))
  .handler(async ({ data, context }): Promise<ClosingDay> => {
    const today = todayInLagos();
    const date = data.date && data.date <= today ? data.date : today;
    const [takings, existing] = await Promise.all([
      context.supabase.rpc("day_takings", { _branch_id: data.branchId, _day: date }),
      context.supabase.from("daily_closings").select(COLUMNS).eq("branch_id", data.branchId).eq("closing_date", date).maybeSingle(),
    ]);
    if (takings.error) throw new Error(describe(takings.error));
    if (existing.error) throw new Error(describe(existing.error));
    const sums = takingsShape.parse(takings.data);
    return {
      date,
      expected: { cash: sums.cash, card: sums.card, bankTransfer: sums.bank_transfer },
      saleCount: sums.sale_count,
      closing: existing.data ? toClosing(existing.data) : null,
    };
  });

export const listClosings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ branchId: z.string().uuid().optional() }).parse(input ?? {}))
  .handler(async ({ data, context }): Promise<Closing[]> => {
    let query = context.supabase.from("daily_closings").select(COLUMNS).order("closing_date", { ascending: false }).order("created_at", { ascending: false }).limit(60);
    if (data.branchId) query = query.eq("branch_id", data.branchId);
    const { data: rows, error } = await query;
    if (error) throw new Error(describe(error));
    return (rows ?? []).map(toClosing);
  });

export const closeDay = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => closingSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!canManageStock(roles)) return { ok: false, error: "Only a manager or administrator can close the day." };
    if (data.date > todayInLagos()) return { ok: false, error: "A day that has not come yet cannot be closed." };

    // The database fills in the expected figures from the recorded sales.
    const { error } = await context.supabase.from("daily_closings").insert({
      branch_id: data.branchId,
      closing_date: data.date,
      counted_cash: data.countedCash,
      counted_card: data.countedCard,
      counted_transfer: data.countedTransfer,
      notes: data.notes,
      closed_by: context.userId,
      closed_by_name: await staffName(context.supabase, context.userId),
    });
    if (error) return { ok: false, error: describe(error, "This day has already been closed for this branch.") };
    return { ok: true };
  });

export const deleteClosing = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!isAdmin(roles)) return { ok: false, error: "Only an administrator can reopen a closed day." };
    const { data: rows, error } = await context.supabase.from("daily_closings").delete().eq("id", data.id).select("id");
    if (error) return { ok: false, error: describe(error) };
    if (!rows?.length) return { ok: false, error: "That closing could not be found." };
    return { ok: true };
  });
