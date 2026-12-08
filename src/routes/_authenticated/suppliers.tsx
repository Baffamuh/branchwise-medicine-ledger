import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Mail, MapPin, Pencil, Phone, Plus, Truck, UserRound } from "lucide-react";
import { toast } from "sonner";

import { Field, FormError, fieldErrors } from "@/components/field";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { formatDateTime, formatNaira } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { supplierSchema, type SupplierInput } from "@/lib/schemas";
import { listSuppliers, saveSupplier, type Supplier } from "@/lib/suppliers.functions";
import { canManageStock } from "@/lib/types";

export const Route = createFileRoute("/_authenticated/suppliers")({
  beforeLoad: ({ context }) => {
    if (!canManageStock(context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: () => listSuppliers(),
  head: () => pageHead("Suppliers", "The companies the pharmacy buys stock from, and what was received from each."),
  component: SuppliersPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function SuppliersPage() {
  const suppliers = Route.useLoaderData();
  const [dialog, setDialog] = useState<{ open: boolean; supplier: Supplier | null }>({ open: false, supplier: null });

  return (
    <>
      <PageHeader
        title="Suppliers"
        description="Choose a supplier when you receive stock to see what each one has delivered."
        actions={
          <Button onClick={() => setDialog({ open: true, supplier: null })}>
            <Plus aria-hidden /> Add supplier
          </Button>
        }
      />

      {suppliers.length === 0 ? (
        <EmptyState icon={<Truck className="size-9" aria-hidden />} title="No suppliers yet">
          Add the companies you buy medicines from. You can then pick one each time stock is received.
        </EmptyState>
      ) : (
        <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {suppliers.map((supplier) => (
            <li key={supplier.id} className="rounded-xl border bg-card p-5 shadow-card">
              <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-3">
                <div className="min-w-0">
                  <h2 className="truncate text-lg font-bold">{supplier.name}</h2>
                  <Pill tone={supplier.isActive ? "ok" : "muted"}>{supplier.isActive ? "Active" : "Inactive"}</Pill>
                </div>
                <Button variant="ghost" size="icon" aria-label={`Edit ${supplier.name}`} onClick={() => setDialog({ open: true, supplier })}>
                  <Pencil aria-hidden />
                </Button>
              </div>
              <div className="mt-3 space-y-1.5 text-sm text-muted-foreground">
                {supplier.contactPerson ? (
                  <p className="flex gap-2">
                    <UserRound className="mt-0.5 size-4 shrink-0" aria-hidden /> {supplier.contactPerson}
                  </p>
                ) : null}
                <p className="flex gap-2">
                  <Phone className="mt-0.5 size-4 shrink-0" aria-hidden /> {supplier.phone || "No phone number yet"}
                </p>
                {supplier.email ? (
                  <p className="flex min-w-0 gap-2">
                    <Mail className="mt-0.5 size-4 shrink-0" aria-hidden /> <span className="truncate">{supplier.email}</span>
                  </p>
                ) : null}
                {supplier.address ? (
                  <p className="flex gap-2">
                    <MapPin className="mt-0.5 size-4 shrink-0" aria-hidden /> {supplier.address}
                  </p>
                ) : null}
              </div>
              <dl className="mt-4 grid grid-cols-3 gap-2 border-t pt-3 text-center">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Batches</dt>
                  <dd className="tabular font-bold">{supplier.batchCount}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Packs</dt>
                  <dd className="tabular font-bold">{supplier.totalPacks}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">Value</dt>
                  <dd className="tabular font-bold whitespace-nowrap">{formatNaira(supplier.totalValue)}</dd>
                </div>
              </dl>
              <p className="mt-2 text-xs text-muted-foreground">
                {supplier.lastReceivedAt ? `Last delivery ${formatDateTime(supplier.lastReceivedAt)}` : "Nothing received from this supplier yet"}
              </p>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={dialog.open} onOpenChange={(open) => setDialog((prev) => ({ ...prev, open }))}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialog.supplier ? "Edit supplier" : "Add supplier"}</DialogTitle>
            <DialogDescription>Only the name is required. Contact details help staff reorder quickly.</DialogDescription>
          </DialogHeader>
          {dialog.open ? (
            <SupplierForm key={dialog.supplier?.id ?? "new"} supplier={dialog.supplier} onDone={() => setDialog((prev) => ({ ...prev, open: false }))} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function SupplierForm({ supplier, onDone }: { supplier: Supplier | null; onDone: () => void }) {
  const router = useRouter();
  const save = useServerFn(saveSupplier);
  const [name, setName] = useState(supplier?.name ?? "");
  const [contactPerson, setContactPerson] = useState(supplier?.contactPerson ?? "");
  const [phone, setPhone] = useState(supplier?.phone ?? "");
  const [email, setEmail] = useState(supplier?.email ?? "");
  const [address, setAddress] = useState(supplier?.address ?? "");
  const [isActive, setIsActive] = useState(supplier?.isActive ?? true);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: SupplierInput) => save({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      toast.success(supplier ? "Supplier updated" : "Supplier added");
      await router.invalidate();
      onDone();
    },
    onError: () => setFormError("The supplier could not be saved. Check your connection and try again."),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = supplierSchema.safeParse({ ...(supplier ? { id: supplier.id } : {}), name, contactPerson, phone, email, address, isActive });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label="Supplier name" htmlFor="supplier-name" error={errors["name"]}>
        <Input id="supplier-name" value={name} maxLength={150} onChange={(e) => setName(e.target.value)} />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Contact person" htmlFor="supplier-contact" error={errors["contactPerson"]}>
          <Input id="supplier-contact" value={contactPerson} maxLength={120} onChange={(e) => setContactPerson(e.target.value)} />
        </Field>
        <Field label="Phone" htmlFor="supplier-phone" error={errors["phone"]}>
          <Input id="supplier-phone" type="tel" value={phone} maxLength={40} onChange={(e) => setPhone(e.target.value)} />
        </Field>
      </div>
      <Field label="Email" htmlFor="supplier-email" error={errors["email"]}>
        <Input id="supplier-email" type="email" value={email} maxLength={255} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Address" htmlFor="supplier-address" error={errors["address"]}>
        <Input id="supplier-address" value={address} maxLength={250} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 text-sm font-medium">
        Active (can be chosen when receiving stock)
        <Switch checked={isActive} onCheckedChange={setIsActive} />
      </label>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : "Save supplier"}
        </Button>
      </DialogFooter>
    </form>
  );
}
