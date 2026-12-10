import { useState } from "react";
import { keepPreviousData, useMutation, useQuery } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Check } from "lucide-react";
import { toast } from "sonner";

import { BranchSelect } from "@/components/branch-select";
import { DatePicker } from "@/components/date-picker";
import { Field, FormError, fieldErrors } from "@/components/field";
import { ScanButton } from "@/components/scan-button";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Branch } from "@/lib/branches.functions";
import { addDays, todayInLagos } from "@/lib/format";
import { useScanner } from "@/hooks/use-scanner";
import { normalizeCode } from "@/lib/barcode";
import { findByCode, receiveStock } from "@/lib/inventory.functions";
import { searchProducts, type ProductOption } from "@/lib/products.functions";
import { receiveStockSchema, type ReceiveStockInput } from "@/lib/schemas";
import { listSuppliers } from "@/lib/suppliers.functions";

const NO_SUPPLIER = "none";

export function ReceiveStockDialog({
  branches,
  defaultBranchId,
  open,
  onOpenChange,
}: {
  branches: Branch[];
  defaultBranchId: string | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>Receive stock</DialogTitle>
          <DialogDescription>Record a batch delivered to a branch. It becomes available to sell straight away.</DialogDescription>
        </DialogHeader>
        {open ? <ReceiveForm branches={branches} defaultBranchId={defaultBranchId} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ReceiveForm({ branches, defaultBranchId, onDone }: { branches: Branch[]; defaultBranchId: string | undefined; onDone: () => void }) {
  const router = useRouter();
  const receive = useServerFn(receiveStock);
  const search = useServerFn(searchProducts);
  const loadSuppliers = useServerFn(listSuppliers);
  const findCode = useServerFn(findByCode);
  const active = branches.filter((branch) => branch.isActive);

  const [term, setTerm] = useState("");
  const [product, setProduct] = useState<ProductOption | null>(null);
  const [branchId, setBranchId] = useState<string | undefined>(
    active.some((branch) => branch.id === defaultBranchId) ? defaultBranchId : active.length === 1 ? active[0]?.id : undefined,
  );
  const [batchNumber, setBatchNumber] = useState("");
  const [quantity, setQuantity] = useState("");
  const [purchaseCost, setPurchaseCost] = useState("");
  const [expiryDate, setExpiryDate] = useState<string | undefined>();
  const [supplierId, setSupplierId] = useState<string | undefined>();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const options = useQuery({
    queryKey: ["product-search", term],
    queryFn: () => search({ data: { q: term } }),
    placeholderData: keepPreviousData,
    enabled: product === null,
  });

  const suppliers = useQuery({ queryKey: ["suppliers"], queryFn: () => loadSuppliers() });
  const activeSuppliers = (suppliers.data ?? []).filter((supplier) => supplier.isActive);

  const mutation = useMutation({
    mutationFn: (input: ReceiveStockInput) => receive({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      toast.success("Stock received");
      await router.invalidate();
      onDone();
    },
    onError: () => setFormError("The stock could not be saved. Check your connection and try again."),
  });

  const lookup = useMutation({ mutationFn: (code: string) => findCode({ data: { code } }) });

  /** Picks the product whose barcode or SKU was scanned. Quiet when it came from the search box. */
  const handleCode = async (raw: string, quiet = false): Promise<boolean> => {
    const code = normalizeCode(raw);
    if (!code) {
      if (!quiet) toast.error("That code could not be read. Try again.");
      return false;
    }
    try {
      const match = await lookup.mutateAsync(code);
      if (!match) {
        if (!quiet) toast.error(`No product has the code ${code}. Add it under Products first.`);
        return false;
      }
      setProduct(match.product);
      setErrors((prev) => ({ ...prev, productId: "" }));
      return true;
    } catch {
      toast.error("The product could not be looked up. Check your connection.");
      return false;
    }
  };
  useScanner((code) => void handleCode(code));

  const tomorrow = addDays(todayInLagos(), 1);
  const num = (value: string) => (value.trim() === "" ? Number.NaN : Number(value));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = receiveStockSchema.safeParse({
      productId: product?.id ?? "",
      branchId: branchId ?? "",
      batchNumber,
      quantity: num(quantity),
      purchaseCost: num(purchaseCost),
      expiryDate: expiryDate ?? "",
      ...(supplierId ? { supplierId } : {}),
    });
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    if (parsed.data.expiryDate < tomorrow) {
      setErrors({ expiryDate: "This batch has already expired and cannot be received" });
      return;
    }
    setErrors({});
    mutation.mutate(parsed.data);
  };

  if (active.length === 0) {
    return <p className="text-sm text-muted-foreground">Add a branch first. Stock is always received into a branch.</p>;
  }

  return (
    <form onSubmit={submit} noValidate className="grid gap-4">
      <Field label="Product" htmlFor="receive-product" error={errors["productId"]}>
        {product ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border bg-secondary/50 px-3 py-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold">{product.brandName}</p>
              <p className="truncate text-xs text-muted-foreground">
                {product.genericName} · {product.packSize} · <span className="font-mono">{product.sku}</span>
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" id="receive-product" onClick={() => setProduct(null)}>
              Change
            </Button>
          </div>
        ) : (
          <div className="rounded-lg border">
            <div className="flex gap-2 p-2">
              <SearchInput label="Search for a product" placeholder="Search or scan a barcode" value={term} onChange={setTerm} onEnter={(text) => handleCode(text, true)} />
              <ScanButton onScan={(code) => void handleCode(code)} />
            </div>
            <ul className="max-h-44 overflow-y-auto border-t" aria-label="Matching products">
              {(options.data ?? []).map((option) => (
                <li key={option.id}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-accent"
                    onClick={() => setProduct(option)}
                  >
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{option.brandName}</span>
                      <span className="block truncate text-xs text-muted-foreground">
                        {option.genericName} · {option.packSize}
                      </span>
                    </span>
                    <span className="shrink-0 font-mono text-xs text-muted-foreground">{option.sku}</span>
                  </button>
                </li>
              ))}
              {options.data && options.data.length === 0 ? (
                <li className="px-3 py-3 text-sm text-muted-foreground">
                  {term ? "No product matches. Add it under Products first." : "No products yet. Add one under Products first."}
                </li>
              ) : null}
              {options.isPending ? <li className="px-3 py-3 text-sm text-muted-foreground">Loading products…</li> : null}
              {options.isError ? <li className="px-3 py-3 text-sm text-destructive">Products could not be loaded.</li> : null}
            </ul>
          </div>
        )}
      </Field>

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Branch" htmlFor="receive-branch" error={errors["branchId"]}>
          <BranchSelect id="receive-branch" branches={active} value={branchId} onChange={setBranchId} className="h-10 w-full bg-card" />
        </Field>
        <Field label="Batch number" htmlFor="receive-batch" error={errors["batchNumber"]}>
          <Input id="receive-batch" value={batchNumber} maxLength={60} onChange={(e) => setBatchNumber(e.target.value.toUpperCase())} placeholder="As printed on the pack" className="h-10 font-mono uppercase" />
        </Field>
        <Field label="Quantity received" htmlFor="receive-quantity" error={errors["quantity"]} hint="Number of packs.">
          <Input id="receive-quantity" type="number" inputMode="numeric" min="1" step="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} placeholder="0" className="h-10" />
        </Field>
        <Field label="Purchase cost per pack (₦)" htmlFor="receive-cost" error={errors["purchaseCost"]}>
          <Input id="receive-cost" type="number" inputMode="decimal" min="0" step="0.01" value={purchaseCost} onChange={(e) => setPurchaseCost(e.target.value)} placeholder="0.00" className="h-10" />
        </Field>
        <Field label="Supplier" htmlFor="receive-supplier" hint={activeSuppliers.length === 0 ? "Optional. Add suppliers on the Suppliers screen." : "Optional."} className="sm:col-span-2">
          <Select value={supplierId ?? NO_SUPPLIER} onValueChange={(next) => setSupplierId(next === NO_SUPPLIER ? undefined : next)}>
            <SelectTrigger id="receive-supplier" className="h-10 w-full bg-card">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={NO_SUPPLIER}>No supplier chosen</SelectItem>
              {activeSuppliers.map((supplier) => (
                <SelectItem key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Expiry date" htmlFor="receive-expiry" error={errors["expiryDate"]} className="sm:col-span-2">
          <DatePicker id="receive-expiry" value={expiryDate} onChange={setExpiryDate} placeholder="Pick the expiry date" minDay={tomorrow} invalid={Boolean(errors["expiryDate"])} />
        </Field>
      </div>

      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          <Check aria-hidden /> {mutation.isPending ? "Saving…" : "Receive stock"}
        </Button>
      </DialogFooter>
    </form>
  );
}
