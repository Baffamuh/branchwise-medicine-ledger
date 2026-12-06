-- ---------- suppliers ----------
CREATE TABLE public.suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 150),
  contact_person text NOT NULL DEFAULT '' CHECK (char_length(contact_person) <= 120),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 40),
  email text NOT NULL DEFAULT '' CHECK (char_length(email) <= 255),
  address text NOT NULL DEFAULT '' CHECK (char_length(address) <= 250),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX suppliers_name_idx ON public.suppliers (lower(btrim(name)));
GRANT SELECT, INSERT, UPDATE ON public.suppliers TO authenticated;
GRANT ALL ON public.suppliers TO service_role;
ALTER TABLE public.suppliers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read suppliers" ON public.suppliers FOR SELECT TO authenticated USING (public.can_manage_stock(auth.uid()));
CREATE POLICY "Managers add suppliers" ON public.suppliers FOR INSERT TO authenticated WITH CHECK (public.can_manage_stock(auth.uid()));
CREATE POLICY "Managers edit suppliers" ON public.suppliers FOR UPDATE TO authenticated
  USING (public.can_manage_stock(auth.uid())) WITH CHECK (public.can_manage_stock(auth.uid()));

ALTER TABLE public.stock_batches ADD COLUMN supplier_id uuid REFERENCES public.suppliers(id);
CREATE INDEX stock_batches_supplier_idx ON public.stock_batches (supplier_id);

CREATE VIEW public.supplier_overview WITH (security_invoker = true) AS
SELECT
  s.id, s.name, s.contact_person, s.phone, s.email, s.address, s.is_active, s.created_at,
  COALESCE(t.batch_count, 0)::integer AS batch_count,
  COALESCE(t.total_packs, 0)::integer AS total_packs,
  COALESCE(t.total_value, 0)::numeric(14,2) AS total_value,
  t.last_received_at
FROM public.suppliers s
LEFT JOIN (
  SELECT supplier_id, COUNT(*) AS batch_count, SUM(quantity_received) AS total_packs,
         SUM(quantity_received * purchase_cost) AS total_value, MAX(received_at) AS last_received_at
  FROM public.stock_batches WHERE supplier_id IS NOT NULL GROUP BY supplier_id
) t ON t.supplier_id = s.id;
GRANT SELECT ON public.supplier_overview TO authenticated, service_role;

-- ---------- customers ----------
CREATE TABLE public.customers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 120),
  phone text NOT NULL DEFAULT '' CHECK (char_length(phone) <= 40),
  address text NOT NULL DEFAULT '' CHECK (char_length(address) <= 250),
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX customers_name_idx ON public.customers (lower(name));
CREATE UNIQUE INDEX customers_phone_idx ON public.customers (regexp_replace(phone, '\D', '', 'g'))
  WHERE regexp_replace(phone, '\D', '', 'g') <> '';
GRANT SELECT, INSERT, UPDATE ON public.customers TO authenticated;
GRANT ALL ON public.customers TO service_role;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read customers" ON public.customers FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Staff add customers" ON public.customers FOR INSERT TO authenticated
  WITH CHECK (public.is_staff(auth.uid()) AND created_by = auth.uid());
CREATE POLICY "Managers edit customers" ON public.customers FOR UPDATE TO authenticated
  USING (public.can_manage_stock(auth.uid())) WITH CHECK (public.can_manage_stock(auth.uid()));

ALTER TABLE public.sales ADD COLUMN customer_id uuid REFERENCES public.customers(id);
CREATE INDEX sales_customer_idx ON public.sales (customer_id, created_at DESC);

CREATE VIEW public.customer_overview WITH (security_invoker = true) AS
SELECT
  c.id, c.name, c.phone, c.address, c.notes, c.created_at,
  COALESCE(t.sale_count, 0)::integer AS sale_count,
  COALESCE(t.total_spent, 0)::numeric(14,2) AS total_spent,
  t.last_sale_at
