import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe, getRoles } from "./db.server";
import { supplierSchema } from "./schemas";
import { canManageStock, type Result } from "./types";

export type Supplier = {
  id: string;
  name: string;
  contactPerson: string;
  phone: string;
  email: string;
  address: string;
  isActive: boolean;
  batchCount: number;
  totalPacks: number;
  totalValue: number;
  lastReceivedAt: string | null;
};

/** Suppliers with what has been received from each. Cashiers get an empty list (the database hides suppliers from them). */
export const listSuppliers = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Supplier[]> => {
    const { data, error } = await context.supabase
      .from("supplier_overview")
      .select("id, name, contact_person, phone, email, address, is_active, batch_count, total_packs, total_value, last_received_at")
      .order("name")
      .limit(1000);
    if (error) throw new Error(describe(error));
    return (data ?? []).map((row) => ({
      id: row.id ?? "",
      name: row.name ?? "",
      contactPerson: row.contact_person ?? "",
      phone: row.phone ?? "",
      email: row.email ?? "",
      address: row.address ?? "",
      isActive: row.is_active ?? false,
      batchCount: row.batch_count ?? 0,
      totalPacks: row.total_packs ?? 0,
      totalValue: Number(row.total_value ?? 0),
      lastReceivedAt: row.last_received_at,
    }));
  });

export const saveSupplier = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => supplierSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!canManageStock(roles)) return { ok: false, error: "Only a manager or administrator can manage suppliers." };

    const values = {
      name: data.name,
      contact_person: data.contactPerson,
      phone: data.phone,
      email: data.email,
      address: data.address,
      is_active: data.isActive,
    };
    const duplicate = "A supplier with that name already exists.";
    if (data.id) {
      const { data: rows, error } = await context.supabase.from("suppliers").update(values).eq("id", data.id).select("id");
      if (error) return { ok: false, error: describe(error, duplicate) };
      if (!rows?.length) return { ok: false, error: "That supplier could not be found." };
    } else {
      const { error } = await context.supabase.from("suppliers").insert(values);
      if (error) return { ok: false, error: describe(error, duplicate) };
    }
    return { ok: true };
  });
