import { createServerFn } from "@tanstack/react-start";
import { notFound } from "@tanstack/react-router";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe } from "./db.server";
import { addDays, lagosDayStart } from "./format";
import { checkoutSchema, cleanSearch } from "./schemas";
import type { PaymentMethod, Result } from "./types";

export const checkout = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => checkoutSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result<{ saleId: string }>> => {
    const { data: saleId, error } = await context.supabase.rpc("checkout_sale", {
      _branch_id: data.branchId,
      _payment_method: data.paymentMethod,
      _items: data.items.map((item) => ({ product_id: item.productId, quantity: item.quantity })),
      ...(data.customerName ? { _customer_name: data.customerName } : {}),
      ...(data.customerId ? { _customer_id: data.customerId } : {}),
      ...(data.paymentMethod === "cash" && data.amountTendered !== undefined
        ? { _amount_tendered: data.amountTendered }
        : {}),
    });
    if (error) return { ok: false, error: describe(error) };
    if (!saleId) return { ok: false, error: "The sale could not be saved. Please try again." };
    return { ok: true, saleId };
  });

export type SaleSummary = {
  id: string;
  reference: string;
  branchName: string;
  cashierName: string;
  customerName: string | null;
  paymentMethod: PaymentMethod;
  total: number;
  itemCount: number;
  createdAt: string;
};

const SALES_PAGE = 100;

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const salesListSchema = z.object({
  branchId: z.string().uuid().optional(),
  customerId: z.string().uuid().optional(),
  q: z.string().max(80).optional(),
  from: day.optional(),
  to: day.optional(),
});

export const listSales = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => salesListSchema.parse(input ?? {}))
  .handler(
    async ({
      data,
      context,
    }): Promise<{ sales: SaleSummary[]; hasMore: boolean; total: number; saleCount: number }> => {
      const db = context.supabase;
      const from = data.from ? lagosDayStart(data.from) : "2000-01-01T00:00:00Z";
      const to = data.to ? lagosDayStart(addDays(data.to, 1)) : "2999-01-01T00:00:00Z";
      const q = cleanSearch(data.q);

      let query = db
        .from("sales")
        .select("id, reference, cashier_name, customer_name, payment_method, total, item_count, created_at, branch:branches(name)")
        .gte("created_at", from)
        .lt("created_at", to)
        .order("created_at", { ascending: false })
        .limit(SALES_PAGE + 1);
      if (data.branchId) query = query.eq("branch_id", data.branchId);
      if (data.customerId) query = query.eq("customer_id", data.customerId);
      if (q) query = query.or(`reference.ilike.%${q}%,customer_name.ilike.%${q}%`);

      const [rows, summary] = await Promise.all([
        query,
        db.rpc("sales_summary", { _from: from, _to: to, ...(data.branchId ? { _branch_id: data.branchId } : {}) }),
      ]);
      if (rows.error) throw new Error(describe(rows.error));
      if (summary.error) throw new Error(describe(summary.error));

      const all = rows.data ?? [];
      return {
        hasMore: all.length > SALES_PAGE,
        total: Number(summary.data?.[0]?.total ?? 0),
        saleCount: summary.data?.[0]?.sale_count ?? 0,
        sales: all.slice(0, SALES_PAGE).map((row) => ({
          id: row.id,
          reference: row.reference,
          branchName: row.branch?.name ?? "",
          cashierName: row.cashier_name,
          customerName: row.customer_name,
          paymentMethod: row.payment_method,
          total: Number(row.total),
          itemCount: row.item_count,
          createdAt: row.created_at,
        })),
      };
    },
  );

export type SaleDetail = {
  id: string;
  reference: string;
  createdAt: string;
  cashierName: string;
  customerName: string | null;
  paymentMethod: PaymentMethod;
  total: number;
  amountTendered: number | null;
  itemCount: number;
  branch: { name: string; code: string; address: string; phone: string };
  items: {
    id: string;
    brandName: string;
    genericName: string;
    packSize: string;
    sku: string;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
    batches: { batchNumber: string; expiryDate: string; quantity: number }[];
  }[];
};

export const getSale = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<SaleDetail> => {
    const { data: row, error } = await context.supabase
      .from("sales")
      .select(
        "id, reference, created_at, cashier_name, customer_name, payment_method, total, amount_tendered, item_count, branch:branches(name, code, address, phone), items:sale_items(id, brand_name, generic_name, pack_size, sku, unit_price, quantity, line_total, batches:sale_item_batches(batch_number, expiry_date, quantity))",
      )
      .eq("id", data.id)
      .maybeSingle();
    if (error) throw new Error(describe(error));
    if (!row) throw notFound();
    return {
      id: row.id,
      reference: row.reference,
      createdAt: row.created_at,
      cashierName: row.cashier_name,
      customerName: row.customer_name,
      paymentMethod: row.payment_method,
      total: Number(row.total),
      amountTendered: row.amount_tendered === null ? null : Number(row.amount_tendered),
      itemCount: row.item_count,
      branch: {
        name: row.branch?.name ?? "",
        code: row.branch?.code ?? "",
        address: row.branch?.address ?? "",
        phone: row.branch?.phone ?? "",
      },
      items: (row.items ?? [])
        .map((item) => ({
          id: item.id,
          brandName: item.brand_name,
          genericName: item.generic_name,
          packSize: item.pack_size,
          sku: item.sku,
          unitPrice: Number(item.unit_price),
          quantity: item.quantity,
          lineTotal: Number(item.line_total),
          batches: (item.batches ?? []).map((batch) => ({
            batchNumber: batch.batch_number,
            expiryDate: batch.expiry_date,
            quantity: batch.quantity,
          })),
        }))
        .sort((a, b) => a.brandName.localeCompare(b.brandName)),
    };
  });
