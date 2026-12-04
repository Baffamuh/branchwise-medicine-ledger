
CREATE VIEW public.stock_overview WITH (security_invoker = true) AS
SELECT
  l.product_id,
  l.branch_id,
  p.brand_name,
  p.generic_name,
  p.category,
  p.sku,
  p.pack_size,
  p.selling_price,
  p.reorder_threshold,
  p.is_active,
  br.name AS branch_name,
  l.available,
  l.expired,
  l.next_expiry,
  (l.available <= p.reorder_threshold) AS is_low,
  (l.next_expiry IS NOT NULL AND l.next_expiry <= public.today_lagos() + 90) AS expiring_soon
FROM public.stock_levels l
JOIN public.products p ON p.id = l.product_id
JOIN public.branches br ON br.id = l.branch_id;
GRANT SELECT ON public.stock_overview TO authenticated, service_role;

CREATE VIEW public.product_overview WITH (security_invoker = true) AS
SELECT
  p.*,
  COALESCE((SELECT SUM(l.available) FROM public.stock_levels l WHERE l.product_id = p.id), 0)::integer AS total_available
FROM public.products p;
GRANT SELECT ON public.product_overview TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.sales_summary(_from timestamptz, _to timestamptz, _branch_id uuid DEFAULT NULL)
RETURNS TABLE (total numeric, sale_count integer, items_sold integer)
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  SELECT COALESCE(SUM(s.total), 0), COUNT(*)::integer, COALESCE(SUM(s.item_count), 0)::integer
  FROM public.sales s
  WHERE s.created_at >= _from AND s.created_at < _to
    AND (_branch_id IS NULL OR s.branch_id = _branch_id)
$$;
REVOKE EXECUTE ON FUNCTION public.sales_summary(timestamptz, timestamptz, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.sales_summary(timestamptz, timestamptz, uuid) TO authenticated, service_role;
