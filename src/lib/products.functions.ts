import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe, getRoles } from "./db.server";
import { cleanSearch, productSchema } from "./schemas";
import { canManageStock, type Result } from "./types";

export type Product = {
  id: string;
  brandName: string;
  genericName: string;
  category: string;
  sku: string;
  barcode: string;
  packSize: string;
  sellingPrice: number;
  reorderThreshold: number;
  isActive: boolean;
  totalAvailable: number;
};

const PAGE = 100;

const listSchema = z.object({
  q: z.string().max(80).optional(),
  category: z.string().max(80).optional(),
  status: z.enum(["active", "inactive", "all"]).optional(),
});

export const listProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => listSchema.parse(input ?? {}))
  .handler(async ({ data, context }): Promise<{ products: Product[]; categories: string[]; hasMore: boolean }> => {
    let query = context.supabase
      .from("product_overview")
      .select("id, brand_name, generic_name, category, sku, pack_size, selling_price, reorder_threshold, is_active, total_available")
      .order("brand_name")
      .limit(PAGE + 1);

    const q = cleanSearch(data.q);
    if (q) query = query.or(`brand_name.ilike.%${q}%,generic_name.ilike.%${q}%,sku.ilike.%${q}%`);
    if (data.category) query = query.eq("category", data.category);
    const status = data.status ?? "active";
    if (status !== "all") query = query.eq("is_active", status === "active");

    const [rows, cats] = await Promise.all([
      query,
      context.supabase.from("products").select("category").order("category").limit(1000),
    ]);
    if (rows.error) throw new Error(describe(rows.error));
    if (cats.error) throw new Error(describe(cats.error));

    const all = rows.data ?? [];
    // The overview has no barcode column, so read the barcodes of the listed products.
    const ids = all.slice(0, PAGE).flatMap((row) => (row.id ? [row.id] : []));
    const codes = ids.length
      ? await context.supabase.from("products").select("id, barcode").in("id", ids)
      : { data: [], error: null };
    if (codes.error) throw new Error(describe(codes.error));
    const barcodes = new Map((codes.data ?? []).map((row) => [row.id, row.barcode ?? ""]));
    return {
      hasMore: all.length > PAGE,
      categories: [...new Set((cats.data ?? []).map((row) => row.category))],
      products: all.slice(0, PAGE).map((row) => ({
        id: row.id ?? "",
        brandName: row.brand_name ?? "",
        genericName: row.generic_name ?? "",
        category: row.category ?? "",
        sku: row.sku ?? "",
        barcode: barcodes.get(row.id ?? "") ?? "",
        packSize: row.pack_size ?? "",
        sellingPrice: Number(row.selling_price ?? 0),
        reorderThreshold: row.reorder_threshold ?? 0,
        isActive: row.is_active ?? false,
        totalAvailable: row.total_available ?? 0,
      })),
    };
  });

export type ProductOption = { id: string; brandName: string; genericName: string; sku: string; packSize: string };

/** Active products matching a search term, for pickers. */
export const searchProducts = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ q: z.string().max(80).optional() }).parse(input ?? {}))
  .handler(async ({ data, context }): Promise<ProductOption[]> => {
    let query = context.supabase
      .from("products")
      .select("id, brand_name, generic_name, sku, pack_size")
      .eq("is_active", true)
      .order("brand_name")
      .limit(20);
    const q = cleanSearch(data.q);
    if (q) query = query.or(`brand_name.ilike.%${q}%,generic_name.ilike.%${q}%,sku.ilike.%${q}%`);
    const { data: rows, error } = await query;
    if (error) throw new Error(describe(error));
    return (rows ?? []).map((row) => ({
      id: row.id,
      brandName: row.brand_name,
      genericName: row.generic_name,
      sku: row.sku,
      packSize: row.pack_size,
    }));
  });

export const saveProduct = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => productSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!canManageStock(roles)) return { ok: false, error: "Only a manager or administrator can change products." };

    const values = {
      brand_name: data.brandName,
      generic_name: data.genericName,
      category: data.category,
      sku: data.sku.toUpperCase(),
      barcode: data.barcode === "" ? null : data.barcode,
      pack_size: data.packSize,
      selling_price: data.sellingPrice,
      reorder_threshold: data.reorderThreshold,
      is_active: data.isActive,
    };
    const duplicateOf = (error: { message: string }) =>
      error.message.includes("barcode")
        ? `Barcode ${values.barcode ?? ""} is already used by another product.`
        : `SKU ${values.sku} is already used by another product.`;
    if (data.id) {
      const { data: rows, error } = await context.supabase.from("products").update(values).eq("id", data.id).select("id");
      if (error) return { ok: false, error: describe(error, duplicateOf(error)) };
      if (!rows?.length) return { ok: false, error: "That product could not be found." };
    } else {
      const { error } = await context.supabase.from("products").insert(values);
      if (error) return { ok: false, error: describe(error, duplicateOf(error)) };
    }
    return { ok: true };
  });
