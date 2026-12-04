import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe, getRoles } from "./db.server";
import { branchSchema } from "./schemas";
import { isAdmin, type Result } from "./types";

export type Branch = {
  id: string;
  name: string;
  code: string;
  address: string;
  phone: string;
  isActive: boolean;
};

export const listBranches = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Branch[]> => {
    const { data, error } = await context.supabase
      .from("branches")
      .select("id, name, code, address, phone, is_active")
      .order("name");
    if (error) throw new Error(describe(error));
    return (data ?? []).map((row) => ({
      id: row.id,
      name: row.name,
      code: row.code,
      address: row.address,
      phone: row.phone,
      isActive: row.is_active,
    }));
  });

export const saveBranch = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => branchSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!isAdmin(roles)) return { ok: false, error: "Only an administrator can manage branches." };

    const values = {
      name: data.name,
      code: data.code,
      address: data.address,
      phone: data.phone,
      is_active: data.isActive,
    };
    const duplicate = "Another branch already uses that name or code.";
    if (data.id) {
      const { data: rows, error } = await context.supabase.from("branches").update(values).eq("id", data.id).select("id");
      if (error) return { ok: false, error: describe(error, duplicate) };
      if (!rows?.length) return { ok: false, error: "That branch could not be found." };
    } else {
      const { error } = await context.supabase.from("branches").insert(values);
      if (error) return { ok: false, error: describe(error, duplicate) };
    }
    return { ok: true };
  });
