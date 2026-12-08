import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Contact, Pencil, Plus } from "lucide-react";
import { toast } from "sonner";

import { Field, FormError, fieldErrors } from "@/components/field";
import { EmptyState, PageHeader } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listCustomers, saveCustomer, type Customer } from "@/lib/customers.functions";
import { formatDateTime, formatNaira } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { customerSchema, type CustomerInput } from "@/lib/schemas";
import { compact, readParam } from "@/lib/search";
import { canManageStock } from "@/lib/types";

type Search = { q?: string };

export const Route = createFileRoute("/_authenticated/customers")({
  validateSearch: (search: Record<string, unknown>): Search => compact<Search>({ q: readParam(search, "q") }),
  loaderDeps: ({ search }) => ({ q: search.q }),
  loader: ({ deps }) => listCustomers({ data: deps.q ? { q: deps.q } : {} }),
  head: () => pageHead("Customers", "Saved customers, with how often each one buys and how much they have spent."),
  component: CustomersPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function CustomersPage() {
  const { customers, hasMore } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = Route.useRouteContext();
  const canEdit = canManageStock(me.roles);
  const [dialog, setDialog] = useState<{ open: boolean; customer: Customer | null }>({ open: false, customer: null });

  return (
    <>
      <PageHeader
        title="Customers"
        description="Save regular customers, then pick them on the Sell screen so their purchases are kept together."
        actions={
          <Button onClick={() => setDialog({ open: true, customer: null })}>
            <Plus aria-hidden /> Add customer
          </Button>
        }
      />

      <div className="mb-4 max-w-md">
        <SearchInput
          label="Search customers"
          placeholder="Search by name or phone number"
          value={search.q ?? ""}
          onChange={(q) => void navigate({ to: ".", search: compact<Search>({ q }), replace: true })}
        />
      </div>

      {customers.length === 0 ? (
        <EmptyState icon={<Contact className="size-9" aria-hidden />} title={search.q ? "No customer matches" : "No customers saved yet"}>
          {search.q ? "Try a different name or phone number." : "Add a customer here, then choose them when recording a sale."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Customer</TableHead>
                <TableHead>Phone</TableHead>
                <TableHead className="text-right">Purchases</TableHead>
                <TableHead className="text-right">Total spent</TableHead>
                <TableHead>Last purchase</TableHead>
                {canEdit ? <TableHead className="w-12" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {customers.map((customer) => (
                <TableRow key={customer.id}>
                  <TableCell>
                    <p className="font-semibold">{customer.name}</p>
                    {customer.address ? <p className="text-xs text-muted-foreground">{customer.address}</p> : null}
                    {customer.notes ? <p className="text-xs text-muted-foreground">{customer.notes}</p> : null}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">{customer.phone || "—"}</TableCell>
                  <TableCell className="tabular text-right">{customer.saleCount}</TableCell>
                  <TableCell className="tabular text-right font-bold whitespace-nowrap">{formatNaira(customer.totalSpent)}</TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {customer.lastSaleAt ? formatDateTime(customer.lastSaleAt) : "No purchase yet"}
                  </TableCell>
                  {canEdit ? (
                    <TableCell>
                      <Button variant="ghost" size="icon" aria-label={`Edit ${customer.name}`} onClick={() => setDialog({ open: true, customer })}>
                        <Pencil aria-hidden />
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {hasMore ? <p className="mt-3 text-sm text-muted-foreground">Showing the first 200 customers. Search to find others.</p> : null}

      <Dialog open={dialog.open} onOpenChange={(open) => setDialog((prev) => ({ ...prev, open }))}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{dialog.customer ? "Edit customer" : "Add customer"}</DialogTitle>
            <DialogDescription>Only the name is required. A phone number can be saved for one customer only.</DialogDescription>
          </DialogHeader>
          {dialog.open ? (
            <CustomerForm key={dialog.customer?.id ?? "new"} customer={dialog.customer} onDone={() => setDialog((prev) => ({ ...prev, open: false }))} />
          ) : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function CustomerForm({ customer, onDone }: { customer: Customer | null; onDone: () => void }) {
  const router = useRouter();
  const save = useServerFn(saveCustomer);
  const [name, setName] = useState(customer?.name ?? "");
  const [phone, setPhone] = useState(customer?.phone ?? "");
  const [address, setAddress] = useState(customer?.address ?? "");
  const [notes, setNotes] = useState(customer?.notes ?? "");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: CustomerInput) => save({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      toast.success(customer ? "Customer updated" : "Customer added");
      await router.invalidate();
      onDone();
    },
    onError: () => setFormError("The customer could not be saved. Check your connection and try again."),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = customerSchema.safeParse({ ...(customer ? { id: customer.id } : {}), name, phone, address, notes });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label="Customer name" htmlFor="customer-name" error={errors["name"]}>
        <Input id="customer-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label="Phone" htmlFor="customer-phone" error={errors["phone"]}>
        <Input id="customer-phone" type="tel" value={phone} maxLength={40} onChange={(e) => setPhone(e.target.value)} />
      </Field>
      <Field label="Address" htmlFor="customer-address" error={errors["address"]}>
        <Input id="customer-address" value={address} maxLength={250} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <Field label="Notes" htmlFor="customer-notes" error={errors["notes"]} hint="For example allergies or regular medicines.">
        <Input id="customer-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : "Save customer"}
        </Button>
      </DialogFooter>
    </form>
  );
}