FROM public.customers c
LEFT JOIN (
  SELECT customer_id, COUNT(*) AS sale_count, SUM(total) AS total_spent, MAX(created_at) AS last_sale_at
  FROM public.sales WHERE customer_id IS NOT NULL GROUP BY customer_id
) t ON t.customer_id = c.id;
GRANT SELECT ON public.customer_overview TO authenticated, service_role;

-- ---------- expenses ----------
CREATE TABLE public.expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 60),
  description text NOT NULL DEFAULT '' CHECK (char_length(description) <= 250),
  amount numeric(12,2) NOT NULL CHECK (amount > 0),
  expense_date date NOT NULL,
  recorded_by uuid NOT NULL,
  recorded_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX expenses_date_idx ON public.expenses (expense_date DESC);
CREATE INDEX expenses_branch_date_idx ON public.expenses (branch_id, expense_date DESC);
CREATE INDEX expenses_recorded_by_idx ON public.expenses (recorded_by);
GRANT SELECT, INSERT, DELETE ON public.expenses TO authenticated;
GRANT ALL ON public.expenses TO service_role;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admin reads all expenses, managers their own" ON public.expenses FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin') OR (public.can_manage_stock(auth.uid()) AND recorded_by = auth.uid()));
CREATE POLICY "Managers record expenses" ON public.expenses FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_stock(auth.uid()) AND recorded_by = auth.uid());
CREATE POLICY "Admins delete expenses" ON public.expenses FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

CREATE OR REPLACE FUNCTION public.validate_expense()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.expense_date > public.today_lagos() THEN
    RAISE EXCEPTION 'An expense cannot be dated in the future';
  END IF;
  NEW.created_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER expenses_validate BEFORE INSERT ON public.expenses
  FOR EACH ROW EXECUTE FUNCTION public.validate_expense();

