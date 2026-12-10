import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { normalizeCode } from "./barcode";
import { describe, getRoles } from "./db.server";
import { addDays, lagosDayStart, todayInLagos } from "./format";
import type { ProductOption } from "./products.functions";
import { cleanSearch, receiveStockSchema } from "./schemas";
import { canManageStock, type Result } from "./types";

export type StockRow = {
  productId: string;
  branchId: string;
  brandName: string;
  genericName: string;
  category: string;
  sku: string;
  packSize: string;
  sellingPrice: number;
  reorderThreshold: number;
  isActive: boolean;
  branchName: string;
  available: number;
  expired: number;
  nextExpiry: string | null;
  isLow: boolean;
  expiringSoon: boolean;
};

const STOCK_COLUMNS =
  "product_id, branch_id, brand_name, generic_name, category, sku, pack_size, selling_price, reorder_threshold, is_active, branch_name, available, expired, next_expiry, is_low, expiring_soon";

type StockRecord = {
  product_id: string | null;
  branch_id: string | null;
  brand_name: string | null;
  generic_name: string | null;
  category: string | null;
  sku: string | null;
  pack_size: string | null;
  selling_price: number | null;
  reorder_threshold: number | null;
  is_active: boolean | null;
  branch_name: string | null;
  available: number | null;
  expired: number | null;
  next_expiry: string | null;
  is_low: boolean | null;
  expiring_soon: boolean | null;
};

function toStockRow(row: StockRecord): StockRow {
  return {
    productId: row.product_id ?? "",
    branchId: row.branch_id ?? "",
    brandName: row.brand_name ?? "",
    genericName: row.generic_name ?? "",
    category: row.category ?? "",
    sku: row.sku ?? "",
    packSize: row.pack_size ?? "",
    sellingPrice: Number(row.selling_price ?? 0),
    reorderThreshold: row.reorder_threshold ?? 0,
    isActive: row.is_active ?? false,
    branchName: row.branch_name ?? "",
    available: row.available ?? 0,
    expired: row.expired ?? 0,
    nextExpiry: row.next_expiry,
    isLow: row.is_low ?? false,
    expiringSoon: row.expiring_soon ?? false,
  };
}

const STOCK_PAGE = 200;

const stockListSchema = z.object({
  branchId: z.string().uuid().optional(),
  q: z.string().max(80).optional(),
  filter: z.enum(["all", "low", "expiring", "expired"]).optional(),
  sellableOnly: z.boolean().optional(),
  limit: z.number().int().min(1).max(STOCK_PAGE).optional(),
});

export const listStock = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => stockListSchema.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<{ rows: StockRow[]; hasMore: boolean }> => {
    const limit = data.limit ?? STOCK_PAGE;
    let query = context.supabase
      .from("stock_overview")
      .select(STOCK_COLUMNS)
      .order("brand_name")
      .order("branch_name")
      .limit(limit + 1);

    if (data.branchId) query = query.eq("branch_id", data.branchId);
    const q = cleanSearch(data.q);
    if (q) query = query.or(`brand_name.ilike.%${q}%,generic_name.ilike.%${q}%,sku.ilike.%${q}%`);
    if (data.sellableOnly) query = query.eq("is_active", true);
    if (data.filter === "low") query = query.eq("is_low", true).eq("is_active", true);
    if (data.filter === "expiring") query = query.eq("expiring_soon", true);
    if (data.filter === "expired") query = query.gt("expired", 0);

    const { data: rows, error } = await query;
    if (error) throw new Error(describe(error));
    const all = rows ?? [];
    return { rows: all.slice(0, limit).map(toStockRow), hasMore: all.length > limit };
  });

export type CodeMatch = { product: ProductOption; stock: StockRow | null };

/** Finds the active product whose barcode or SKU is exactly the scanned code, with its stock at a branch. */
export const findByCode = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ code: z.string().max(80), branchId: z.string().uuid().optional() }).parse(input))
  .handler(async ({ data, context }): Promise<CodeMatch | null> => {
    const code = normalizeCode(data.code);
    if (!code) return null;
    const { data: rows, error } = await context.supabase
      .from("products")
      .select("id, brand_name, generic_name, sku, pack_size, barcode")
      .eq("is_active", true)
      .or(`barcode.eq."${code}",sku.eq."${code}"`)
      .limit(2);
    if (error) throw new Error(describe(error));
    const found = (rows ?? []).find((row) => row.barcode === code) ?? rows?.[0];
    if (!found) return null;
    const product = {
      id: found.id,
      brandName: found.brand_name,
      genericName: found.generic_name,
      sku: found.sku,
      packSize: found.pack_size,
    };
    if (!data.branchId) return { product, stock: null };

    const { data: stock, error: stockError } = await context.supabase
      .from("stock_overview")
      .select(STOCK_COLUMNS)
      .eq("product_id", found.id)
      .eq("branch_id", data.branchId)
      .maybeSingle();
    if (stockError) throw new Error(describe(stockError));
    return { product, stock: stock ? toStockRow(stock) : null };
  });

export type Batch = {
  id: string;
  batchNumber: string;
  quantityReceived: number;
  quantityRemaining: number;
  purchaseCost: number;
  expiryDate: string;
  receivedAt: string;
  receivedByName: string;
  supplierName: string | null;
  isExpired: boolean;
};

