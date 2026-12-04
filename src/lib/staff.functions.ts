import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { describe, getRoles } from "./db.server";
import { inviteSchema, roleSchema } from "./schemas";
import { isAdmin, topRole, type AppRole, type Result } from "./types";

export type StaffMember = {
  userId: string;
  email: string | null;
  name: string | null;
  role: AppRole | null;
  lastSignInAt: string;
};
export type Invitation = { id: string; email: string; role: AppRole; createdAt: string };

export const listStaff = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<{ staff: StaffMember[]; invitations: Invitation[] }> => {
    const db = context.supabase;
    const [profiles, roles, invitations] = await Promise.all([
      db.from("staff_profiles").select("user_id, email, display_name, last_sign_in_at").order("created_at").limit(1000),
      db.from("user_roles").select("user_id, role").limit(1000),
      db.from("invitations").select("id, email, role, created_at").is("used_at", null).order("created_at", { ascending: false }),
    ]);
    if (profiles.error) throw new Error(describe(profiles.error));
    if (roles.error) throw new Error(describe(roles.error));
    if (invitations.error) throw new Error(describe(invitations.error));

    const byUser = new Map<string, AppRole[]>();
    for (const row of roles.data ?? []) {
      byUser.set(row.user_id, [...(byUser.get(row.user_id) ?? []), row.role]);
    }
    return {
      staff: (profiles.data ?? []).map((row) => ({
        userId: row.user_id,
        email: row.email,
        name: row.display_name,
        role: topRole(byUser.get(row.user_id) ?? []),
        lastSignInAt: row.last_sign_in_at,
      })),
      invitations: (invitations.data ?? []).map((row) => ({
        id: row.id,
        email: row.email,
        role: row.role,
        createdAt: row.created_at,
      })),
    };
  });

export const setStaffRole = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ userId: z.string().uuid(), role: roleSchema.nullable() }).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const db = context.supabase;
    const roles = await getRoles(db, context.userId);
    if (!isAdmin(roles)) return { ok: false, error: "Only an administrator can change staff access." };
    if (data.userId === context.userId) {
      return { ok: false, error: "You cannot change your own access. Ask another administrator." };
    }

    if (data.role) {
      const { error } = await db
        .from("user_roles")
        .upsert({ user_id: data.userId, role: data.role }, { onConflict: "user_id,role", ignoreDuplicates: true });
      if (error) return { ok: false, error: describe(error) };
    }
    let remove = db.from("user_roles").delete().eq("user_id", data.userId);
    if (data.role) remove = remove.neq("role", data.role);
    const { error } = await remove;
    if (error) return { ok: false, error: describe(error) };
    return { ok: true };
  });

export const inviteStaff = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => inviteSchema.parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!isAdmin(roles)) return { ok: false, error: "Only an administrator can invite staff." };
    const { error } = await context.supabase
      .from("invitations")
      .insert({ email: data.email, role: data.role, invited_by: context.userId });
    if (error) return { ok: false, error: describe(error, "That email already has a pending invitation.") };
    return { ok: true };
  });

export const cancelInvitation = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }): Promise<Result> => {
    const roles = await getRoles(context.supabase, context.userId);
    if (!isAdmin(roles)) return { ok: false, error: "Only an administrator can cancel invitations." };
    const { error } = await context.supabase.from("invitations").delete().eq("id", data.id);
    if (error) return { ok: false, error: describe(error) };
    return { ok: true };
  });
