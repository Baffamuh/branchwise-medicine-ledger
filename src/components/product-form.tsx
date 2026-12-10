import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Field, FormError, fieldErrors } from "@/components/field";
import { ScanButton } from "@/components/scan-button";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { saveProduct, type Product } from "@/lib/products.functions";
import { productSchema, type ProductInput } from "@/lib/schemas";

type Draft = {
  brandName: string;
  genericName: string;
  category: string;
  sku: string;
  barcode: string;
  packSize: string;
  sellingPrice: string;
  reorderThreshold: string;
  isActive: boolean;
};

const blank: Draft = {
  brandName: "",
  genericName: "",
  category: "",
  sku: "",
  barcode: "",
  packSize: "",
  sellingPrice: "",
  reorderThreshold: "",
  isActive: true,
};

const toDraft = (product: Product): Draft => ({
  brandName: product.brandName,
  genericName: product.genericName,
  category: product.category,
  sku: product.sku,
  barcode: product.barcode,
  packSize: product.packSize,
  sellingPrice: String(product.sellingPrice),
  reorderThreshold: String(product.reorderThreshold),
  isActive: product.isActive,
});

export function ProductDialog({
  product,
  categories,
  open,
  onOpenChange,
}: {
  product: Product | null;
  categories: string[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{product ? "Edit product" : "Add product"}</DialogTitle>
          <DialogDescription>
            {product ? "Change the details of this medicine." : "Add a medicine to the product list. Stock is received separately."}
          </DialogDescription>
        </DialogHeader>
        {open ? (
          <ProductForm key={product?.id ?? "new"} product={product} categories={categories} onDone={() => onOpenChange(false)} />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function ProductForm({ product, categories, onDone }: { product: Product | null; categories: string[]; onDone: () => void }) {
  const router = useRouter();
  const save = useServerFn(saveProduct);
  const [draft, setDraft] = useState<Draft>(product ? toDraft(product) : blank);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const mutation = useMutation({
    mutationFn: (input: ProductInput) => save({ data: input }),
    onSuccess: async (result) => {
      if (!result.ok) {
        setFormError(result.error);
        return;
      }
      toast.success(product ? "Product updated" : "Product added");
      await router.invalidate();
      onDone();
    },
    onError: () => setFormError("The product could not be saved. Check your connection and try again."),
  });

  const set = <K extends keyof Draft>(key: K, value: Draft[K]) => setDraft((prev) => ({ ...prev, [key]: value }));

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const parsed = productSchema.safeParse({
      ...(product ? { id: product.id } : {}),
      brandName: draft.brandName,
      genericName: draft.genericName,
      category: draft.category,
      sku: draft.sku,
      barcode: draft.barcode,
      packSize: draft.packSize,
      sellingPrice: draft.sellingPrice.trim() === "" ? Number.NaN : Number(draft.sellingPrice),
      reorderThreshold: draft.reorderThreshold.trim() === "" ? Number.NaN : Number(draft.reorderThreshold),
      isActive: draft.isActive,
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
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Brand name" htmlFor="brandName" error={errors["brandName"]}>
          <Input id="brandName" value={draft.brandName} maxLength={150} onChange={(e) => set("brandName", e.target.value)} placeholder="e.g. Emzor Paracetamol" />
        </Field>
        <Field label="Generic name" htmlFor="genericName" error={errors["genericName"]}>
          <Input id="genericName" value={draft.genericName} maxLength={150} onChange={(e) => set("genericName", e.target.value)} placeholder="e.g. Paracetamol 500mg" />
        </Field>
        <Field label="Category" htmlFor="category" error={errors["category"]}>
          <Input id="category" list="product-categories" value={draft.category} maxLength={80} onChange={(e) => set("category", e.target.value)} placeholder="e.g. Analgesics" />
          <datalist id="product-categories">
            {categories.map((category) => (
              <option key={category} value={category} />
            ))}
          </datalist>
        </Field>
        <Field label="SKU" htmlFor="sku" error={errors["sku"]} hint="A unique code for this product.">
          <Input id="sku" value={draft.sku} maxLength={60} onChange={(e) => set("sku", e.target.value.toUpperCase())} placeholder="e.g. PCM-500-TAB" className="font-mono uppercase" />
        </Field>
        <Field label="Barcode" htmlFor="barcode" error={errors["barcode"]} hint="Optional. Scan the pack or type the number under the bars." className="sm:col-span-2">
          <div className="flex gap-2">
            <Input
              id="barcode"
              value={draft.barcode}
              maxLength={60}
              inputMode="text"
              onChange={(e) => set("barcode", e.target.value.toUpperCase())}
              // A handheld scanner ends with Enter, which must not submit a half-filled form.
              onKeyDown={(e) => {
                if (e.key === "Enter") e.preventDefault();
              }}
              placeholder="e.g. 6151234567890"
              className="font-mono"
            />
            <ScanButton onScan={(code) => set("barcode", code.trim().toUpperCase())} />
          </div>
        </Field>
        <Field label="Pack size" htmlFor="packSize" error={errors["packSize"]}>
          <Input id="packSize" value={draft.packSize} maxLength={60} onChange={(e) => set("packSize", e.target.value)} placeholder="e.g. 10 x 10 tablets" />
        </Field>
        <Field label="Selling price (₦)" htmlFor="sellingPrice" error={errors["sellingPrice"]}>
          <Input id="sellingPrice" type="number" inputMode="decimal" min="0" step="0.01" value={draft.sellingPrice} onChange={(e) => set("sellingPrice", e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Reorder level" htmlFor="reorderThreshold" error={errors["reorderThreshold"]} hint="Alert when a branch has this many or fewer.">
          <Input id="reorderThreshold" type="number" inputMode="numeric" min="0" step="1" value={draft.reorderThreshold} onChange={(e) => set("reorderThreshold", e.target.value)} placeholder="0" />
        </Field>
        <div className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2.5 sm:self-start sm:mt-[1.6rem]">
          <label htmlFor="isActive" className="text-sm font-medium">
            Available for sale
          </label>
          <Switch id="isActive" checked={draft.isActive} onCheckedChange={(checked) => set("isActive", checked)} />
        </div>
      </div>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancel
        </Button>
        <Button type="submit" disabled={mutation.isPending}>
          {mutation.isPending ? "Saving…" : product ? "Save changes" : "Add product"}
        </Button>
      </DialogFooter>
    </form>
  );
}