-- Totals of the expenses the caller is allowed to see (row-level security applies).
CREATE OR REPLACE FUNCTION public.expense_summary(_from date, _to date, _branch_id uuid DEFAULT NULL)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH e AS (
    SELECT category, amount FROM public.expenses
    WHERE expense_date >= _from AND expense_date <= _to
      AND (_branch_id IS NULL OR branch_id = _branch_id)
  )
  SELECT jsonb_build_object(
    'total', COALESCE((SELECT SUM(amount) FROM e), 0),
    'count', (SELECT COUNT(*) FROM e),
    'by_category', COALESCE((
      SELECT jsonb_agg(jsonb_build_object('category', d.category, 'amount', d.amount, 'count', d.n) ORDER BY d.amount DESC)
      FROM (SELECT category, SUM(amount) AS amount, COUNT(*) AS n FROM e GROUP BY category) d), '[]'::jsonb)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.expense_summary(date, date, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.expense_summary(date, date, uuid) TO authenticated, service_role;

-- ---------- checkout: now also links a saved customer ----------
DROP FUNCTION public.checkout_sale(uuid, public.payment_method, jsonb, text, numeric);

CREATE FUNCTION public.checkout_sale(
  _branch_id uuid,
  _payment_method public.payment_method,
  _items jsonb,
  _customer_name text DEFAULT NULL,
  _amount_tendered numeric DEFAULT NULL,
  _customer_id uuid DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  _uid uuid := auth.uid();
  _today date := public.today_lagos();
  _sale_id uuid;
  _item_id uuid;
  _total numeric(12,2) := 0;
  _count integer := 0;
  _line numeric(12,2);
  _need integer;
  _take integer;
  _cashier text;
  _customer text := NULLIF(left(btrim(COALESCE(_customer_name, '')), 120), '');
  _item record;
  _batch record;
  _prod public.products%ROWTYPE;
BEGIN
  IF _uid IS NULL OR NOT public.is_staff(_uid) THEN
    RAISE EXCEPTION 'You do not have permission to record sales';
  END IF;
  IF NOT EXISTS (SELECT 1 FROM public.branches WHERE id = _branch_id AND is_active) THEN
    RAISE EXCEPTION 'Select an active branch before checking out';
  END IF;
  IF _items IS NULL OR jsonb_typeof(_items) <> 'array' OR jsonb_array_length(_items) = 0 THEN
    RAISE EXCEPTION 'The cart is empty';
  END IF;
  IF jsonb_array_length(_items) > 200 THEN
    RAISE EXCEPTION 'Too many lines in one sale';
  END IF;
  IF _customer_id IS NOT NULL THEN
    SELECT name INTO _customer FROM public.customers WHERE id = _customer_id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'That customer could not be found. Choose the customer again';
    END IF;
  END IF;

  SELECT COALESCE(NULLIF(btrim(display_name), ''), email, 'Staff') INTO _cashier
  FROM public.staff_profiles WHERE user_id = _uid;

  INSERT INTO public.sales (reference, branch_id, cashier_id, cashier_name, customer_id, customer_name, payment_method, amount_tendered)
  VALUES (
    'UAS-' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYMMDD') || '-' || lpad(nextval('public.sale_reference_seq')::text, 6, '0'),
    _branch_id, _uid, COALESCE(_cashier, 'Staff'),
    _customer_id, _customer,
    _payment_method, _amount_tendered
  ) RETURNING id INTO _sale_id;

  FOR _item IN
    SELECT (e->>'product_id')::uuid AS product_id, SUM((e->>'quantity')::integer)::integer AS quantity
    FROM jsonb_array_elements(_items) e
    GROUP BY 1 ORDER BY 1
  LOOP
    IF _item.product_id IS NULL OR _item.quantity IS NULL OR _item.quantity <= 0 THEN
      RAISE EXCEPTION 'Every cart line needs a product and a quantity above zero';
    END IF;

    SELECT * INTO _prod FROM public.products WHERE id = _item.product_id AND is_active;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'A product in the cart is no longer available for sale';
    END IF;

    _line := _prod.selling_price * _item.quantity;
    INSERT INTO public.sale_items (sale_id, product_id, brand_name, generic_name, sku, pack_size, unit_price, quantity, line_total)
    VALUES (_sale_id, _prod.id, _prod.brand_name, _prod.generic_name, _prod.sku, _prod.pack_size, _prod.selling_price, _item.quantity, _line)
    RETURNING id INTO _item_id;

    _need := _item.quantity;
    FOR _batch IN
      SELECT id, batch_number, expiry_date, quantity_remaining
      FROM public.stock_batches
      WHERE product_id = _prod.id AND branch_id = _branch_id
        AND quantity_remaining > 0 AND expiry_date > _today
      ORDER BY expiry_date ASC, received_at ASC, id ASC
      FOR UPDATE
    LOOP
      EXIT WHEN _need = 0;
      _take := LEAST(_need, _batch.quantity_remaining);
      UPDATE public.stock_batches SET quantity_remaining = quantity_remaining - _take WHERE id = _batch.id;
      INSERT INTO public.sale_item_batches (sale_item_id, batch_id, batch_number, expiry_date, quantity)
      VALUES (_item_id, _batch.id, _batch.batch_number, _batch.expiry_date, _take);
      _need := _need - _take;
    END LOOP;

    IF _need > 0 THEN
      RAISE EXCEPTION 'Not enough stock for % at this branch: % available, % requested',
        _prod.brand_name, _item.quantity - _need, _item.quantity;
    END IF;

    _total := _total + _line;
    _count := _count + _item.quantity;
  END LOOP;

  IF _payment_method = 'cash' AND _amount_tendered IS NOT NULL AND _amount_tendered < _total THEN
    RAISE EXCEPTION 'Cash received is less than the total';
  END IF;

  UPDATE public.sales SET total = _total, item_count = _count WHERE id = _sale_id;
  RETURN _sale_id;
END $$;

REVOKE EXECUTE ON FUNCTION public.checkout_sale(uuid, public.payment_method, jsonb, text, numeric, uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.checkout_sale(uuid, public.payment_method, jsonb, text, numeric, uuid) TO authenticated, service_role;

NOTIFY pgrst, 'reload schema';