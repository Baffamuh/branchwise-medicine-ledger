import type { SupabaseClient } from "@supabase/supabase-js";

import type { Database } from "@/integrations/supabase/types";
import type { AppRole } from "@/lib/types";

export type Db = SupabaseClient<Database>;

type DbError = { code?: string; message: string };

export async function getRoles(db: Db, userId: string): Promise<AppRole[]> {
  const { data, error } = await db.from("user_roles").select("role").eq("user_id", userId);
  if (error) throw new Error(describe(error));
  return (data ?? []).map((row) => row.role);
}

/** Turns a database error into a sentence staff can act on. */
export function describe(error: DbError, duplicateMessage?: string): string {
  switch (error.code) {
    case "23505":
      return duplicateMessage ?? "That record already exists.";
    case "42501":
      return "You don't have permission to do that.";
    case "P0001":
      return error.message;
    case "23514":
    case "22P02":
    case "23502":
      return "Some of the values are not valid. Please check the form.";
    case "23503":
      return "That record is linked to something that no longer exists.";
    default:
      console.error("Database error", error.code, error.message);
      return "Something went wrong. Please try again.";
  }
}

/** The name staff see next to records this person made. */
export async function staffName(db: Db, userId: string): Promise<string> {
  const { data } = await db.from("staff_profiles").select("display_name, email").eq("user_id", userId).maybeSingle();
  return data?.display_name?.trim() || data?.email || "Staff";
}