export const listBatches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ productId: z.string().uuid(), branchId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<Batch[]> => {
    const { data: rows, error } = await context.supabase
      .from("stock_batches")
      .select("id, batch_number, quantity_received, quantity_remaining, purchase_cost, expiry_date, received_at, received_by_name, supplier:suppliers(name)")
      .eq("product_id", data.productId)
      .eq("branch_id", data.branchId)
      .order("expiry_date")
      .order("received_at")
      .limit(500);
    if (error) throw new Error(describe(error));
    const today = todayInLagos();
    return (rows ?? []).map((row) => ({
      id: row.id,
      batchNumber: row.batch_number,
      quantityReceived: row.quantity_received,
      quantityRemaining: row.quantity_remaining,
      purchaseCost: Number(row.purchase_cost),
      expiryDate: row.expiry_date,
      receivedAt: row.received_at,
      receivedByName: row.received_by_name,
      supplierName: row.supplier?.name ?? null,
      isExpired: row.expiry_date <= today,
    }));
  });

export const receiveStock = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => receiveStockSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!canManageStock(roles)) return { ok: false, error: "Only a manager or administrator can receive stock." };
    if (data.expiryDate <= todayInLagos()) {
      return { ok: false, error: "This batch has already expired and cannot be received." };
    }

    const { data: profile } = await context.supabase
      .from("staff_profiles")
      .select("display_name, email")
      .eq("user_id", context.userId)
      .maybeSingle();

    const { error } = await context.supabase.from("stock_batches").insert({
      product_id: data.productId,
      branch_id: data.branchId,
      batch_number: data.batchNumber.toUpperCase(),
      quantity_received: data.quantity,
      quantity_remaining: data.quantity,
      purchase_cost: data.purchaseCost,
      expiry_date: data.expiryDate,
      received_by: context.userId,
      received_by_name: profile?.display_name?.trim() || profile?.email || "Staff",
      ...(data.supplierId ? { supplier_id: data.supplierId } : {}),
    });
    if (error) {
      return {
        ok: false,
        error: describe(error, "That batch number was already received for this product at this branch. Use a different batch number."),
      };
    }
    return { ok: true };
  });

export type ExpiringBatch = {
  id: string;
  brandName: string;
  branchName: string;
  batchNumber: string;
  expiryDate: string;
  quantityRemaining: number;
  isExpired: boolean;
};

export type Dashboard = {
  today: { total: number; saleCount: number; itemsSold: number };
  lowStockCount: number;
  expiringCount: number;
  expiredCount: number;
  productCount: number;
  lowStock: StockRow[];
  expiring: ExpiringBatch[];
  recentSales: { id: string; reference: string; total: number; branchName: string; createdAt: string; paymentMethod: string }[];
};

export const getDashboard = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ branchId: z.string().uuid().optional() }).parse(input ?? {}))
  .handler(async ({ data, context }): Promise<Dashboard> => {
    const db = context.supabase;
    const today = todayInLagos();
    const soon = addDays(today, 90);
    const branchId = data.branchId;

    const count = (filter: "low" | "expiring" | "expired") => {
      let query = db.from("stock_overview").select("product_id", { count: "exact", head: true });
      if (branchId) query = query.eq("branch_id", branchId);
      if (filter === "low") query = query.eq("is_low", true).eq("is_active", true);
      if (filter === "expiring") query = query.eq("expiring_soon", true);
      if (filter === "expired") query = query.gt("expired", 0);
      return query;
    };

    let lowQuery = db.from("stock_overview").select(STOCK_COLUMNS).eq("is_low", true).eq("is_active", true).order("available").limit(6);
    if (branchId) lowQuery = lowQuery.eq("branch_id", branchId);

    let expiringQuery = db
      .from("stock_batches")
      .select("id, batch_number, expiry_date, quantity_remaining, product:products(brand_name), branch:branches(name)")
      .gt("quantity_remaining", 0)
      .lte("expiry_date", soon)
      .order("expiry_date")
      .limit(6);
    if (branchId) expiringQuery = expiringQuery.eq("branch_id", branchId);

    let salesQuery = db
      .from("sales")
      .select("id, reference, total, payment_method, created_at, branch:branches(name)")
      .order("created_at", { ascending: false })
      .limit(6);
    if (branchId) salesQuery = salesQuery.eq("branch_id", branchId);

    const summaryArgs = {
      _from: lagosDayStart(today),
      _to: lagosDayStart(addDays(today, 1)),
      ...(branchId ? { _branch_id: branchId } : {}),
    };

    const [summary, low, expiring, expired, products, lowRows, expiringRows, sales] = await Promise.all([
      db.rpc("sales_summary", summaryArgs),
      count("low"),
      count("expiring"),
      count("expired"),
      db.from("products").select("id", { count: "exact", head: true }).eq("is_active", true),
      lowQuery,
      expiringQuery,
      salesQuery,
    ]);

    for (const result of [summary, low, expiring, expired, products, lowRows, expiringRows, sales]) {
      if (result.error) throw new Error(describe(result.error));
    }

    const totals = summary.data?.[0];
    return {
      today: {
        total: Number(totals?.total ?? 0),
        saleCount: totals?.sale_count ?? 0,
        itemsSold: totals?.items_sold ?? 0,
      },
      lowStockCount: low.count ?? 0,
      expiringCount: expiring.count ?? 0,
      expiredCount: expired.count ?? 0,
      productCount: products.count ?? 0,
      lowStock: (lowRows.data ?? []).map(toStockRow),
      expiring: (expiringRows.data ?? []).map((row) => ({
        id: row.id,
        brandName: row.product?.brand_name ?? "",
        branchName: row.branch?.name ?? "",
        batchNumber: row.batch_number,
        expiryDate: row.expiry_date,
        quantityRemaining: row.quantity_remaining,
        isExpired: row.expiry_date <= today,
      })),
      recentSales: (sales.data ?? []).map((row) => ({
        id: row.id,
        reference: row.reference,
        total: Number(row.total),
        branchName: row.branch?.name ?? "",
        createdAt: row.created_at,
        paymentMethod: row.payment_method,
      })),
    };
  });
