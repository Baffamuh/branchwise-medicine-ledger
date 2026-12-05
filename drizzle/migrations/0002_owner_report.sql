CREATE OR REPLACE FUNCTION public.owner_report(_from timestamptz, _to timestamptz, _branch_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE plpgsql STABLE SECURITY INVOKER SET search_path = public AS $$
DECLARE
  result jsonb;
BEGIN
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only the administrator can open reports.' USING ERRCODE = '42501';
  END IF;

  WITH s AS (
    SELECT id, branch_id, cashier_id, cashier_name, payment_method, total, item_count,
           (created_at AT TIME ZONE 'Africa/Lagos')::date AS day
    FROM public.sales
    WHERE created_at >= _from AND created_at < _to
      AND (_branch_id IS NULL OR branch_id = _branch_id)
  ),
  item_cost AS (
    SELECT si.id, si.sale_id, si.product_id, si.brand_name, si.sku, si.quantity, si.line_total,
           COALESCE((
             SELECT SUM(sib.quantity * sb.purchase_cost)
             FROM public.sale_item_batches sib
             JOIN public.stock_batches sb ON sb.id = sib.batch_id
             WHERE sib.sale_item_id = si.id
           ), 0) AS cost
    FROM public.sale_items si
    JOIN s ON s.id = si.sale_id
  ),
  sale_cost AS (
    SELECT sale_id, SUM(cost) AS cost FROM item_cost GROUP BY sale_id
  ),
  sc AS (
    SELECT s.*, COALESCE(c.cost, 0) AS cost
    FROM s LEFT JOIN sale_cost c ON c.sale_id = s.id
  )
  SELECT jsonb_build_object(
    'totals', (
      SELECT jsonb_build_object(
        'revenue', COALESCE(SUM(total), 0),
        'cost', COALESCE(SUM(cost), 0),
        'sale_count', COUNT(*),
        'items_sold', COALESCE(SUM(item_count), 0))
      FROM sc),
    'by_day', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('day', d.day, 'revenue', d.revenue, 'cost', d.cost, 'sale_count', d.n) ORDER BY d.day)
      FROM (SELECT day, SUM(total) AS revenue, SUM(cost) AS cost, COUNT(*) AS n FROM sc GROUP BY day) d), '[]'::jsonb),
    'by_branch', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', b.name, 'revenue', d.revenue, 'cost', d.cost, 'sale_count', d.n) ORDER BY d.revenue DESC)
      FROM (SELECT branch_id, SUM(total) AS revenue, SUM(cost) AS cost, COUNT(*) AS n FROM sc GROUP BY branch_id) d
      JOIN public.branches b ON b.id = d.branch_id), '[]'::jsonb),
    'by_cashier', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', d.name, 'revenue', d.revenue, 'cost', d.cost, 'sale_count', d.n) ORDER BY d.revenue DESC)
      FROM (SELECT cashier_id, MAX(cashier_name) AS name, SUM(total) AS revenue, SUM(cost) AS cost, COUNT(*) AS n FROM sc GROUP BY cashier_id) d), '[]'::jsonb),
    'by_payment', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('method', d.payment_method, 'revenue', d.revenue, 'sale_count', d.n) ORDER BY d.revenue DESC)
      FROM (SELECT payment_method, SUM(total) AS revenue, COUNT(*) AS n FROM sc GROUP BY payment_method) d), '[]'::jsonb),
    'top_products', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('name', d.name, 'sku', d.sku, 'quantity', d.quantity, 'revenue', d.revenue, 'cost', d.cost) ORDER BY d.revenue DESC)
      FROM (SELECT product_id, MAX(brand_name) AS name, MAX(sku) AS sku, SUM(quantity) AS quantity, SUM(line_total) AS revenue, SUM(cost) AS cost
            FROM item_cost GROUP BY product_id ORDER BY SUM(line_total) DESC LIMIT 20) d), '[]'::jsonb)
  ) INTO result;

  RETURN result;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.owner_report(timestamptz, timestamptz, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.owner_report(timestamptz, timestamptz, uuid) TO authenticated, service_role;