import { useEffect, useMemo, useRef, useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Banknote, Building2, CreditCard, Landmark, Minus, Plus, ShoppingCart, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";

import { BranchSelect } from "@/components/branch-select";
import { FormError } from "@/components/field";
import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { ScanButton } from "@/components/scan-button";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useScanner } from "@/hooks/use-scanner";
import { normalizeCode } from "@/lib/barcode";
import { listBranches } from "@/lib/branches.functions";
import { listCustomers } from "@/lib/customers.functions";
import { formatDay, formatNaira } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { findByCode, listStock } from "@/lib/inventory.functions";
import { addToCart, cartCount, cartTotal, changeDue, lineTotal, removeFromCart, setQuantity, stockProblems, type CartLine } from "@/lib/pos";
import { checkout } from "@/lib/sales.functions";
import type { CheckoutInput } from "@/lib/schemas";
import { compact, readUuid } from "@/lib/search";
import { PAYMENT_LABELS, isAdmin, type PaymentMethod } from "@/lib/types";

type Search = { branch?: string };

export const Route = createFileRoute("/_authenticated/pos")({
  validateSearch: (search: Record<string, unknown>): Search => compact<Search>({ branch: readUuid(search, "branch") }),
  loader: () => listBranches(),
  head: () => pageHead("Sell", "Record a sale: pick the branch, add products and take payment."),
  component: PosPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

const PAYMENT_ICONS: Record<PaymentMethod, typeof Banknote> = { cash: Banknote, card: CreditCard, bank_transfer: Landmark };
const METHODS: PaymentMethod[] = ["cash", "card", "bank_transfer"];

function PosPage() {
  const branches = Route.useLoaderData().filter((branch) => branch.isActive);
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const { me } = Route.useRouteContext();

  const branchId = branches.some((branch) => branch.id === search.branch) ? search.branch : branches[0]?.id;
  const [term, setTerm] = useState("");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [method, setMethod] = useState<PaymentMethod>("cash");
  const [tendered, setTendered] = useState("");
  const [customer, setCustomer] = useState("");
  const [savedCustomer, setSavedCustomer] = useState<{ id: string; phone: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadStock = useServerFn(listStock);
  const pay = useServerFn(checkout);
  const findCustomers = useServerFn(listCustomers);
  const findCode = useServerFn(findByCode);

  const customerTerm = customer.trim();
  const customerMatches = useQuery({
    queryKey: ["customer-search", customerTerm],
    queryFn: () => findCustomers({ data: { q: customerTerm, limit: 5 } }),
    enabled: customerTerm.length >= 2 && savedCustomer === null,
    staleTime: 30_000,
  });

  const stock = useQuery({
    queryKey: ["live", "pos-stock", branchId, term],
    queryFn: () => loadStock({ data: { branchId, q: term, sellableOnly: true, limit: 60 } }),
    enabled: Boolean(branchId),
    placeholderData: keepPreviousData,
  });

  // When stock changes elsewhere (another till, a new delivery), keep the cart's limits current.
  const rows = stock.data?.rows;
  useEffect(() => {
    if (!rows) return;
    setCart((lines) => {
      let changed = false;
      const next = lines.map((line) => {
        const row = rows.find((item) => item.productId === line.productId);
        if (!row || (row.available === line.available && row.sellingPrice === line.unitPrice)) return line;
        changed = true;
        return { ...line, available: row.available, unitPrice: row.sellingPrice };
      });
      return changed ? next : lines;
    });
  }, [rows]);

  const cartRef = useRef(cart);
  useEffect(() => {
    cartRef.current = cart;
  }, [cart]);

  const lookup = useMutation({
    mutationFn: (code: string) => findCode({ data: { code, ...(branchId ? { branchId } : {}) } }),
  });

  /** Adds the product whose barcode or SKU was scanned. Quiet when it came from the search box. */
  const handleCode = async (raw: string, quiet = false): Promise<boolean> => {
    const code = normalizeCode(raw);
    if (!code) {
      if (!quiet) toast.error("That code could not be read. Try again.");
      return false;
    }
    let match: Awaited<ReturnType<typeof findCode>>;
    try {
      match = await lookup.mutateAsync(code);
    } catch {
      toast.error("The product could not be looked up. Check your connection.");
      return false;
    }
    if (!match) {
      if (!quiet) toast.error(`No product has the code ${code}.`);
      return false;
    }
    const row = match.stock;
    if (!row || row.available <= 0) {
      toast.error(`${match.product.brandName} has no stock to sell at this branch.`);
      return true;
    }
    const inCart = cartRef.current.find((line) => line.productId === row.productId)?.quantity ?? 0;
    if (inCart >= row.available) {
      toast.warning(`All ${row.available} of ${row.brandName} in stock are already in the cart.`);
      return true;
    }
    setError(null);
    setCart((lines) =>
      addToCart(lines, {
        productId: row.productId,
        brandName: row.brandName,
        genericName: row.genericName,
        packSize: row.packSize,
        sku: row.sku,
        unitPrice: row.sellingPrice,
        available: row.available,
      }),
    );
    toast.success(`${row.brandName} added to cart`);
    return true;
  };
  useScanner((code) => void handleCode(code), Boolean(branchId));

  const total = cartTotal(cart);
  const count = cartCount(cart);
  const problems = useMemo(() => stockProblems(cart), [cart]);
  const cash = tendered.trim() === "" ? null : Number(tendered);
  const change = method === "cash" && cash !== null ? changeDue(total, cash) : null;
  const cashShort = method === "cash" && cash !== null && change === null;

  const mutation = useMutation({
    mutationFn: (input: CheckoutInput) => pay({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setError(result.error);
        await Promise.all([stock.refetch(), router.invalidate()]);
        return;
      }
      toast.success("Sale completed");
      setCart([]);
      setTendered("");
      setCustomer("");
      setSavedCustomer(null);
      await navigate({ to: "/sales/$saleId", params: { saleId: result.saleId } });
    },
    onError: () => setError("The sale could not be saved. Check your connection and try again."),
  });

  const submit = () => {
    setError(null);
    if (!branchId) return setError("Choose a branch first.");
    if (cart.length === 0) return setError("Add at least one product to the cart.");
    if (problems.length > 0) return setError(problems[0] ?? "Some quantities are above the stock available.");
    if (cashShort) return setError("The cash received is less than the total.");
    const name = customer.trim();
    mutation.mutate({
      branchId,
      paymentMethod: method,
      items: cart.map((line) => ({ productId: line.productId, quantity: line.quantity })),
      ...(name ? { customerName: name } : {}),
      ...(savedCustomer ? { customerId: savedCustomer.id } : {}),
      ...(method === "cash" && cash !== null ? { amountTendered: cash } : {}),
    });
  };

  const changeBranch = (next: string | undefined) => {
    if (next === branchId) return;
    if (cart.length > 0) toast.info("Cart cleared: stock is counted per branch.");
    setCart([]);
    setError(null);
    void navigate({ to: ".", search: compact<Search>({ branch: next }), replace: true });
  };

  if (branches.length === 0) {
    return (
      <>
        <PageHeader title="Sell" />
        <EmptyState icon={<Building2 className="size-9" aria-hidden />} title="No branch to sell from yet">
          {isAdmin(me.roles) ? (
            <>
              Add your first branch, then receive stock into it.{" "}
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

  return (
    <>
      <PageHeader title="Sell" description="Stock is taken from the batch that expires first. Expired stock cannot be sold." />

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <section aria-label="Products" className="min-w-0">
          <div className="mb-4 flex flex-col gap-3 sm:flex-row">
            <BranchSelect branches={branches} value={branchId} onChange={changeBranch} />
            <div className="flex min-w-0 flex-1 gap-2">
              <SearchInput label="Search products to sell" placeholder="Search or scan a barcode" value={term} onChange={setTerm} autoFocus onEnter={(text) => handleCode(text, true)} />
              <ScanButton continuous onScan={(code) => void handleCode(code)} />
            </div>
          </div>

          {stock.isPending ? (
            <p className="py-10 text-center text-sm text-muted-foreground">Loading products…</p>
          ) : stock.isError ? (
            <p className="py-10 text-center text-sm text-destructive">Products could not be loaded. Check your connection.</p>
          ) : stock.data.rows.length === 0 ? (
            <EmptyState icon={<ShoppingCart className="size-9" aria-hidden />} title={term ? "No product matches" : "No stock at this branch yet"}>
              {term ? "Try a different search." : "Receive stock into this branch under Inventory to start selling."}
            </EmptyState>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {stock.data.rows.map((row) => {
                const inCart = cart.find((line) => line.productId === row.productId)?.quantity ?? 0;
                const soldOut = row.available <= 0;
                const maxed = inCart >= row.available;
                return (
                  <li key={row.productId}>
                    <button
                      type="button"
                      disabled={soldOut || maxed}
                      aria-label={`Add ${row.brandName} to cart`}
                      onClick={() => {
                        setError(null);
                        setCart((lines) =>
                          addToCart(lines, {
                            productId: row.productId,
                            brandName: row.brandName,
                            genericName: row.genericName,
                            packSize: row.packSize,
                            sku: row.sku,
                            unitPrice: row.sellingPrice,
                            available: row.available,
                          }),
                        );
                      }}
                      className="flex h-full w-full flex-col rounded-xl border bg-card p-4 text-left shadow-card transition hover:border-primary hover:shadow-md focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden disabled:cursor-not-allowed disabled:opacity-60 disabled:hover:border-border"
                    >
                      <span className="flex items-start justify-between gap-2">
                        <span className="min-w-0">
                          <span className="block truncate font-bold">{row.brandName}</span>
                          <span className="block truncate text-xs text-muted-foreground">{row.genericName}</span>
                        </span>
                        {inCart > 0 ? <Pill tone="info">{inCart} in cart</Pill> : null}
                      </span>
                      <span className="mt-1 text-xs text-muted-foreground">
                        {row.packSize} · <span className="font-mono">{row.sku}</span>
                      </span>
                      <span className="mt-3 flex items-end justify-between gap-2">
                        <span className="tabular text-lg font-extrabold text-primary">{formatNaira(row.sellingPrice)}</span>
                        {soldOut ? (
                          <Pill tone="bad">{row.expired > 0 ? "Expired only" : "Out of stock"}</Pill>
                        ) : (
                          <Pill tone={row.isLow ? "warn" : "ok"}>{row.available} in stock</Pill>
                        )}
                      </span>
                      {row.nextExpiry ? <span className="mt-1 text-[11px] text-muted-foreground">Next expiry {formatDay(row.nextExpiry)}</span> : null}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          {stock.data?.hasMore ? <p className="mt-3 text-sm text-muted-foreground">Showing the first 60 products. Search to find others.</p> : null}
        </section>

        <section id="cart" aria-label="Cart" className="lg:sticky lg:top-6 lg:self-start">
          <div className="rounded-xl border bg-card shadow-card">
            <div className="flex items-center justify-between border-b px-4 py-3">
              <h2 className="flex items-center gap-2 font-bold">
                <ShoppingCart className="size-4" aria-hidden /> Cart
              </h2>
              <span className="text-sm text-muted-foreground">
                {count} {count === 1 ? "item" : "items"}
              </span>
            </div>

            {cart.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-muted-foreground">Tap a product to add it to the cart.</p>
            ) : (
              <ul className="max-h-[22rem] divide-y overflow-y-auto">
                {cart.map((line) => (
                  <li key={line.productId} className="px-4 py-3">
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold">{line.brandName}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {formatNaira(line.unitPrice)} each · {line.available} in stock
                        </p>
                      </div>
                      <p className="tabular text-sm font-bold">{formatNaira(lineTotal(line))}</p>
                    </div>
                    <div className="mt-2 flex items-center gap-2">
                      <Button type="button" variant="outline" size="icon" className="size-8" aria-label={`Decrease ${line.brandName}`} onClick={() => setCart((lines) => setQuantity(lines, line.productId, line.quantity - 1))}>
                        <Minus aria-hidden />
                      </Button>
                      <Input
                        type="number"
                        inputMode="numeric"
                        min={1}
                        max={line.available}
                        aria-label={`Quantity of ${line.brandName}`}
                        value={line.quantity}
                        onChange={(event) => {
                          const value = Number(event.target.value);
                          if (Number.isFinite(value) && value >= 1) setCart((lines) => setQuantity(lines, line.productId, value));
                        }}
                        className="tabular h-8 w-16 text-center"
                      />
                      <Button type="button" variant="outline" size="icon" className="size-8" aria-label={`Increase ${line.brandName}`} disabled={line.quantity >= line.available} onClick={() => setCart((lines) => setQuantity(lines, line.productId, line.quantity + 1))}>
                        <Plus aria-hidden />
                      </Button>
                      <Button type="button" variant="ghost" size="icon" className="ml-auto size-8 text-destructive hover:text-destructive" aria-label={`Remove ${line.brandName}`} onClick={() => setCart((lines) => removeFromCart(lines, line.productId))}>
                        <Trash2 aria-hidden />
                      </Button>
                    </div>
                    {line.quantity > line.available ? (
                      <p role="alert" className="mt-1 text-xs font-medium text-destructive">
                        Only {line.available} left at this branch.
                      </p>
                    ) : null}
                  </li>
                ))}
              </ul>
            )}

            <div className="space-y-4 border-t px-4 py-4">
              <div className="flex items-baseline justify-between">
                <span className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">Total</span>
                <span className="tabular text-2xl font-extrabold text-primary" data-testid="cart-total">
                  {formatNaira(total)}
                </span>
              </div>

              <div>
                <p className="mb-1.5 text-sm font-medium">Payment</p>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Payment method">
                  {METHODS.map((value) => {
                    const Icon = PAYMENT_ICONS[value];
                    const active = method === value;
                    return (
                      <button
                        key={value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setMethod(value)}
                        className={`flex flex-col items-center gap-1 rounded-lg border px-2 py-2.5 text-xs font-semibold transition focus-visible:ring-3 focus-visible:ring-ring focus-visible:outline-hidden ${active ? "border-primary bg-primary text-primary-foreground" : "bg-card hover:bg-accent"}`}
                      >
                        <Icon className="size-4" aria-hidden />
                        {PAYMENT_LABELS[value]}
                      </button>
                    );
                  })}
                </div>
              </div>

              {method === "cash" ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <Label htmlFor="tendered" className="mb-1.5 block">
                      Cash received (₦)
                    </Label>
                    <Input id="tendered" type="number" inputMode="decimal" min="0" step="0.01" value={tendered} onChange={(event) => setTendered(event.target.value)} placeholder="Optional" aria-invalid={cashShort || undefined} />
                  </div>
                  <div>
                    <p className="mb-1.5 text-sm font-medium">Change</p>
                    <p className={`tabular flex h-9 items-center rounded-md border px-3 text-sm font-bold ${cashShort ? "border-destructive text-destructive" : "bg-muted"}`}>
                      {cashShort ? "Not enough" : change === null ? "—" : formatNaira(change)}
                    </p>
                  </div>
                </div>
              ) : null}

              <div>
                <Label htmlFor="customer" className="mb-1.5 block">
                  Customer name
                </Label>
                <Input
                  id="customer"
                  value={customer}
                  maxLength={120}
                  onChange={(event) => {
                    setCustomer(event.target.value);
                    setSavedCustomer(null);
                  }}
                  placeholder="Optional: type to find a saved customer"
                />
                {savedCustomer ? (
                  <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-success">
                    <UserCheck className="size-3.5" aria-hidden /> Saved customer{savedCustomer.phone ? ` · ${savedCustomer.phone}` : ""}
                  </p>
                ) : customerMatches.data && customerMatches.data.customers.length > 0 && customerTerm.length >= 2 ? (
                  <ul className="mt-1.5 divide-y rounded-md border" aria-label="Saved customers">
                    {customerMatches.data.customers.map((match) => (
                      <li key={match.id}>
                        <button
                          type="button"
                          className="grid w-full grid-cols-[minmax(0,1fr)_auto] gap-2 px-3 py-2 text-left text-sm hover:bg-accent"
                          onClick={() => {
                            setCustomer(match.name);
                            setSavedCustomer({ id: match.id, phone: match.phone });
                          }}
                        >
                          <span className="truncate font-medium">{match.name}</span>
                          <span className="text-xs text-muted-foreground">{match.phone}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>

              <FormError message={error} />

              <Button type="button" size="lg" className="h-12 w-full text-base" disabled={mutation.isPending || cart.length === 0} onClick={submit}>
                {mutation.isPending ? "Completing sale…" : `Complete sale · ${formatNaira(total)}`}
              </Button>
            </div>
          </div>
        </section>
      </div>

      {cart.length > 0 ? (
        <a
          href="#cart"
          className="fixed inset-x-4 bottom-4 z-20 flex items-center justify-between rounded-full bg-primary px-5 py-3 text-sm font-bold text-primary-foreground shadow-lg lg:hidden"
        >
          <span>
            {count} {count === 1 ? "item" : "items"} in cart
          </span>
          <span className="tabular">{formatNaira(total)} · View cart</span>
        </a>
      ) : null}
    </>
  );
}
