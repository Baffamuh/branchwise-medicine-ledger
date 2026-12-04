import { Outlet, createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { Clock } from "lucide-react";

import { AppShell, UserControls } from "@/components/app-shell";
import { RouteError } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { useLiveRefresh } from "@/hooks/use-live-refresh";
import { getMe, type Me } from "@/lib/me.functions";

export const Route = createFileRoute("/_authenticated")({
  beforeLoad: async ({ context }) => {
    if (!context.session) throw redirect({ to: "/" });
    // Roles decide which screens exist; the database enforces them again on every request.
    const me = await context.queryClient.fetchQuery({
      queryKey: ["me", context.session.user.id],
      queryFn: () => getMe(),
      staleTime: 30_000,
    });
    return { me };
  },
  component: AuthenticatedLayout,
  errorComponent: RouteError,
});

function AuthenticatedLayout() {
  const { me } = Route.useRouteContext();
  if (me.roles.length === 0) return <AwaitingAccess me={me} />;
  return <StaffArea me={me} />;
}

function StaffArea({ me }: { me: Me }) {
  useLiveRefresh();
  return (
    <AppShell me={me}>
      <Outlet />
    </AppShell>
  );
}

function AwaitingAccess({ me }: { me: Me }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-6 py-12">
      <div className="w-full max-w-md rounded-2xl border bg-card p-8 text-center shadow-card">
        <img src="/logo-192.png" alt="" width={80} height={80} className="mx-auto size-20" />
        <Clock className="mx-auto mt-6 size-8 text-primary" aria-hidden />
        <h1 className="mt-3 text-xl font-bold">Waiting for access</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          You're signed in{me.email ? ` as ${me.email}` : ""}, but an administrator hasn't given this account a role yet. Ask
          them to open Staff and give you access.
        </p>
        <Button
          className="mt-6 w-full"
          onClick={() => {
            void queryClient.invalidateQueries({ queryKey: ["me"] }).then(() => router.invalidate());
          }}
        >
          Check again
        </Button>
        <div className="mt-6 rounded-xl bg-sidebar p-4 text-left text-sidebar-foreground">
          <UserControls me={me} />
        </div>
      </div>
    </main>
  );
}
