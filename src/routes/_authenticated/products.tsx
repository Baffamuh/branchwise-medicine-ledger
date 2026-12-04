import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Pencil, Pill as PillIcon, Plus } from "lucide-react";

import { EmptyState, PageHeader, Pill } from "@/components/page-header";
import { ProductDialog } from "@/components/product-form";
import { RouteError, RouteNotFound } from "@/components/route-states";
import { SearchInput } from "@/components/search-input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { formatNaira } from "@/lib/format";
import { pageHead } from "@/lib/head";
import { listProducts, type Product } from "@/lib/products.functions";
import { compact, readParam } from "@/lib/search";
import { canManageStock } from "@/lib/types";

type Search = { q?: string; category?: string; status?: string };
const statusOf = (value: string | undefined) => (value === "inactive" || value === "all" ? value : "active");

export const Route = createFileRoute("/_authenticated/products")({
  validateSearch: (search: Record<string, unknown>): Search =>
    compact<Search>({
      q: readParam(search, "q"),
      category: readParam(search, "category"),
      status: readParam(search, "status", 10),
    }),
  loaderDeps: ({ search }) => ({ q: search.q, category: search.category, status: search.status }),
  loader: ({ deps }) => listProducts({ data: { q: deps.q, category: deps.category, status: statusOf(deps.status) } }),
  head: () => pageHead("Products", "Add, edit and search the medicines the pharmacy sells."),
  component: ProductsPage,
  errorComponent: RouteError,
  notFoundComponent: RouteNotFound,
});

function ProductsPage() {
  const { products, categories, hasMore } = Route.useLoaderData();
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  const { me } = Route.useRouteContext();
  const canEdit = canManageStock(me.roles);
  const [dialog, setDialog] = useState<{ open: boolean; product: Product | null }>({ open: false, product: null });

  const update = (patch: { [K in keyof Search]?: string | undefined }) =>
    void navigate({ to: ".", search: (prev) => compact<Search>({ ...prev, ...patch }), replace: true });

  const filtered = Boolean(search.q || search.category || search.status);

  return (
    <>
      <PageHeader
        title="Products"
        description="The medicines you sell, with their prices and reorder levels."
        actions={
          canEdit ? (
            <Button onClick={() => setDialog({ open: true, product: null })}>
              <Plus aria-hidden /> Add product
            </Button>
          ) : null
        }
      />

      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput label="Search products" placeholder="Search by brand, generic name or SKU" value={search.q ?? ""} onChange={(q) => update({ q })} />
        <Select value={search.category ?? "all"} onValueChange={(value) => update({ category: value === "all" ? undefined : value })}>
          <SelectTrigger aria-label="Category" className="h-10 w-full bg-card sm:w-48">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">All categories</SelectItem>
            {categories.map((category) => (
              <SelectItem key={category} value={category}>
                {category}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusOf(search.status)} onValueChange={(value) => update({ status: value === "active" ? undefined : value })}>
          <SelectTrigger aria-label="Status" className="h-10 w-full bg-card sm:w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="active">For sale</SelectItem>
            <SelectItem value="inactive">Not for sale</SelectItem>
            <SelectItem value="all">All products</SelectItem>
          </SelectContent>
        </Select>
      </div>

      {products.length === 0 ? (
        <EmptyState icon={<PillIcon className="size-9" aria-hidden />} title={filtered ? "No products match" : "No products yet"}>
          {filtered ? "Try a different search or filter." : canEdit ? "Add your first medicine to start receiving stock and selling." : "A manager needs to add products first."}
        </EmptyState>
      ) : (
        <div className="overflow-x-auto rounded-xl border bg-card shadow-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Product</TableHead>
                <TableHead>SKU</TableHead>
                <TableHead className="hidden md:table-cell">Category</TableHead>
                <TableHead className="hidden md:table-cell">Pack size</TableHead>
                <TableHead className="text-right">Price</TableHead>
                <TableHead className="text-right">In stock</TableHead>
                {canEdit ? <TableHead className="w-12" /> : null}
              </TableRow>
            </TableHeader>
            <TableBody>
              {products.map((product) => (
                <TableRow key={product.id} className={product.isActive ? "" : "opacity-60"}>
                  <TableCell>
                    <p className="font-semibold">{product.brandName}</p>
                    <p className="text-xs text-muted-foreground">{product.genericName}</p>
                    {product.isActive ? null : <Pill tone="muted">Not for sale</Pill>}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{product.sku}</TableCell>
                  <TableCell className="hidden md:table-cell">{product.category}</TableCell>
                  <TableCell className="hidden md:table-cell">{product.packSize}</TableCell>
                  <TableCell className="tabular text-right font-semibold whitespace-nowrap">{formatNaira(product.sellingPrice)}</TableCell>
                  <TableCell className="text-right">
                    <span className="tabular font-semibold">{product.totalAvailable}</span>
                    <p className="text-xs text-muted-foreground">reorder at {product.reorderThreshold}</p>
                  </TableCell>
                  {canEdit ? (
                    <TableCell>
                      <Button variant="ghost" size="icon" aria-label={`Edit ${product.brandName}`} onClick={() => setDialog({ open: true, product })}>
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
      {hasMore ? <p className="mt-3 text-sm text-muted-foreground">Showing the first 100 products. Search to narrow the list.</p> : null}

      <ProductDialog product={dialog.product} categories={categories} open={dialog.open} onOpenChange={(open) => setDialog((prev) => ({ ...prev, open }))} />
    </>
  );
}
