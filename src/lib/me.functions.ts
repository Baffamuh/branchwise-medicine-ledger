import { createServerFn } from "@tanstack/react-start";

import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { getRoles } from "./db.server";
import type { AppRole } from "./types";

export type Me = { userId: string; email: string | null; name: string | null; roles: AppRole[] };

export const getMe = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }): Promise<Me> => {
    const roles = await getRoles(context.supabase, context.userId);
    const claims = context.claims as unknown as Record<string, unknown>;
    const email = claims["email"];
    const name = claims["name"];
    return {
      userId: context.userId,
      email: typeof email === "string" ? email : null,
      name: typeof name === "string" && name.trim() ? name : null,
      roles,
    };
  });
