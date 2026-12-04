import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { MailPlus, Users, X } from "lucide-react";
import { toast } from "sonner";

import { Field, FormError, fieldErrors } from "@/components/field";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { formatDateTime } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { inviteSchema } from "@/lib/schemas";
import { cancelInvitation, inviteStaff, listStaff, setStaffRole } from "@/lib/staff.functions";
import { ROLE_DESCRIPTIONS, ROLE_LABELS, isAdmin, type AppRole } from "@/lib/types";

const ROLES: AppRole[] = ["cashier", "manager", "admin"];
const NONE = "none";

export const Route = createFileRoute("/_authenticated/staff")({
  beforeLoad: ({ context }) => {
    if (!isAdmin(context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: () => listStaff(),
  head: () => pageHead("Staff", "Invite staff and choose what each person may do."),
  component: StaffPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function StaffPage() {
  const { staff, invitations } = Route.useLoaderData();
  const { me } = Route.useRouteContext();
  const router = useRouter();
  const setRole = useServerFn(setStaffRole);
  const invite = useServerFn(inviteStaff);
  const cancel = useServerFn(cancelInvitation);

  const [email, setEmail] = useState("");
  const [role, setRoleDraft] = useState<AppRole>("cashier");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const inviteMutation = useMutation({
    mutationFn: (input: { email: string; role: AppRole }) => invite({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) return setFormError(result.error);
      toast.success("Invitation saved");
      setEmail("");
      await router.invalidate();
    },
    onError: () => setFormError("The invitation could not be saved. Check your connection and try again."),
  });

  const roleMutation = useMutation({
    mutationFn: (input: { userId: string; role: AppRole | null }) => setRole({ data: input }),
    onSuccess: async (result) => {
      if (result.ok) toast.success("Access updated");
      else toast.error(result.error);
      await router.invalidate();
    },
    onError: () => toast.error("Access could not be changed. Check your connection and try again."),
  });

  const cancelMutation = useMutation({
    mutationFn: (id: string) => cancel({ data: { id } }),
    onSuccess: async (result) => {
      if (result.ok) toast.success("Invitation cancelled");
      else toast.error(result.error);
      await router.invalidate();
    },
    onError: () => toast.error("The invitation could not be cancelled."),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = inviteSchema.safeParse({ email, role });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    inviteMutation.mutate(parsed.data);
  };

  return (
    <>
      <PageHeader title="Staff" description="Invite people by email and choose what each of them may do." />

      <div className="grid gap-6 lg:grid-cols-[22rem_minmax(0,1fr)]">
        <section aria-label="Invite staff" className="space-y-4">
          <form onSubmit={submit} noValidate className="grid gap-4 rounded-xl border bg-card p-5 shadow-card">
            <h2 className="flex items-center gap-2 font-bold">
              <MailPlus className="size-4" aria-hidden /> Invite a staff member
            </h2>
            <Field label="Email address" htmlFor="invite-email" error={errors["email"]} hint="They get access the first time they sign in with this email.">
              <Input id="invite-email" type="email" value={email} maxLength={255} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" />
            </Field>
            <Field label="Role" htmlFor="invite-role" hint={ROLE_DESCRIPTIONS[role]}>
              <Select value={role} onValueChange={(value) => setRoleDraft(value as AppRole)}>
                <SelectTrigger id="invite-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((item) => (
                    <SelectItem key={item} value={item}>
                      {ROLE_LABELS[item]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <FormError message={formError} />
            <Button type="submit" disabled={inviteMutation.isPending}>
              {inviteMutation.isPending ? "Saving…" : "Save invitation"}
            </Button>
          </form>

          {invitations.length > 0 ? (
            <div className="rounded-xl border bg-card p-5 shadow-card">
              <h2 className="mb-3 font-bold">Waiting to sign in</h2>
              <ul className="divide-y">
                {invitations.map((invitation) => (
                  <li key={invitation.id} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2 py-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{invitation.email}</p>
                      <p className="text-xs text-muted-foreground">{ROLE_LABELS[invitation.role]}</p>
                    </div>
                    <Button variant="ghost" size="icon" aria-label={`Cancel invitation for ${invitation.email}`} disabled={cancelMutation.isPending} onClick={() => cancelMutation.mutate(invitation.id)}>
                      <X aria-hidden />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </section>

        <section aria-label="People who have signed in" className="min-w-0">
          {staff.length === 0 ? (
            <EmptyState icon={<Users className="size-9" aria-hidden />} title="Nobody has signed in yet" />
          ) : (
            <ul className="divide-y rounded-xl border bg-card shadow-card">
              {staff.map((person) => {
                const self = person.userId === me.userId;
                return (
                  <li key={person.userId} className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_12rem] sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-semibold">
                        {person.name ?? person.email ?? "Unnamed account"} {self ? <Pill tone="info">You</Pill> : null}
                      </p>
                      {person.name && person.email ? <p className="truncate text-sm text-muted-foreground">{person.email}</p> : null}
                      <p className="text-xs text-muted-foreground">Last signed in {formatDateTime(person.lastSignInAt)}</p>
                    </div>
                    <Select
                      value={person.role ?? NONE}
                      disabled={self || roleMutation.isPending}
                      onValueChange={(value) => roleMutation.mutate({ userId: person.userId, role: value === NONE ? null : (value as AppRole) })}
                    >
                      <SelectTrigger aria-label={`Access for ${person.name ?? person.email ?? "this account"}`}>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NONE}>No access</SelectItem>
                        {ROLES.map((item) => (
                          <SelectItem key={item} value={item}>
                            {ROLE_LABELS[item]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </li>
                );
              })}
            </ul>
          )}
          <ul className="mt-4 grid gap-1 text-sm text-muted-foreground">
            {ROLES.map((item) => (
              <li key={item}>
                <span className="font-semibold text-foreground">{ROLE_LABELS[item]}:</span> {ROLE_DESCRIPTIONS[item]}
              </li>
            ))}
          </ul>
        </section>
      </div>
    </>
  );
}
