// Created by the Lovable Auth integration. Edit to tune SDK options; it is
// only re-created when deleted.
import { createAuthServer, type AuthServer } from "@lovable.dev/lovable-auth-js/server";

import { AUTH_SETUP } from "@/integrations/auth/setup";

let instance: AuthServer | null = null;

export function getAuth(): AuthServer {
  if (!instance) {
    instance = createAuthServer({
      setup: AUTH_SETUP,
      trustRequestOrigin: true,
      errorURL: "/",
      hooks: {
        session: {
          create: {
            before: async ({ user }) => {
              const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

              // Keep a staff record so administrators can see who has signed in.
              try {
                const { error } = await supabaseAdmin.from("staff_profiles").upsert(
                  {
                    user_id: user.id,
                    email: user.email ?? null,
                    display_name: user.name ?? null,
                    last_sign_in_at: new Date().toISOString(),
                  },
                  { onConflict: "user_id" },
                );
                if (error) console.error("Could not save the staff profile", error.message);
              } catch (error) {
                console.error("Could not save the staff profile", error);
              }

              // Apply a pending invitation once: it grants the role chosen by an administrator.
              if (!user.email) return;
              const pattern = user.email.replace(/[\\%_]/g, "\\$&");
              const { data: invitations, error } = await supabaseAdmin
                .from("invitations")
                .select("id, role")
                .is("used_at", null)
                .ilike("email", pattern);
              if (error) throw new Error(`Could not read invitations: ${error.message}`);
              for (const invitation of invitations ?? []) {
                const granted = await supabaseAdmin
                  .from("user_roles")
                  .upsert(
                    { user_id: user.id, role: invitation.role },
                    { onConflict: "user_id,role", ignoreDuplicates: true },
                  );
                if (granted.error) throw new Error(`Could not grant the invited role: ${granted.error.message}`);
                const used = await supabaseAdmin
                  .from("invitations")
                  .update({ used_at: new Date().toISOString(), used_by: user.id })
                  .eq("id", invitation.id)
                  .is("used_at", null);
                if (used.error) throw new Error(`Could not mark the invitation used: ${used.error.message}`);
              }
            },
          },
        },
      },
    });
  }
  return instance;
}
