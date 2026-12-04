import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Building2, MapPin, Pencil, Phone, Plus } from "lucide-react";
import { toast } from "sonner";

import { Field, FormError, fieldErrors } from "@/components/field";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { listBranches, saveBranch, type Branch } from "@/lib/branches.functions";
import { pageHead } from "@/lib/head";
import { branchSchema, type BranchInput } from "@/lib/schemas";
import { isAdmin } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/branches")({
  beforeLoad: ({ context }) => {
    if (!isAdmin(context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: () => listBranches(),
  head: () => pageHead("Branches", "The pharmacy's outlets. Stock and sales are recorded per branch."),
  component: BranchesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function BranchesPage() {
  const branches = Route.useLoaderData();
  const [dialog, setDialog] = useState<{ open: boolean; branch: Branch | null }>({ open: false, branch: null });

  return (
    <>
      <PageHeader
        title="Branches"
        description="Each branch keeps its own stock and prints its own address on receipts."
        actions={
          <Button onClick={() => setDialog({ open: true, branch: null })}>
            <Plus aria-hidden /> Add branch
          </Button>
        }
      />

      {branches.length === 0 ? (
        <EmptyState icon={<Building2 className="size-9" aria-hidden />} title="No branches yet">
          Add your first branch. You need one before you can receive stock or sell.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => (
            <li key={branch.id} className="rounded-xl border bg-card p-5 shadow-card">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{branch.name}</h2>
                  <p className="font-mono text-xs text-muted-foreground">Code {branch.code}</p>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Edit ${branch.name}`} onClick={() => setDialog({ open: true, branch })}>
                  <Pencil aria-hidden />
                </Button>
              </div>
              <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                <p className="flex gap-2">
                  <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden /> {branch.address || "No address yet"}
                </p>
                <p className="flex gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0" aria-hidden /> {branch.phone || "No phone number yet"}
                </p>
              </div>
              <div className="mt-4">{branch.isActive ? <Pill tone="ok">Open</Pill> : <Pill tone="muted">Closed</Pill>}</div>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialog.open} onOpenChange={(open) => setDialog((prev) => ({ ...prev, open }))}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialog.branch ? "Edit branch" : "Add branch"}</DialogTitle>
            <DialogDescription>The address and phone number are printed on this branch's receipts.</DialogDescription>
          </DialogHeader>
          {dialog.open ? (
            <BranchForm key={dialog.branch?.id ?? "new"} branch={dialog.branch} onDone={() => setDialog((prev) => ({ ...prev, open: false }))} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function BranchForm({ branch, onDone }: { branch: Branch | null; onDone: () => void }) {
  const router = useRouter();
  const save = useServerFn(saveBranch);
  const [name, setName] = useState(branch?.name ?? "");
  const [code, setCode] = useState(branch?.code ?? "");
  const [address, setAddress] = useState(branch?.address ?? "");
  const [phone, setPhone] = useState(branch?.phone ?? "");
  const [isActive, setIsActive] = useState(branch?.isActive ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: BranchInput) => save({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      toast.success(branch ? "Branch updated" : "Branch added");
      await router.invalidate();
      onDone();
    },
    onError: () => setFormError("The branch could not be saved. Check your connection and try again."),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = branchSchema.safeParse({ ...(branch ? { id: branch.id } : {}), name, code, address, phone, isActive });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_8rem]">
        <Field label="Branch name" htmlFor="branch-name" error={errors["name"]}>
          <Input id="branch-name" value={name} maxLength={100} onChange={(e) => setName(e.target.value)} placeholder="e.g. Main Branch" />
        </Field>
        <Field label="Short code" htmlFor="branch-code" error={errors["code"]}>
          <Input id="branch-code" value={code} maxLength={6} onChange={(e) => setCode(e.target.value.toUpperCase())} placeholder="e.g. HQ" className="font-mono uppercase" />
        </Field>
      </div>
      <Field label="Address" htmlFor="branch-address" error={errors["address"]}>
        <Input id="branch-address" value={address} maxLength={250} onChange={(e) => setAddress(e.target.value)} placeholder="Street, town, state" />
      </Field>
      <Field label="Phone number" htmlFor="branch-phone" error={errors["phone"]}>
        <Input id="branch-phone" type="tel" value={phone} maxLength={40} onChange={(e) => setPhone(e.target.value)} placeholder="Shown on receipts" />
      </Field>
      <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5">
        <label htmlFor="branch-active" className="text-sm font-medium">
          Open for receiving stock and selling
        </label>
        <Switch id="branch-active" checked={isActive} onCheckedChange={setIsActive} />
      </div>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : branch ? "Save changes" : "Add branch"}
        </Button>
      </DialogFooter>
    </form>
  );
}
