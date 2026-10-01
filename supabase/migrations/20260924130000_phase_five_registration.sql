CREATE TYPE IF NOT EXISTS public.ticket_payment_status AS ENUM ('free', 'pending', 'paid');

CREATE OR REPLACE FUNCTION public.generate_ticket_code()
RETURNS text
LANGUAGE sql
AS $$
  SELECT string_agg(substr(chars, ((random() * (length(chars) - 1))::int) + 1, 1), '')
  FROM (
    SELECT chr(ascii('A') + (random() * 26)::int) AS chars
    UNION ALL
    SELECT chr(ascii('0') + (random() * 10)::int)
    UNION ALL
    SELECT chr(ascii('A') + (random() * 26)::int)
    UNION ALL
    SELECT chr(ascii('0') + (random() * 10)::int)
    UNION ALL
    SELECT chr(ascii('A') + (random() * 26)::int)
    UNION ALL
    SELECT chr(ascii('0') + (random() * 10)::int)
    UNION ALL
    SELECT chr(ascii('A') + (random() * 26)::int)
    UNION ALL
    SELECT chr(ascii('0') + (random() * 10)::int)
  ) q
  WHERE true
  LIMIT 8;
$$;

ALTER TABLE public.ticket_tiers
  ADD COLUMN IF NOT EXISTS capacity integer,
  ADD COLUMN IF NOT EXISTS quantity_sold integer NOT NULL DEFAULT 0;

UPDATE public.ticket_tiers
SET capacity = quantity
WHERE capacity IS NULL;

UPDATE public.ticket_tiers tt
SET quantity_sold = COALESCE((
  SELECT SUM(COALESCE(t.quantity, 1))
  FROM public.tickets t
  WHERE t.ticket_tier_id = tt.id
), 0)
WHERE quantity_sold IS NULL OR quantity_sold < 0;

ALTER TABLE public.ticket_tiers
  ALTER COLUMN quantity_sold SET DEFAULT 0,
  ADD CONSTRAINT ticket_tiers_quantity_sold_non_negative CHECK (quantity_sold >= 0),
  ADD CONSTRAINT ticket_tiers_capacity_non_negative CHECK (capacity IS NULL OR capacity >= 0);

ALTER TABLE public.tickets
  ADD COLUMN IF NOT EXISTS event_id uuid,
  ADD COLUMN IF NOT EXISTS ticket_tier_id uuid,
  ADD COLUMN IF NOT EXISTS buyer_name text,
  ADD COLUMN IF NOT EXISTS buyer_email text,
  ADD COLUMN IF NOT EXISTS buyer_phone text,
  ADD COLUMN IF NOT EXISTS quantity integer,
  ADD COLUMN IF NOT EXISTS ticket_code text,
  ADD COLUMN IF NOT EXISTS payment_status public.ticket_payment_status NOT NULL DEFAULT 'free';

UPDATE public.tickets t
SET event_id = o.event_id,
    ticket_tier_id = COALESCE(
      (SELECT oi.tier_id FROM public.order_items oi WHERE oi.order_id = t.order_id ORDER BY oi.created_at LIMIT 1),
      t.ticket_tier_id
    ),
    buyer_name = CASE
      WHEN t.buyer_name IS NOT NULL AND btrim(t.buyer_name) <> '' THEN t.buyer_name
      ELSE 'Guest'
    END,
    buyer_email = COALESCE(lower(t.buyer_email), lower(o.customer_email), 'unknown@example.com'),
    buyer_phone = t.buyer_phone,
    quantity = COALESCE(t.quantity, 1),
    ticket_code = COALESCE(t.ticket_code, t.code, public.generate_ticket_code()),
    payment_status = COALESCE(t.payment_status, 'free')
FROM public.orders o
WHERE o.id = t.order_id
  AND t.event_id IS NULL;

UPDATE public.tickets
SET buyer_email = lower(COALESCE(buyer_email, 'unknown@example.com')),
    ticket_code = COALESCE(ticket_code, public.generate_ticket_code()),
    quantity = COALESCE(quantity, 1),
    buyer_name = COALESCE(NULLIF(btrim(buyer_name), ''), 'Guest'),
    payment_status = COALESCE(payment_status, 'free')
WHERE event_id IS NULL OR ticket_tier_id IS NULL;

DO $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'tickets'
      AND column_name = 'code'
  ) THEN
    UPDATE public.tickets
    SET ticket_code = COALESCE(ticket_code, code)
    WHERE ticket_code IS NULL;
  END IF;
END $$;

