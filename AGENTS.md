<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `add_connector` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules

- Pages read through route loaders and refresh with `router.invalidate()` after writes; TanStack Query is only for client-only fetches (keys starting `["live", ...]` refresh on live events). Why: the template has no SSR query hydration, so `useSuspenseQuery` would refetch and mismatch on hydration.
- Server functions that write return `{ ok: true } | { ok: false, error }` (`Result` in `src/lib/types.ts`) instead of throwing. Why: staff must see the reason (duplicate SKU, not enough stock) next to the form.
- Stock only decreases inside the `checkout_sale` database function (FEFO, skips expired batches, locks rows). Never update `stock_batches.quantity_remaining` from app code. Why: two tills must not oversell the same batch.
- Prices and totals are computed in the database at checkout from `products.selling_price`; the cart's figures are display only. Why: the browser is not trusted with money.
- "Today" and day boundaries use Africa/Lagos (`today_lagos()` in SQL, `todayInLagos()` in `src/lib/format.ts`). A batch expiring today counts as expired.
- Roles live in `public.user_roles` (admin, manager, cashier); the first admin and invited staff get roles through `invitations` applied in the sign-in hook in `src/integrations/auth/auth.server.ts`. Never add self-promotion.
- Search params are validated by hand with `readParam`/`compact` from `src/lib/search.ts`. Why: `@tanstack/zod-adapter` targets zod 3 and the project uses zod 4.
- Route files export only `Route`; shared components live in `src/components/`.
- Owner reports come from the `owner_report` database function, which refuses non-admins itself; cost of sales is `sale_item_batches.quantity × stock_batches.purchase_cost`. Report maths shown in the UI or the CSV lives in `src/lib/reports.ts`. Why: profit figures must stay private to the owner and agree between screen and download.
- Images the app shows (logo, favicon) are plain files in `public/` referenced by root path (`/logo-512.png`), not `.asset.json` pointers. Why: the owner also hosts the app on Vercel, where `/__l5e/assets-v1/` URLs do not exist.
- Scanned codes are resolved by the `findByCode` server function (exact match on `products.barcode`, then `products.sku`), never by filtering the visible list; code cleaning and handheld-scanner detection live in `src/lib/barcode.ts`. Why: the list is paged, so a scanned product may not be loaded.
