
CREATE TYPE public.app_role AS ENUM ('admin', 'manager', 'cashier');
CREATE TYPE public.payment_method AS ENUM ('cash', 'card', 'bank_transfer');

-- ---------- roles ----------
CREATE TABLE public.user_roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  role public.app_role NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (user_id, role)
);
GRANT SELECT, INSERT, DELETE ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.has_role(_user_id uuid, _role public.app_role)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role)
$$;
CREATE OR REPLACE FUNCTION public.is_staff(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id)
$$;
CREATE OR REPLACE FUNCTION public.can_manage_stock(_user_id uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role IN ('admin', 'manager'))
$$;
CREATE OR REPLACE FUNCTION public.today_lagos()
RETURNS date LANGUAGE sql STABLE SET search_path = public AS $$
  SELECT (now() AT TIME ZONE 'Africa/Lagos')::date
$$;

REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.is_staff(uuid) FROM public, anon;
REVOKE EXECUTE ON FUNCTION public.can_manage_stock(uuid) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.is_staff(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.can_manage_stock(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.today_lagos() TO authenticated, service_role;

CREATE POLICY "Users read own roles" ON public.user_roles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins grant roles" ON public.user_roles FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins remove roles" ON public.user_roles FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- ---------- staff profiles ----------
CREATE TABLE public.staff_profiles (
  user_id uuid PRIMARY KEY,
  email text,
  display_name text,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_sign_in_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.staff_profiles TO authenticated;
GRANT ALL ON public.staff_profiles TO service_role;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Read own profile or admin reads all" ON public.staff_profiles FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.has_role(auth.uid(), 'admin'));

-- ---------- invitations ----------
CREATE TABLE public.invitations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 255),
  role public.app_role NOT NULL,
  invited_by uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  used_at timestamptz,
  used_by uuid
);
CREATE UNIQUE INDEX invitations_pending_email_idx ON public.invitations (lower(email)) WHERE used_at IS NULL;
GRANT SELECT, INSERT, DELETE ON public.invitations TO authenticated;
GRANT ALL ON public.invitations TO service_role;
ALTER TABLE public.invitations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read invitations" ON public.invitations FOR SELECT TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins create invitations" ON public.invitations FOR INSERT TO authenticated
  WITH CHECK (public.has_role(auth.uid(), 'admin') AND used_at IS NULL AND used_by IS NULL);
CREATE POLICY "Admins delete pending invitations" ON public.invitations FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin') AND used_at IS NULL);

-- ---------- branches ----------
CREATE TABLE public.branches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 100),
  code text NOT NULL CHECK (code ~ '^[A-Z0-9]{2,6}$'),
  address text NOT NULL DEFAULT '',
  phone text NOT NULL DEFAULT '',
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX branches_name_idx ON public.branches (lower(btrim(name)));
CREATE UNIQUE INDEX branches_code_idx ON public.branches (code);
GRANT SELECT, INSERT, UPDATE ON public.branches TO authenticated;
GRANT ALL ON public.branches TO service_role;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read branches" ON public.branches FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Admins add branches" ON public.branches FOR INSERT TO authenticated WITH CHECK (public.has_role(auth.uid(), 'admin'));
CREATE POLICY "Admins edit branches" ON public.branches FOR UPDATE TO authenticated
  USING (public.has_role(auth.uid(), 'admin')) WITH CHECK (public.has_role(auth.uid(), 'admin'));

