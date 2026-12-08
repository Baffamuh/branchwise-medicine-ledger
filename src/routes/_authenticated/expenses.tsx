import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Plus, Trash2, Wallet } from "lucide-react";
import { toast } from "sonner";

import { BranchSelect } from "@/components/branch-select";
import { DatePicker } from "@/components/date-picker";
import { Field, FormError, fieldErrors } from "@/components/field";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listBranches, type Branch } from "@/lib/branches.functions";
import { addExpense, deleteExpense, listExpenses, type Expense } from "@/lib/expenses.functions";
import { formatDay, formatNaira, todayInLagos } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { EXPENSE_CATEGORIES, expenseSchema, type ExpenseInput } from "@/lib/schemas";
import { compact, readDay, readUuid } from "@/lib/search";
import { canManageStock, isAdmin } from "@/lib/types";

type Search = { branch?: string; from?: string; to?: string };

export const Route = createFileRoute("/_authenticated/expenses")({
  validateSearch: (search: Record<string, unknown>): Search =>
    compact<Search>({ branch: readUuid(search, "branch"), from: readDay(search, "from"), to: readDay(search, "to") }),
  loaderDeps: ({ search }) => ({ branch: search.branch, from: search.from, to: search.to }),
  beforeLoad: ({ context }) => {
    if (!canManageStock(context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: async ({ deps }) => {
    const [list, branches] = await Promise.all([
      listExpenses({
        data: {
          ...(deps.branch ? { branchId: deps.branch } : {}),
          ...(deps.from ? { from: deps.from } : {}),
          ...(deps.to ? { to: deps.to } : {}),
        },
      }),
      listBranches(),
    ]);
    return { list, branches };
  },
  head: () => pageHead("Expenses", "Running costs of each branch: rent, salaries, fuel, electricity and more."),
  component: ExpensesPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function ExpensesPage() {
  const { list, branches } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const { me } = Route.useRouteContext();
  const admin = isAdmin(me.roles);
  const today = todayInLagos();
  const [open, setOpen] = useState(false);
  const remove = useServerFn(deleteExpense);

  const update = (patch: { [K in keyof Search]?: string | undefined }) =>
    void navigate({ to: ".", search: (prev) => compact<Search>({ ...prev, ...patch }), replace: true });

  const removal = useMutation({
    mutationFn: (expense: Expense) => remove({ data: { id: expense.id } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Expense deleted");
      await router.invalidate();
    },
    onError: () => toast.error("The expense could not be deleted. Check your connection and try again."),
  });

  const period = list.from === list.to ? formatDay(list.from) : `${formatDay(list.from)} – ${formatDay(list.to)}`;

  return (
    <>
      <PageHeader
        title="Expenses"
        description={admin ? `${period} · every expense recorded` : `${period} · the expenses you recorded`}
        actions={
          <Button onClick={() => setOpen(true)}>
            <Plus aria-hidden /> Record expense
          </Button>
        }
      />

      <div className="mb-6 grid gap-3 sm:grid-cols-3 lg:max-w-3xl">
        <BranchSelect branches={branches} value={search.branch} onChange={(branch) => update({ branch })} allowAll className="h-10 w-full bg-card" />
        <DatePicker value={list.from} onChange={(from) => update({ from })} placeholder="From date" maxDay={list.to} />
        <DatePicker value={list.to} onChange={(to) => update({ to })} placeholder="To date" minDay={list.from} maxDay={today} />
      </div>

      <div className="mb-6 grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
        <div className="rounded-xl border bg-card p-5 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Total spent</p>
          <p className="tabular mt-2 text-2xl font-extrabold tracking-tight">{formatNaira(list.total)}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {list.count} {list.count === 1 ? "expense" : "expenses"} in this period
          </p>
        </div>
        <div className="rounded-xl border bg-card p-5 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">By category</p>
          {list.byCategory.length === 0 ? (
            <p className="mt-2 text-sm text-muted-foreground">Nothing recorded in this period.</p>
          ) : (
            <ul className="mt-2 grid gap-x-6 gap-y-1.5 sm:grid-cols-2">
              {list.byCategory.map((row) => (
                <li key={row.category} className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 text-sm">
                  <span className="truncate">{row.category}</span>
                  <span className="tabular font-bold">{formatNaira(row.amount)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {list.expenses.length === 0 ? (
        <EmptyState icon={<Wallet className="size-9" aria-hidden />} title="No expenses in this period">
          Record rent, salaries, fuel and other running costs so the owner sees the real profit.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Date</TableHead>
                <TableHead>Category</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Branch</TableHead>
                <TableHead>Recorded by</TableHead>
                <TableHead className="text-right">Amount</TableHead>
                {admin ? <TableHead className="w-12" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {list.expenses.map((expense) => (
                <TableRow key={expense.id}>
                  <TableCell className="whitespace-nowrap">{formatDay(expense.expenseDate)}</TableCell>
                  <TableCell>
                    <Pill tone="info">{expense.category}</Pill>
                  </TableCell>
                  <TableCell className="min-w-40">{expense.description || "—"}</TableCell>
                  <TableCell className="whitespace-nowrap">{expense.branchName}</TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{expense.recordedByName}</TableCell>
                  <TableCell className="tabular text-right font-bold whitespace-nowrap">{formatNaira(expense.amount)}</TableCell>
                  {admin ? (
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="text-destructive hover:text-destructive"
                        aria-label={`Delete ${expense.category} expense of ${formatNaira(expense.amount)}`}
                        disabled={removal.isPending}
                        onClick={() => {
                          if (window.confirm(`Delete this ${expense.category} expense of ${formatNaira(expense.amount)}?`)) removal.mutate(expense);
                        }}
                      >
                        <Trash2 aria-hidden />
                      </Button>
                    </TableCell>
                  ) : null}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
      {list.hasMore ? <p className="mt-3 text-sm text-muted-foreground">Showing the latest 200 expenses. Narrow the dates to see others.</p> : null}

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>Record expense</DialogTitle>
            <DialogDescription>Expenses are taken off the profit shown to the owner in Reports.</DialogDescription>
          </DialogHeader>
          {open ? <ExpenseForm branches={branches} defaultBranchId={search.branch} today={today} onDone={() => setOpen(false)} /> : null}
        </DialogContent>
      </Dialog>
    </>
  );
}

function ExpenseForm({ branches, defaultBranchId, today, onDone }: { branches: Branch[]; defaultBranchId: string | undefined; today: string; onDone: () => void }) {
  const router = useRouter();
  const add = useServerFn(addExpense);
  const active = branches.filter((branch) => branch.isActive);
  const [branchId, setBranchId] = useState<string | undefined>(
    active.some((branch) => branch.id === defaultBranchId) ? defaultBranchId : active.length === 1 ? active[0]?.id : undefined,
  );
  const [category, setCategory] = useState("");
  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [expenseDate, setExpenseDate] = useState<string | undefined>(today);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: ExpenseInput) => add({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      toast.success("Expense recorded");
      await router.invalidate();
      onDone();
    },
    onError: () => setFormError("The expense could not be saved. Check your connection and try again."),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = expenseSchema.safeParse({
      branchId: branchId ?? "",
      category,
      description,
      amount: amount.trim() === "" ? Number.NaN : Number(amount),
      expenseDate: expenseDate ?? "",
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  if (active.length === 0) {
    return <p className="text-sm text-muted-foreground">Add a branch first. Every expense belongs to a branch.</p>;
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Branch" htmlFor="expense-branch" error={errors["branchId"]}>
          <BranchSelect id="expense-branch" branches={active} value={branchId} onChange={setBranchId} className="h-10 w-full bg-card" />
        </Field>
        <Field label="Category" htmlFor="expense-category" error={errors["category"]}>
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger id="expense-category" className="h-10 w-full bg-card">
              <SelectValue placeholder="Choose a category" />
            </SelectTrigger>
            <SelectContent>
              {EXPENSE_CATEGORIES.map((item) => (
                <SelectItem key={item} value={item}>
                  {item}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Amount (₦)" htmlFor="expense-amount" error={errors["amount"]}>
          <Input id="expense-amount" type="number" inputMode="decimal" min="0" step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0.00" className="h-10" />
        </Field>
        <Field label="Date" htmlFor="expense-date" error={errors["expenseDate"]}>
          <DatePicker id="expense-date" value={expenseDate} onChange={setExpenseDate} placeholder="Pick the date" maxDay={today} invalid={Boolean(errors["expenseDate"])} />
        </Field>
      </div>
      <Field label="Details" htmlFor="expense-description" error={errors["description"]} hint="Optional: what it was for.">
        <Input id="expense-description" value={description} maxLength={250} onChange={(e) => setDescription(e.target.value)} />
      </Field>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : "Record expense"}
        </Button>
      </DialogFooter>
    </form>
  );
}
