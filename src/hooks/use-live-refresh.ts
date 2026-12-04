import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";

import { supabase } from "@/integrations/supabase/client";

/**
 * Refreshes the open page when stock or sales change anywhere in the business,
 * so two tills selling the same product see each other's deductions.
 */
export function useLiveRefresh() {
  const router = useRouter();
  const queryClient = useQueryClient();

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // One checkout touches several rows; refresh once for the burst.
    const refresh = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        void router.invalidate();
        void queryClient.invalidateQueries({ queryKey: ["live"] });
      }, 400);
    };

    const channel = supabase
      .channel(`pharmacy-live-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "stock_batches" }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "stock_batches" }, refresh)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "sales" }, refresh)
      .subscribe();

    return () => {
      clearTimeout(timer);
      void supabase.removeChannel(channel);
    };
  }, [router, queryClient]);
}