-- ---------- products ----------
CREATE TABLE public.products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  brand_name text NOT NULL CHECK (char_length(btrim(brand_name)) BETWEEN 1 AND 150),
  generic_name text NOT NULL CHECK (char_length(btrim(generic_name)) BETWEEN 1 AND 150),
  category text NOT NULL CHECK (char_length(btrim(category)) BETWEEN 1 AND 80),
  sku text NOT NULL CHECK (char_length(btrim(sku)) BETWEEN 1 AND 60),
  pack_size text NOT NULL CHECK (char_length(btrim(pack_size)) BETWEEN 1 AND 60),
  selling_price numeric(12,2) NOT NULL CHECK (selling_price > 0),
  reorder_threshold integer NOT NULL DEFAULT 0 CHECK (reorder_threshold >= 0),
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX products_sku_idx ON public.products (upper(btrim(sku)));
CREATE INDEX products_brand_idx ON public.products (lower(brand_name));
CREATE INDEX products_category_idx ON public.products (category);
GRANT SELECT, INSERT, UPDATE ON public.products TO authenticated;
GRANT ALL ON public.products TO service_role;
ALTER TABLE public.products ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read products" ON public.products FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Managers add products" ON public.products FOR INSERT TO authenticated WITH CHECK (public.can_manage_stock(auth.uid()));
CREATE POLICY "Managers edit products" ON public.products FOR UPDATE TO authenticated
  USING (public.can_manage_stock(auth.uid())) WITH CHECK (public.can_manage_stock(auth.uid()));

CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN NEW.updated_at := now(); RETURN NEW; END $$;
CREATE TRIGGER products_touch BEFORE UPDATE ON public.products
  FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();

-- ---------- stock batches ----------
CREATE TABLE public.stock_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES public.products(id),
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  batch_number text NOT NULL CHECK (char_length(btrim(batch_number)) BETWEEN 1 AND 60),
  quantity_received integer NOT NULL CHECK (quantity_received > 0),
  quantity_remaining integer NOT NULL CHECK (quantity_remaining >= 0),
  purchase_cost numeric(12,2) NOT NULL CHECK (purchase_cost >= 0),
  expiry_date date NOT NULL,
  received_by uuid NOT NULL,
  received_by_name text NOT NULL DEFAULT '',
  received_at timestamptz NOT NULL DEFAULT now(),
  CHECK (quantity_remaining <= quantity_received),
  UNIQUE (product_id, branch_id, batch_number)
);
CREATE INDEX stock_batches_fefo_idx ON public.stock_batches (branch_id, product_id, expiry_date);
CREATE INDEX stock_batches_product_idx ON public.stock_batches (product_id);
CREATE INDEX stock_batches_expiry_idx ON public.stock_batches (expiry_date);
GRANT SELECT, INSERT ON public.stock_batches TO authenticated;
GRANT ALL ON public.stock_batches TO service_role;
ALTER TABLE public.stock_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read stock" ON public.stock_batches FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));
CREATE POLICY "Managers receive stock" ON public.stock_batches FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_stock(auth.uid()) AND received_by = auth.uid());

CREATE OR REPLACE FUNCTION public.validate_stock_batch()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NEW.expiry_date <= public.today_lagos() THEN
    RAISE EXCEPTION 'This batch has already expired and cannot be received';
  END IF;
  NEW.batch_number := upper(btrim(NEW.batch_number));
  NEW.quantity_remaining := NEW.quantity_received;
  NEW.received_at := now();
  RETURN NEW;
END $$;
CREATE TRIGGER stock_batches_validate BEFORE INSERT ON public.stock_batches
  FOR EACH ROW EXECUTE FUNCTION public.validate_stock_batch();

-- ---------- sales ----------
CREATE SEQUENCE public.sale_reference_seq START 1;

CREATE TABLE public.sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reference text NOT NULL UNIQUE,
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  cashier_id uuid NOT NULL,
  cashier_name text NOT NULL DEFAULT '',
  customer_name text,
  payment_method public.payment_method NOT NULL,
  total numeric(12,2) NOT NULL DEFAULT 0,
  amount_tendered numeric(12,2),
  item_count integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX sales_branch_created_idx ON public.sales (branch_id, created_at DESC);
CREATE INDEX sales_created_idx ON public.sales (created_at DESC);
GRANT SELECT ON public.sales TO authenticated;
GRANT ALL ON public.sales TO service_role;
ALTER TABLE public.sales ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read sales" ON public.sales FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