ALTER TABLE public.tickets
  ALTER COLUMN event_id SET NOT NULL,
  ALTER COLUMN ticket_tier_id SET NOT NULL,
  ALTER COLUMN buyer_name SET NOT NULL,
  ALTER COLUMN buyer_email SET NOT NULL,
  ALTER COLUMN quantity SET NOT NULL,
  ALTER COLUMN ticket_code SET NOT NULL;

ALTER TABLE public.tickets
  ALTER COLUMN quantity SET DEFAULT 1,
  ALTER COLUMN buyer_email TYPE text USING lower(buyer_email),
  ADD CONSTRAINT tickets_quantity_positive CHECK (quantity > 0),
  ADD CONSTRAINT tickets_ticket_code_unique UNIQUE (ticket_code),
  ADD CONSTRAINT tickets_event_tier_fk
    FOREIGN KEY (event_id) REFERENCES public.events(id) ON DELETE RESTRICT,
  ADD CONSTRAINT tickets_tier_fk
    FOREIGN KEY (ticket_tier_id) REFERENCES public.ticket_tiers(id) ON DELETE RESTRICT;

CREATE INDEX IF NOT EXISTS tickets_event_id_idx ON public.tickets (event_id);
CREATE INDEX IF NOT EXISTS tickets_buyer_email_idx ON public.tickets (lower(buyer_email));
CREATE INDEX IF NOT EXISTS tickets_ticket_tier_id_idx ON public.tickets (ticket_tier_id);

ALTER TABLE public.tickets
  ALTER COLUMN status TYPE text;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type t JOIN pg_namespace n ON n.oid=t.typnamespace WHERE t.typname = 'ticket_status' AND n.nspname = 'public') THEN
    CREATE TYPE public.ticket_status AS ENUM ('valid', 'used', 'cancelled');
  END IF;
END $$;

ALTER TABLE public.tickets
  ALTER COLUMN status TYPE public.ticket_status USING CASE
    WHEN status = 'issued' THEN 'valid'::public.ticket_status
    WHEN status = 'void' THEN 'cancelled'::public.ticket_status
    ELSE 'valid'::public.ticket_status
  END;

ALTER TABLE public.tickets
  ALTER COLUMN status SET DEFAULT 'valid';

ALTER TABLE public.tickets
  ALTER COLUMN payment_status SET DEFAULT 'pending';

CREATE OR REPLACE FUNCTION public.generate_ticket_code()
RETURNS text
LANGUAGE plpgsql
AS $$
DECLARE
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  code text := '';
  i int;
BEGIN
  FOR i IN 1..8 LOOP
    code := code || substr(chars, floor(random() * length(chars))::int + 1, 1);
  END LOOP;
  RETURN code;
END;
$$;

CREATE OR REPLACE FUNCTION public.register_for_event(
  p_event_id uuid,
  p_ticket_tier_id uuid,
  p_buyer_name text,
  p_buyer_email text,
  p_buyer_phone text DEFAULT NULL,
  p_quantity integer DEFAULT 1,
  p_payment_status public.ticket_payment_status DEFAULT 'pending'
)
RETURNS public.tickets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.events%ROWTYPE;
  v_tier public.ticket_tiers%ROWTYPE;
  v_capacity integer;
  v_remaining integer;
  v_ticket public.tickets%ROWTYPE;
