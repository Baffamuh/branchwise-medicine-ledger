import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Link, createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Building2, ClipboardCheck, RotateCcw } from "lucide-react";
import { toast } from "sonner";

import { BranchSelect } from "@/components/branch-select";
import { DatePicker } from "@/components/date-picker";
import { Field, FormError, fieldErrors } from "@/components/field";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { listBranches, type Branch } from "@/lib/branches.functions";
import { closingDifference, takingsTotal, type Takings } from "@/lib/closing";
import { closeDay, deleteClosing, getClosingDay, listClosings, type Closing, type ClosingDay } from "@/lib/closings.functions";
import { formatDay, formatNaira, todayInLagos } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { closingSchema, type ClosingInput } from "@/lib/schemas";
import { compact, readDay, readUuid } from "@/lib/search";
import { canManageStock, isAdmin } from "@/lib/types";

type Search = { branch?: string; date?: string };
type Loaded = { branches: Branch[]; branchId: string | undefined; day: ClosingDay | null; history: Closing[] };

export const Route = createFileRoute("/_authenticated/closing")({
  validateSearch: (search: Record<string, unknown>): Search =>
    compact<Search>({ branch: readUuid(search, "branch"), date: readDay(search, "date") }),
  loaderDeps: ({ search }) => ({ branch: search.branch, date: search.date }),
  beforeLoad: ({ context }) => {
    if (!canManageStock(context.me.roles)) throw redirect({ to: "/dashboard" });
  },
  loader: async ({ deps }): Promise<Loaded> => {
    const branches = (await listBranches()).filter((branch) => branch.isActive);
    const branchId = branches.some((branch) => branch.id === deps.branch) ? deps.branch : branches[0]?.id;
    if (!branchId) return { branches, branchId, day: null, history: [] };
    const [day, history] = await Promise.all([
      getClosingDay({ data: { branchId, ...(deps.date ? { date: deps.date } : {}) } }),
      listClosings({ data: { branchId } }),
    ]);
    return { branches, branchId, day, history };
  },
  head: () => pageHead("Daily closing", "Count the money at the end of the day and compare it with the recorded sales."),
  component: ClosingPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function Difference({ value }: { value: number }) {
  if (value === 0) return <Pill tone="ok">Balanced</Pill>;
  return <Pill tone={value < 0 ? "bad" : "warn"}>{value < 0 ? `Short ${formatNaira(-value)}` : `Over ${formatNaira(value)}`}</Pill>;
}

const ROWS: { key: keyof Takings; label: string }[] = [
  { key: "cash", label: "Cash" },
  { key: "card", label: "Card" },
  { key: "bankTransfer", label: "Bank Transfer" },
];

function ClosingPage() {
  const { branches, branchId, day, history } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const { me } = Route.useRouteContext();
  const admin = isAdmin(me.roles);
  const today = todayInLagos();
  const reopen = useServerFn(deleteClosing);

  const update = (patch: { [K in keyof Search]?: string | undefined }) =>
    void navigate({ to: ".", search: (prev) => compact<Search>({ ...prev, ...patch }), replace: true });

  const reopening = useMutation({
    mutationFn: (closing: Closing) => reopen({ data: { id: closing.id } }),
    onSuccess: async (result) => {
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      toast.success("Day reopened");
      await router.invalidate();
    },
    onError: () => toast.error("The day could not be reopened. Check your connection and try again."),
  });

  if (!branchId || !day) {
    return (
      <>
        <PageHeader title="Daily closing" />
        <EmptyState icon={<Building2 className="size-9" aria-hidden />} title="No branch to close yet">
          {admin ? (
            <>
              Add your first branch.{" "}
              <Link to="/branches" className="font-semibold text-primary underline-offset-4 hover:underline">
                Go to Branches
              </Link>
            </>
          ) : (
            "An administrator needs to add a branch first."
          )}
        </EmptyState>
      </>
    );
  }

  const closing = day.closing;

  return (
    <>
      <PageHeader title="Daily closing" description="At the end of the day, count the money and compare it with what the recorded sales say." />

      <div className="mb-6 grid gap-3 sm:grid-cols-2 lg:max-w-xl">
        <BranchSelect branches={branches} value={branchId} onChange={(branch) => update({ branch })} className="h-10 w-full bg-card" />
        <DatePicker value={day.date} onChange={(date) => update({ date })} placeholder="Pick the day" maxDay={today} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border bg-card p-5 shadow-card" aria-label="Recorded sales">
          <h2 className="font-bold">Recorded sales · {formatDay(day.date)}</h2>
          <p className="mt-1 text-xs text-muted-foreground">
            {day.saleCount} {day.saleCount === 1 ? "sale" : "sales"} at this branch
          </p>
          <dl className="mt-4 divide-y text-sm">
            {ROWS.map((row) => (
              <div key={row.key} className="flex items-baseline justify-between py-2.5">
                <dt>{row.label}</dt>
                <dd className="tabular font-bold">{formatNaira(day.expected[row.key])}</dd>
              </div>
            ))}
            <div className="flex items-baseline justify-between py-2.5">
              <dt className="font-bold">Total</dt>
              <dd className="tabular text-lg font-extrabold text-primary">{formatNaira(takingsTotal(day.expected))}</dd>
            </div>
          </dl>
        </section>

        <section className="rounded-xl border bg-card p-5 shadow-card" aria-label="Closing">
          {closing ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="font-bold">Closed by {closing.closedByName}</h2>
                <Difference value={closingDifference(closing.expected, closing.counted).total} />
              </div>
              <dl className="mt-4 divide-y text-sm">
                {ROWS.map((row) => {
                  const diff = closingDifference(closing.expected, closing.counted)[row.key];
                  return (
                    <div key={row.key} className="grid grid-cols-[minmax(0,1fr)_auto_auto] items-baseline gap-3 py-2.5">
                      <dt>{row.label} counted</dt>
                      <dd className="tabular font-bold">{formatNaira(closing.counted[row.key])}</dd>
                      <dd>
                        <Difference value={diff} />
                      </dd>
                    </div>
                  );
                })}
              </dl>
              {closing.notes ? <p className="mt-3 rounded-md bg-muted px-3 py-2 text-sm">{closing.notes}</p> : null}
              {admin ? (
                <Button
                  variant="outline"
                  className="mt-4"
                  disabled={reopening.isPending}
                  onClick={() => {
                    if (window.confirm("Reopen this day? The closing will be removed so it can be counted again.")) reopening.mutate(closing);
                  }}
                >
                  <RotateCcw aria-hidden /> Reopen this day
                </Button>
              ) : (
                <p className="mt-4 text-xs text-muted-foreground">Only an administrator can reopen a closed day.</p>
              )}
            </>
          ) : (
            <ClosingForm key={`${branchId}-${day.date}`} branchId={branchId} date={day.date} expected={day.expected} />
          )}
        </section>
      </div>

      <h2 className="mt-8 mb-3 text-lg font-bold">Past closings at this branch</h2>
      {history.length === 0 ? (
        <EmptyState icon={<ClipboardCheck className="size-9" aria-hidden />} title="No day has been closed yet">
          Closings appear here once a day is counted and closed.
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Day</TableHead>
                <TableHead className="text-right">Sales</TableHead>
                <TableHead className="text-right">Recorded</TableHead>
                <TableHead className="text-right">Counted</TableHead>
                <TableHead>Result</TableHead>
                <TableHead>Closed by</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {history.map((row) => (
                <TableRow key={row.id}>
                  <TableCell className="whitespace-nowrap">
                    <button type="button" className="font-semibold text-primary underline-offset-4 hover:underline" onClick={() => update({ date: row.date })}>
                      {formatDay(row.date)}
                    </button>
                  </TableCell>
                  <TableCell className="tabular text-right">{row.saleCount}</TableCell>
                  <TableCell className="tabular text-right whitespace-nowrap">{formatNaira(takingsTotal(row.expected))}</TableCell>
                  <TableCell className="tabular text-right font-bold whitespace-nowrap">{formatNaira(takingsTotal(row.counted))}</TableCell>
                  <TableCell>
                    <Difference value={closingDifference(row.expected, row.counted).total} />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{row.closedByName}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </>
  );
}

function ClosingForm({ branchId, date, expected }: { branchId: string; date: string; expected: Takings }) {
  const router = useRouter();
  const close = useServerFn(closeDay);
  const [cash, setCash] = useState("");
  const [card, setCard] = useState("");
  const [transfer, setTransfer] = useState("");
  const [notes, setNotes] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const num = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));
  const counted: Takings = { cash: num(cash), card: num(card), bankTransfer: num(transfer) };
  const complete = [counted.cash, counted.card, counted.bankTransfer].every((value) => Number.isFinite(value));

  const mutation = useMutation({
    mutationFn: (input: ClosingInput) => close({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      toast.success("Day closed");
      await router.invalidate();
    },
    onError: () => setFormError("The closing could not be saved. Check your connection and try again."),
  });

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = closingSchema.safeParse({
      branchId,
      date,
      countedCash: counted.cash,
      countedCard: counted.card,
      countedTransfer: counted.bankTransfer,
      notes,
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <h2 className="font-bold">Count the money</h2>
      <Field label="Cash counted in the till (₦)" htmlFor="closing-cash" error={errors["countedCash"]}>
        <Input id="closing-cash" type="number" inputMode="decimal" min="0" step="0.01" value={cash} onChange={(e) => setCash(e.target.value)} placeholder="0.00" className="h-10" />
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Card machine total (₦)" htmlFor="closing-card" error={errors["countedCard"]}>
          <Input id="closing-card" type="number" inputMode="decimal" min="0" step="0.01" value={card} onChange={(e) => setCard(e.target.value)} placeholder="0.00" className="h-10" />
        </Field>
        <Field label="Transfers received (₦)" htmlFor="closing-transfer" error={errors["countedTransfer"]}>
          <Input id="closing-transfer" type="number" inputMode="decimal" min="0" step="0.01" value={transfer} onChange={(e) => setTransfer(e.target.value)} placeholder="0.00" className="h-10" />
        </Field>
      </div>
      <Field label="Notes" htmlFor="closing-notes" error={errors["notes"]} hint="Optional: explain any difference.">
        <Input id="closing-notes" value={notes} maxLength={500} onChange={(e) => setNotes(e.target.value)} />
      </Field>
      <div className="flex items-center justify-between rounded-lg bg-muted px-3 py-2.5 text-sm">
        <span className="font-medium">Difference</span>
        {complete ? <Difference value={closingDifference(expected, counted).total} /> : <span className="text-muted-foreground">Enter all three amounts (0 if none)</span>}
      </div>
      <FormError message={formError} />
      <Button type="submit" size="lg" disabled={mutation.isPending}>
        <ClipboardCheck aria-hidden /> {mutation.isPending ? "Closing…" : "Close the day"}
      </Button>
    </form>
  );
}