CREATE TABLE public.sale_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES public.sales(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES public.products(id),
  brand_name text NOT NULL,
  generic_name text NOT NULL,
  sku text NOT NULL,
  pack_size text NOT NULL,
  unit_price numeric(12,2) NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0),
  line_total numeric(12,2) NOT NULL
);
CREATE INDEX sale_items_sale_idx ON public.sale_items (sale_id);
CREATE INDEX sale_items_product_idx ON public.sale_items (product_id);
GRANT SELECT ON public.sale_items TO authenticated;
GRANT ALL ON public.sale_items TO service_role;
ALTER TABLE public.sale_items ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read sale items" ON public.sale_items FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

CREATE TABLE public.sale_item_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_item_id uuid NOT NULL REFERENCES public.sale_items(id) ON DELETE CASCADE,
  batch_id uuid NOT NULL REFERENCES public.stock_batches(id),
  batch_number text NOT NULL,
  expiry_date date NOT NULL,
  quantity integer NOT NULL CHECK (quantity > 0)
);
CREATE INDEX sale_item_batches_item_idx ON public.sale_item_batches (sale_item_id);
CREATE INDEX sale_item_batches_batch_idx ON public.sale_item_batches (batch_id);
GRANT SELECT ON public.sale_item_batches TO authenticated;
GRANT ALL ON public.sale_item_batches TO service_role;
ALTER TABLE public.sale_item_batches ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Staff read sale item batches" ON public.sale_item_batches FOR SELECT TO authenticated USING (public.is_staff(auth.uid()));

-- ---------- stock levels per product and branch ----------
CREATE VIEW public.stock_levels WITH (security_invoker = true) AS
SELECT
  b.product_id,
  b.branch_id,
  COALESCE(SUM(b.quantity_remaining) FILTER (WHERE b.expiry_date > public.today_lagos()), 0)::integer AS available,
  COALESCE(SUM(b.quantity_remaining) FILTER (WHERE b.expiry_date <= public.today_lagos()), 0)::integer AS expired,
  MIN(b.expiry_date) FILTER (WHERE b.expiry_date > public.today_lagos() AND b.quantity_remaining > 0) AS next_expiry
FROM public.stock_batches b
GROUP BY b.product_id, b.branch_id;
GRANT SELECT ON public.stock_levels TO authenticated;
GRANT SELECT ON public.stock_levels TO service_role;

-- ---------- checkout: first expiry, first out ----------
CREATE OR REPLACE FUNCTION public.checkout_sale(
  _branch_id uuid,
  _payment_method public.payment_method,
  _items jsonb,
  _customer_name text DEFAULT NULL,
  _amount_tendered numeric DEFAULT NULL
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

  SELECT COALESCE(NULLIF(btrim(display_name), ''), email, 'Staff') INTO _cashier
  FROM public.staff_profiles WHERE user_id = _uid;

  INSERT INTO public.sales (reference, branch_id, cashier_id, cashier_name, customer_name, payment_method, amount_tendered)
  VALUES (
    'UAS-' || to_char(now() AT TIME ZONE 'Africa/Lagos', 'YYMMDD') || '-' || lpad(nextval('public.sale_reference_seq')::text, 6, '0'),
    _branch_id, _uid, COALESCE(_cashier, 'Staff'),
    NULLIF(left(btrim(COALESCE(_customer_name, '')), 120), ''),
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

REVOKE EXECUTE ON FUNCTION public.checkout_sale(uuid, public.payment_method, jsonb, text, numeric) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.checkout_sale(uuid, public.payment_method, jsonb, text, numeric) TO authenticated, service_role;

-- ---------- live updates ----------
ALTER PUBLICATION supabase_realtime ADD TABLE public.stock_batches;
ALTER PUBLICATION supabase_realtime ADD TABLE public.sales;
