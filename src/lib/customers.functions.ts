import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe, getRoles } from "./db.server";
import { cleanSearch, customerSchema } from "./schemas";
import { canManageStock, type Result } from "./types";

export type Customer = {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  saleCount: number;
  totalSpent: number;
  lastSaleAt: string | null;
};

const CUSTOMER_PAGE = 200;

export const listCustomers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) =>
    z.object({ q: z.string().max(80).optional(), limit: z.number().int().min(1).max(CUSTOMER_PAGE).optional() }).parse(input ?? {}),
  )
  .handler(async ({ data, context }): Promise<{ customers: Customer[]; hasMore: boolean }> => {
    const limit = data.limit ?? CUSTOMER_PAGE;
    let query = context.supabase
      .from("customer_overview")
      .select("id, name, phone, address, notes, sale_count, total_spent, last_sale_at")
      .order("name")
      .limit(limit + 1);
    const q = cleanSearch(data.q);
    if (q) query = query.or(`name.ilike.%${q}%,phone.ilike.%${q}%`);
    const { data: rows, error } = await query;
    if (error) throw new Error(describe(error));
    const all = rows ?? [];
    return {
      hasMore: all.length > limit,
      customers: all.slice(0, limit).map((row) => ({
        id: row.id ?? "",
        name: row.name ?? "",
        phone: row.phone ?? "",
        address: row.address ?? "",
        notes: row.notes ?? "",
        saleCount: row.sale_count ?? 0,
        totalSpent: Number(row.total_spent ?? 0),
        lastSaleAt: row.last_sale_at,
      })),
    };
  });

export const saveCustomer = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => customerSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result<{ id: string; name: string; phone: string }>> => {
    const values = { name: data.name, phone: data.phone, address: data.address, notes: data.notes };
    const duplicate = "A customer with that phone number is already saved.";
    if (data.id) {
      const roles = await getRoles(context.supabase, context.userId);
      if (!canManageStock(roles)) return { ok: false, error: "Only a manager or administrator can edit a customer." };
      const { data: rows, error } = await context.supabase.from("customers").update(values).eq("id", data.id).select("id");
      if (error) return { ok: false, error: describe(error, duplicate) };
      if (!rows?.length) return { ok: false, error: "That customer could not be found." };
      return { ok: true, id: data.id, name: data.name, phone: data.phone };
    }
    const { data: row, error } = await context.supabase
      .from("customers")
      .insert({ ...values, created_by: context.userId })
      .select("id")
      .single();
    if (error) return { ok: false, error: describe(error, duplicate) };
    return { ok: true, id: row.id, name: data.name, phone: data.phone };
  });
