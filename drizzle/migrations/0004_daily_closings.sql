-- Takings the recorded sales say a branch made on one Nigerian calendar day.
CREATE OR REPLACE FUNCTION public.day_takings(_branch_id uuid, _day date)
RETURNS jsonb
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = public AS $$
  WITH s AS (
    SELECT payment_method, total FROM public.sales
    WHERE branch_id = _branch_id
      AND created_at >= (_day::timestamp AT TIME ZONE 'Africa/Lagos')
      AND created_at < ((_day + 1)::timestamp AT TIME ZONE 'Africa/Lagos')
  )
  SELECT jsonb_build_object(
    'cash', COALESCE((SELECT SUM(total) FROM s WHERE payment_method = 'cash'), 0),
    'card', COALESCE((SELECT SUM(total) FROM s WHERE payment_method = 'card'), 0),
    'bank_transfer', COALESCE((SELECT SUM(total) FROM s WHERE payment_method = 'bank_transfer'), 0),
    'sale_count', (SELECT COUNT(*) FROM s)
  )
$$;
REVOKE EXECUTE ON FUNCTION public.day_takings(uuid, date) FROM public, anon;
GRANT EXECUTE ON FUNCTION public.day_takings(uuid, date) TO authenticated, service_role;

CREATE TABLE public.daily_closings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  branch_id uuid NOT NULL REFERENCES public.branches(id),
  closing_date date NOT NULL,
  expected_cash numeric(14,2) NOT NULL DEFAULT 0,
  expected_card numeric(14,2) NOT NULL DEFAULT 0,
  expected_transfer numeric(14,2) NOT NULL DEFAULT 0,
  counted_cash numeric(14,2) NOT NULL CHECK (counted_cash >= 0),
  counted_card numeric(14,2) NOT NULL CHECK (counted_card >= 0),
  counted_transfer numeric(14,2) NOT NULL CHECK (counted_transfer >= 0),
  sale_count integer NOT NULL DEFAULT 0,
  notes text NOT NULL DEFAULT '' CHECK (char_length(notes) <= 500),
  closed_by uuid NOT NULL,
  closed_by_name text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (branch_id, closing_date)
);
CREATE INDEX daily_closings_date_idx ON public.daily_closings (closing_date DESC);
GRANT SELECT, INSERT, DELETE ON public.daily_closings TO authenticated;
GRANT ALL ON public.daily_closings TO service_role;
ALTER TABLE public.daily_closings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Managers read closings" ON public.daily_closings FOR SELECT TO authenticated
  USING (public.can_manage_stock(auth.uid()));
CREATE POLICY "Managers close a day" ON public.daily_closings FOR INSERT TO authenticated
  WITH CHECK (public.can_manage_stock(auth.uid()) AND closed_by = auth.uid());
CREATE POLICY "Admins remove closings" ON public.daily_closings FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

-- The expected figures always come from the recorded sales, never from the browser.
CREATE OR REPLACE FUNCTION public.validate_daily_closing()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  _t jsonb;
BEGIN
  IF NEW.closing_date > public.today_lagos() THEN
    RAISE EXCEPTION 'A day that has not come yet cannot be closed';
  END IF;
  _t := public.day_takings(NEW.branch_id, NEW.closing_date);
  NEW.expected_cash := (_t->>'cash')::numeric;
  NEW.expected_card := (_t->>'card')::numeric;
  NEW.expected_transfer := (_t->>'bank_transfer')::numeric;
  NEW.sale_count := (_t->>'sale_count')::integer;
  NEW.created_at := now();
  RETURN NEW;
END $$;
REVOKE EXECUTE ON FUNCTION public.validate_daily_closing() FROM public, anon;
CREATE TRIGGER daily_closings_validate BEFORE INSERT ON public.daily_closings
  FOR EACH ROW EXECUTE FUNCTION public.validate_daily_closing();