BEGIN
  IF p_buyer_name IS NULL OR btrim(p_buyer_name) = '' THEN
    RAISE EXCEPTION 'Buyer name is required';
  END IF;

  IF p_buyer_email IS NULL OR btrim(p_buyer_email) = '' THEN
    RAISE EXCEPTION 'Buyer email is required';
  END IF;

  IF p_quantity IS NULL OR p_quantity < 1 THEN
    RAISE EXCEPTION 'Quantity must be at least 1';
  END IF;

  SELECT * INTO v_event
  FROM public.events
  WHERE id = p_event_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Event not found';
  END IF;

  IF v_event.status <> 'published' OR v_event.deleted_at IS NOT NULL THEN
    RAISE EXCEPTION 'This event is not publicly available';
  END IF;

  SELECT * INTO v_tier
  FROM public.ticket_tiers
  WHERE id = p_ticket_tier_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Ticket tier was not found';
  END IF;

  IF v_tier.event_id <> p_event_id THEN
    RAISE EXCEPTION 'Selected ticket tier does not belong to this event';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.tickets
    WHERE event_id = p_event_id
      AND lower(buyer_email) = lower(p_buyer_email)
      AND status <> 'cancelled'
  ) THEN
    RAISE EXCEPTION 'You''ve already registered for this event with this email — check your confirmation email';
  END IF;

  IF v_tier.capacity IS NULL THEN
    v_capacity := NULL;
  ELSE
    v_capacity := v_tier.capacity - COALESCE(v_tier.quantity_sold, 0);
  END IF;

  IF v_capacity IS NOT NULL AND v_capacity < p_quantity THEN
    RAISE EXCEPTION 'This ticket tier is sold out or does not have enough remaining capacity';
  END IF;

  IF p_payment_status IS NULL THEN
    p_payment_status := CASE WHEN COALESCE(v_tier.price, 0) = 0 THEN 'free' ELSE 'pending' END;
  END IF;

  INSERT INTO public.tickets (
    event_id,
    ticket_tier_id,
    buyer_name,
    buyer_email,
    buyer_phone,
    quantity,
    ticket_code,
    status,
    payment_status
  )
  VALUES (
    p_event_id,
    p_ticket_tier_id,
    btrim(p_buyer_name),
    lower(trim(p_buyer_email)),
    NULLIF(btrim(p_buyer_phone), ''),
    p_quantity,
    public.generate_ticket_code(),
    'valid',
    p_payment_status
  )
  RETURNING * INTO v_ticket;

  UPDATE public.ticket_tiers
  SET quantity_sold = COALESCE(quantity_sold, 0) + p_quantity
  WHERE id = p_ticket_tier_id;

  RETURN v_ticket;
END;
$$;

CREATE OR REPLACE FUNCTION public.lookup_ticket(
  _ticket_code text,
  _buyer_email text DEFAULT NULL
)
RETURNS TABLE (
  ticket_code text,
  buyer_name text,
  buyer_email text,
  buyer_phone text,
  quantity integer,
  status public.ticket_status,
  payment_status public.ticket_payment_status,
  created_at timestamptz,
  event_id uuid,
  event_title text,
  event_slug text,
  event_venue text,
  ticket_tier_id uuid,
  ticket_tier_name text
)
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    t.ticket_code,
    t.buyer_name,
    t.buyer_email,
    t.buyer_phone,
    t.quantity,
    t.status,
    t.payment_status,
    t.created_at,
    t.event_id,
    e.title AS event_title,
    e.slug AS event_slug,
    e.venue AS event_venue,
    t.ticket_tier_id,
    tt.name AS ticket_tier_name
  FROM public.tickets t
  JOIN public.events e ON e.id = t.event_id
  JOIN public.ticket_tiers tt ON tt.id = t.ticket_tier_id
  WHERE lower(t.ticket_code) = lower(_ticket_code)
    AND (_buyer_email IS NULL OR lower(t.buyer_email) = lower(_buyer_email));
$$;

REVOKE ALL ON public.tickets FROM public;
REVOKE INSERT, UPDATE, DELETE ON public.tickets FROM anon, authenticated;
GRANT SELECT ON public.tickets TO authenticated;
GRANT EXECUTE ON FUNCTION public.register_for_event(uuid, uuid, text, text, text, integer, public.ticket_payment_status) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.lookup_ticket(text, text) TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.generate_ticket_code() TO anon, authenticated;

ALTER TABLE public.tickets ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "No direct ticket writes" ON public.tickets;
CREATE POLICY "No direct ticket writes" ON public.tickets
FOR INSERT TO anon, authenticated
WITH CHECK (false);

DROP POLICY IF EXISTS "No direct ticket updates" ON public.tickets;
CREATE POLICY "No direct ticket updates" ON public.tickets
FOR UPDATE TO anon, authenticated
USING (false)
WITH CHECK (false);

DROP POLICY IF EXISTS "No direct ticket deletes" ON public.tickets;
CREATE POLICY "No direct ticket deletes" ON public.tickets
FOR DELETE TO anon, authenticated
USING (false);

DROP POLICY IF EXISTS "Org members can read event tickets" ON public.tickets;
CREATE POLICY "Org members can read event tickets" ON public.tickets
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1
    FROM public.events e
    JOIN public.organization_members om ON om.organization_id = e.organization_id
    WHERE e.id = public.tickets.event_id
      AND om.user_id = auth.uid()
  )
  OR public.has_role(auth.uid(), 'platform_admin')
);

DROP POLICY IF EXISTS "Public tickets are hidden from anonymous queries" ON public.tickets;
CREATE POLICY "Public tickets are hidden from anonymous queries" ON public.tickets
FOR SELECT TO anon
USING (false);
